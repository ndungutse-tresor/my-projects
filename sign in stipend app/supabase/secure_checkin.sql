-- ============================================================================
-- Hafi Yawe — Secure signing: admin-confirmed on-site check-in (PC / no-phone)
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- Safe to run more than once.
-- ----------------------------------------------------------------------------
-- Model:
--   * Phone users sign themselves (GPS geofence + mandatory fingerprint) via the
--     existing sign_for_stipend('gps', ...) RPC.
--   * PC / no-phone users prove presence through a trusted on-campus admin:
--       1. the student generates a short personal code (issue_my_checkin_code)
--          and shows it (on screen) to the admin at the campus signing desk;
--       2. the admin looks the student up (admin_lookup_checkin) — the server
--          returns the student's name + card photo so the admin can match the
--          face — then confirms (admin_confirm_checkin), which signs the student.
--   Because the ADMIN (who is physically on campus) performs the final action,
--   presence is guaranteed, and a code photographed + sent abroad is useless
--   (no on-campus admin there to accept it). This defeats relay + proxy signing.
-- ============================================================================

-- Record which admin confirmed a check-in (null for self-service GPS signs),
-- and allow the new 'checkin' method in the audit log.
alter table public.sign_events add column if not exists admin_id uuid references auth.users(id);
alter table public.sign_events drop constraint if exists sign_events_method_check;
alter table public.sign_events add constraint sign_events_method_check
  check (method in ('gps', 'code', 'checkin'));

-- Per-student, short-lived check-in code (the student shows it to the admin).
create table if not exists public.student_checkin_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists student_checkin_codes_lookup
  on public.student_checkin_codes (code, expires_at);

alter table public.student_checkin_codes enable row level security;
-- A student may read their OWN code (to display it). No one else reads it
-- directly; admins consume it only through the SECURITY DEFINER RPCs below.
drop policy if exists checkin_codes_select_own on public.student_checkin_codes;
create policy checkin_codes_select_own on public.student_checkin_codes
  for select using (auth.uid() = user_id);

-- 1) Student generates their own short check-in code.
create or replace function public.issue_my_checkin_code(p_ttl_minutes int default 5)
returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_exp timestamptz;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  v_code := lpad((floor(random() * 1000000))::int::text, 6, '0');
  v_exp := now() + make_interval(mins => greatest(1, least(p_ttl_minutes, 30)));
  delete from public.student_checkin_codes where user_id = v_uid; -- one active code
  insert into public.student_checkin_codes (user_id, code, expires_at)
  values (v_uid, v_code, v_exp);
  return query select v_code, v_exp;
end;
$function$;

-- 2) Admin looks a student up by their code (to verify identity before signing).
create or replace function public.admin_lookup_checkin(p_code text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_admin uuid := auth.uid();
  v_row record;
begin
  if v_admin is null then return jsonb_build_object('success', false, 'message', 'Not signed in'); end if;
  select c.user_id, p.first_name, p.last_name, p.student_id, p.student_card_image,
         p.campus_id, p.has_signed, cam.name as campus_name
  into v_row
  from public.student_checkin_codes c
  join public.profiles p on p.id = c.user_id
  left join public.campuses cam on cam.id = p.campus_id
  where c.code = trim(p_code) and c.expires_at > now()
  order by c.created_at desc
  limit 1;
  if not found then return jsonb_build_object('success', false, 'message', 'Invalid or expired code'); end if;
  if not (private.is_super_admin(v_admin) or private.can_see_campus(v_admin, v_row.campus_id)) then
    return jsonb_build_object('success', false, 'message', 'Not authorized for this student''s campus');
  end if;
  return jsonb_build_object(
    'success', true,
    'user_id', v_row.user_id,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name,
    'student_id', v_row.student_id,
    'student_card_image', v_row.student_card_image,
    'campus_name', v_row.campus_name,
    'already_signed', v_row.has_signed
  );
end;
$function$;

-- 3) Admin confirms + signs the student (presence proven by the on-campus admin).
create or replace function public.admin_confirm_checkin(p_code text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_admin uuid := auth.uid();
  v_row record;
begin
  if v_admin is null then return jsonb_build_object('success', false, 'message', 'Not signed in'); end if;
  select c.user_id, p.campus_id, p.has_signed
  into v_row
  from public.student_checkin_codes c
  join public.profiles p on p.id = c.user_id
  where c.code = trim(p_code) and c.expires_at > now()
  order by c.created_at desc
  limit 1;
  if not found then return jsonb_build_object('success', false, 'message', 'Invalid or expired code'); end if;
  if not (private.is_super_admin(v_admin) or private.can_see_campus(v_admin, v_row.campus_id)) then
    return jsonb_build_object('success', false, 'message', 'Not authorized for this student''s campus');
  end if;
  if v_row.has_signed then return jsonb_build_object('success', false, 'message', 'Already signed for this period'); end if;
  update public.profiles set has_signed = true, signed_at = now() where id = v_row.user_id;
  insert into public.sign_events (user_id, campus_id, method, admin_id)
  values (v_row.user_id, v_row.campus_id, 'checkin', v_admin);
  delete from public.student_checkin_codes where user_id = v_row.user_id; -- consume
  return jsonb_build_object('success', true);
end;
$function$;

grant execute on function public.issue_my_checkin_code(int) to authenticated;
grant execute on function public.admin_lookup_checkin(text) to authenticated;
grant execute on function public.admin_confirm_checkin(text) to authenticated;
revoke execute on function public.issue_my_checkin_code(int) from anon, public;
revoke execute on function public.admin_lookup_checkin(text) from anon, public;
revoke execute on function public.admin_confirm_checkin(text) from anon, public;

-- Retire the old insecure broadcast-code path (one code shown to everyone could
-- be photographed and relayed off-campus). Replaced by per-student check-in.
drop function if exists public.issue_signing_code(uuid, int);
drop table if exists public.campus_signing_codes;
