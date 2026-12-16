# Face verification setup (Hafi Yawe)

Two layers, per the "Both" decision:

1. **Admin visual match** — already in the app (check-in flow). Student shows a
   personal code; admin looks them up, sees their **student-ID photo**, matches
   the face to the live person, and confirms. Needs `secure_checkin.sql` applied.
2. **Automated face match** — AWS Rekognition compares a live selfie to the
   student-ID photo (enrol) / enrolled reference face (sign). Staged here.

## Files
- `face_verification.sql` — adds `profiles.reference_face`, `profiles.face_verified_at`, and the `face_checks` audit table.
- `functions/verify-face/index.ts` — the Edge Function (AWS Rekognition `CompareFaces`).
- `secure_checkin.sql` — the admin check-in RPCs (for layer 1).

## Prerequisites (needed from you)
1. **Reconnect the Supabase connector** (so I can apply SQL + deploy the function), or do the steps below yourself with the Supabase CLI.
2. **AWS account** with an IAM user that has `rekognition:CompareFaces`. Get its Access Key ID + Secret.

## Deploy steps
```bash
# from the app folder
supabase link --project-ref wytofjerjbhrxzefigfz

# 1. schema (or paste the two .sql files in the SQL Editor)
supabase db execute -f supabase/secure_checkin.sql
supabase db execute -f supabase/face_verification.sql

# 2. edge function
supabase functions deploy verify-face
supabase secrets set AWS_ACCESS_KEY_ID=xxx AWS_SECRET_ACCESS_KEY=yyy AWS_REGION=us-east-1
```

## How the client uses it
`utils/Storage.js` → `verifyFace({ selfieBase64, mode })`.
- Returns `{ passed, similarity }` once deployed.
- Returns `{ skipped: true }` until deployed, so the app falls back to the admin
  visual check instead of blocking anyone.

## Remaining client work (after backend is live)
- Enrolment: capture a live selfie (expo-image-picker camera) right after the
  student-ID upload → `verifyFace({ selfieBase64, mode:'enroll' })`; block
  enrolment if it fails (face doesn't match the ID).
- Signing (phone GPS path): capture a selfie → `verifyFace({..., mode:'sign'})`
  and require `passed` in addition to the GPS geofence.
- Admin check-in: show the auto similarity score next to the ID photo to assist
  the manual match.

Privacy note: selfies/ID photos are sent to AWS for comparison. For production,
store images in Supabase Storage (not base64 in a row) and add a retention policy.
