-- Face verification schema for Hafi Yawe.
-- Safe to run more than once.
--
-- Model: the student's uploaded student-ID photo (profiles.student_card_image)
-- is the identity anchor. At enrollment a live selfie is matched to that ID
-- photo; if it passes, the selfie is stored as profiles.reference_face (the
-- "known good" face). At signing, a fresh selfie is matched to reference_face.
-- All matching happens in the verify-face Edge Function (service role), so
-- students can never set these columns themselves.

alter table public.profiles add column if not exists reference_face text;         -- enrolled selfie (data URI), set only by the edge function
alter table public.profiles add column if not exists face_verified_at timestamptz; -- when the enrolment face match succeeded

-- Audit of every face check (enrol or sign) with its similarity score.
create table if not exists public.face_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('enroll','sign')),
  similarity double precision,
  passed boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.face_checks enable row level security;

drop policy if exists face_checks_select_own on public.face_checks;
create policy face_checks_select_own on public.face_checks
  for select using (auth.uid() = user_id);

drop policy if exists face_checks_select_admin on public.face_checks;
create policy face_checks_select_admin on public.face_checks
  for select using (
    private.is_super_admin(auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = user_id and private.can_see_campus(auth.uid(), p.campus_id)
    )
  );
-- No INSERT/UPDATE policies: rows are written only by the edge function (service role).

-- NOTE: reference_face / face_verified_at are intentionally NOT in the
-- column-level UPDATE grant given to the `authenticated` role (see the
-- lock_down_profiles_column_grants migration), so a student cannot set their own
-- reference face via the REST API — only the service-role edge function can.
