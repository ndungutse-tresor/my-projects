// Supabase Edge Function: verify-face
// Compares a live selfie against the caller's reference face using AWS
// Rekognition CompareFaces. Runs with the service role so it can read the
// student-ID photo / reference face and write results that students cannot.
//
// Deploy:
//   supabase functions deploy verify-face
// Secrets (set once):
//   supabase secrets set AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... AWS_REGION=us-east-1
// (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY are injected automatically.)
//
// Request body: { selfieBase64: string (data URI or raw base64), mode: 'enroll' | 'sign' }
// Response: { passed: boolean, similarity: number }

import { createClient } from 'npm:@supabase/supabase-js@2';
import { RekognitionClient, CompareFacesCommand } from 'npm:@aws-sdk/client-rekognition@3';

const SIMILARITY_THRESHOLD = 85; // percent

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Accepts a data URI ("data:image/jpeg;base64,....") or raw base64 and returns bytes.
function toBytes(input: string): Uint8Array {
  const b64 = input.includes(',') ? input.split(',')[1] : input;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

Deno.serve(async (req) => {
  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;

    // Identify the caller from their JWT.
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Not signed in' }, 401);

    const { selfieBase64, mode } = await req.json();
    if (!selfieBase64 || (mode !== 'enroll' && mode !== 'sign')) {
      return json({ error: 'selfieBase64 and a valid mode are required' }, 400);
    }

    // Service-role client to read the reference image + write results.
    const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: profile, error: pErr } = await admin
      .from('profiles')
      .select('student_card_image, reference_face')
      .eq('id', user.id)
      .single();
    if (pErr || !profile) return json({ error: 'Profile not found' }, 404);

    // Enrol: match the selfie to the uploaded student-ID photo.
    // Sign: match the selfie to the previously enrolled reference face.
    const target = mode === 'enroll' ? profile.student_card_image : profile.reference_face;
    if (!target) {
      return json({ error: mode === 'enroll' ? 'No student ID photo uploaded' : 'Face not enrolled yet' }, 400);
    }

    const rek = new RekognitionClient({
      region: Deno.env.get('AWS_REGION') ?? 'us-east-1',
      credentials: {
        accessKeyId: Deno.env.get('AWS_ACCESS_KEY_ID')!,
        secretAccessKey: Deno.env.get('AWS_SECRET_ACCESS_KEY')!,
      },
    });

    const result = await rek.send(new CompareFacesCommand({
      SourceImage: { Bytes: toBytes(selfieBase64) },
      TargetImage: { Bytes: toBytes(target) },
      SimilarityThreshold: SIMILARITY_THRESHOLD,
    }));

    const best = (result.FaceMatches ?? []).reduce(
      (m, f) => Math.max(m, f.Similarity ?? 0),
      0,
    );
    const passed = best >= SIMILARITY_THRESHOLD;

    // On a successful enrolment, store the selfie as the known-good reference.
    if (passed && mode === 'enroll') {
      await admin.from('profiles')
        .update({ reference_face: selfieBase64, face_verified_at: new Date().toISOString() })
        .eq('id', user.id);
    }

    await admin.from('face_checks').insert({
      user_id: user.id, mode, similarity: best, passed,
    });

    return json({ passed, similarity: Math.round(best) });
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
