-- Release 71 (apply after release 70): security fix — an employee can't approve their own broker profile.
begin;

-- Security fix (release 71): an employee who may edit brokers can't approve, suspend or exempt their OWN broker
-- profile; only an admin can (Lovable security check: "Staff with account access can activate their own broker
-- profile"). Everything else is the same as brokers_guard in release 40. Re-runnable. After release 70.
create or replace function public.brokers_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.staff_can('brokers', 'edit') and coalesce(auth.role(), '') <> 'service_role' then
    new.is_active := old.is_active;
    new.user_id := old.user_id;
    new.slug := old.slug;
    new.is_demo := old.is_demo;
    new.account_type := old.account_type;
    new.suspended_at := old.suspended_at;
    new.phone := old.phone;
    new.review_note := old.review_note;
    new.rejected_at := old.rejected_at;
    new.show_contact := old.show_contact;
    new.plan_exempt := old.plan_exempt;
    if coalesce(current_setting('va.plan_sync', true), '') <> '1' then
      new.plan_id := old.plan_id;
      new.access_until := old.access_until;
    end if;
  elsif old.user_id = auth.uid() and coalesce(auth.role(), '') <> 'service_role'
        and not public.has_role(auth.uid(), 'admin') then
    -- An employee's own profile: the approval and the plan stay with an admin.
    new.is_active := old.is_active;
    new.user_id := old.user_id;
    new.suspended_at := old.suspended_at;
    new.rejected_at := old.rejected_at;
    new.review_note := old.review_note;
    new.plan_exempt := old.plan_exempt;
    if coalesce(current_setting('va.plan_sync', true), '') <> '1' then
      new.plan_id := old.plan_id;
      new.access_until := old.access_until;
    end if;
  end if;
  if new.is_active then new.rejected_at := null; end if;
  new.updated_at := now();
  return new;
end $$;

commit;
