-- Admin-managed custom questions added on top of the fixed student form.
-- Super admins manage global questions (campus_id NULL = all campuses) and any
-- campus; campus admins manage questions for their own campus only.
-- Safe to run more than once.

create table if not exists public.custom_form_fields (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete cascade, -- NULL = all campuses
  label text not null,
  field_type text not null default 'text'
    check (field_type in ('text','number','dropdown','yesno','date')),
  options text[] not null default '{}',   -- choices for 'dropdown'
  required boolean not null default false,
  sort_order int not null default 0,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.custom_form_fields enable row level security;

-- Any signed-in user may read the questions (students need them to fill the form).
drop policy if exists custom_fields_select on public.custom_form_fields;
create policy custom_fields_select on public.custom_form_fields
  for select using (true);

-- Super admin manages all (incl. global NULL); a campus admin manages only their
-- own campus's questions (can_see_campus is false for NULL unless super admin).
drop policy if exists custom_fields_write on public.custom_form_fields;
create policy custom_fields_write on public.custom_form_fields
  for all
  using (private.is_super_admin(auth.uid()) or private.can_see_campus(auth.uid(), campus_id))
  with check (private.is_super_admin(auth.uid()) or private.can_see_campus(auth.uid(), campus_id));

-- Student answers to custom questions: { "<field_id>": <value>, ... }
alter table public.profiles add column if not exists custom_form_answers jsonb not null default '{}'::jsonb;

-- The column-level lockdown excluded this column; let students save their own answers.
grant update (custom_form_answers) on public.profiles to authenticated;
