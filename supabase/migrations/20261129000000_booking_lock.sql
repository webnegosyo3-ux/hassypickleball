-- Pause new online reservations without touching bookings already on the calendar.
-- Existing clubs start locked so deploying this migration closes booking immediately;
-- the default for clubs created later remains open.

alter table clubs
  add column bookings_locked boolean not null default false;

update clubs set bookings_locked = true;

comment on column clubs.bookings_locked is
  'When true, new bookings and reschedules are refused while existing bookings remain manageable.';

-- The application checks the flag before doing any pricing or file work. These
-- triggers are the transaction-level backstop: a checkout that was already in
-- flight when staff paused booking cannot commit afterwards.
--
-- Locking the club row serializes the check with the admin toggle. If the toggle
-- waits for us, this booking finishes before the pause takes effect; if we wait
-- for the toggle, we see its committed value.

create or replace function enforce_club_booking_lock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_club_id uuid;
  v_bookings_locked boolean;
begin
  if tg_table_name = 'bookings' then
    v_club_id := new.club_id;
  else
    select b.club_id into v_club_id
    from bookings b
    where b.id = new.booking_id;
  end if;

  select c.bookings_locked
    into v_bookings_locked
    from clubs c
    where c.id = v_club_id
    for update;

  if v_bookings_locked then
    raise exception 'Online bookings are temporarily paused. Please check back soon.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger bookings_enforce_booking_lock
  before insert on bookings
  for each row execute function enforce_club_booking_lock();

-- Rescheduling deletes and reinserts court holds, so it passes this guard too.
create trigger booking_courts_enforce_booking_lock
  before insert on booking_courts
  for each row execute function enforce_club_booking_lock();

revoke all on function enforce_club_booking_lock() from public, anon, authenticated;
