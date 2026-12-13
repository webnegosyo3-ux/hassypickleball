-- Payment-proof retention.
--
-- `payment-proofs` takes one screenshot per booking, up to 5 MB, and nothing
-- ever removed them, so the bucket kept growing until it filled the storage
-- quota. This prunes the screenshots of bookings that finished more than the
-- retention window ago, on a daily schedule.
--
-- Objects are removed through the Storage API, NOT by deleting rows from
-- storage.objects. A SQL delete only drops the metadata row and orphans the
-- file in the backing store forever:
--   https://supabase.com/docs/guides/storage/management/delete-objects
-- So pg_cron schedules the sweep and pg_net makes the outbound API calls.
--
-- Setup: add two Vault secrets once per project (the service role key is read
-- from Vault, never hardcoded here):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<service_role_key>', 'service_role_key');

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Fires a Storage API delete for each proof to drop and returns how many
-- requests were enqueued. Deletes are asynchronous, so the files go a moment
-- after the call; the Storage API removes both the object and its metadata row.
create or replace function public.prune_payment_proofs(
  p_older_than_days integer default 30,
  p_max integer default 500
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
  v_headers jsonb;
  v_count integer := 0;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'project_url';

  select decrypted_secret into v_key
  from vault.decrypted_secrets
  where name = 'service_role_key';

  if v_url is null or v_key is null then
    raise warning
      'prune_payment_proofs skipped: create the project_url and service_role_key Vault secrets first';
    return 0;
  end if;

  v_headers := jsonb_build_object(
    'Authorization', 'Bearer ' || v_key,
    'apikey', v_key
  );

  select count(*) into v_count
  from (
    select net.http_delete(
      url := v_url || '/storage/v1/object/payment-proofs/' || o.name,
      headers := v_headers
    ) as request_id
    from storage.objects o
    join public.payments p
      on p.proof_url = o.name
      -- Rows may store the path with or without the bucket prefix; match both.
      or p.proof_url = regexp_replace(o.name, '^payment-proofs/', '')
    join public.bookings b on b.id = p.booking_id
    where o.bucket_id = 'payment-proofs'
      -- Age off the booking's own window, not the upload: a booking made well
      -- in advance keeps its proof until it has actually happened.
      and b.ends_at < now() - make_interval(days => p_older_than_days)
    limit p_max
  ) requests;

  return v_count;
end;
$$;

-- Only the scheduler (running as the owner) may run this.
revoke all on function public.prune_payment_proofs(integer, integer)
  from public, anon, authenticated;

-- Daily at 03:15 UTC. cron.schedule upserts by job name, so re-applying is safe.
select cron.schedule(
  'prune-payment-proofs',
  '15 3 * * *',
  $$ select public.prune_payment_proofs(30, 500); $$
);
