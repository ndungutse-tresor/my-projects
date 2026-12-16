-- Admin monthly signing history (from the permanent sign_events log).
-- Returns one row per signing event, scoped to the admin's campuses, optionally
-- filtered to a single month ('YYYY-MM'). Safe to run more than once.
create or replace function public.admin_sign_history(p_month text default null)
returns table (
  created_at timestamptz,
  first_name text,
  last_name text,
  student_id text,
  campus_name text,
  method text,
  confirmed_by text
)
language sql
security definer
set search_path to 'public'
as $function$
  select e.created_at,
         p.first_name,
         p.last_name,
         p.student_id,
         cam.name as campus_name,
         e.method,
         ap.email as confirmed_by            -- the admin who confirmed (null for self GPS signs)
  from public.sign_events e
  join public.profiles p on p.id = e.user_id
  left join public.campuses cam on cam.id = e.campus_id
  left join public.profiles ap on ap.id = e.admin_id
  where (private.is_super_admin(auth.uid()) or private.can_see_campus(auth.uid(), e.campus_id))
    and (p_month is null or to_char(e.created_at, 'YYYY-MM') = p_month)
  order by e.created_at desc;
$function$;

grant execute on function public.admin_sign_history(text) to authenticated;
revoke execute on function public.admin_sign_history(text) from anon, public;
