-- Storage quota hygiene: a tighter ceiling for proofs, and a sweep for catalog
-- images nothing points at.
--
-- Two leaks grew the buckets:
--   1. payment-proofs took a screenshot up to 5 MB per booking. A 2 MB ceiling
--      fits a phone screenshot and stretches the free tier much further. The
--      app caps uploads at the same size (MAX_PROOF_BYTES); the bucket is the
--      last line of defence behind it.
--   2. Re-uploading a catalog image under a different extension wrote a new
--      object and left the old one behind, because the path is keyed by id and
--      extension. Nothing referenced the old file, and nothing removed it.
--
-- The orphan sweep deletes through the Storage API, NOT by deleting rows from
-- storage.objects. A SQL delete only drops the metadata row and orphans the
-- file in the backing store forever:
--   https://supabase.com/docs/guides/storage/management/delete-objects
-- It shares the pg_cron scheduler and the pg_net HTTP calls with the
-- payment-proof retention job, and reads the same two Vault secrets.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------------------------------------------------------------------------
-- A tighter ceiling for proofs: 2097152 bytes = 2 MB.
-- ---------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 2097152
where id = 'payment-proofs';

-- ---------------------------------------------------------------------------
-- Catalog orphans.
--
-- A catalog object is referenced only if some row's image column contains its
-- name — the public URL embeds the object name verbatim. An object no row
-- contains is unreferenced, and safe to remove.
--
-- The grace period matters: staff pick an image before saving the row, so a
-- freshly written object is briefly unreferenced by design. Only objects older
-- than the grace window are considered, which keeps a just-uploaded file that
-- has not been saved yet.
-- ---------------------------------------------------------------------------
create or replace function public.prune_catalog_orphans(
  p_grace_days integer default 1,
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
      'prune_catalog_orphans skipped: create the project_url and service_role_key Vault secrets first';
    return 0;
  end if;

  v_headers := jsonb_build_object(
    'Authorization', 'Bearer ' || v_key,
    'apikey', v_key
  );

  select count(*) into v_count
  from (
    select net.http_delete(
      url := v_url || '/storage/v1/object/catalog/' || o.name,
      headers := v_headers
    ) as request_id
    from storage.objects o
    where o.bucket_id = 'catalog'
      and o.created_at < now() - make_interval(days => p_grace_days)
      and not exists (
        select 1 from public.products pr where strpos(pr.image_url, o.name) > 0
        union all
        select 1 from public.courts c where strpos(c.hero_image_url, o.name) > 0
        union all
        select 1
        from public.payment_methods pm
        where strpos(pm.qr_image_url, o.name) > 0
      )
    limit p_max
  ) requests;

  return v_count;
end;
$$;

-- Only the scheduler (running as the owner) may run this.
revoke all on function public.prune_catalog_orphans(integer, integer)
  from public, anon, authenticated;

-- Daily at 03:30 UTC, just after the proof sweep. cron.schedule upserts by job
-- name, so re-applying is safe.
select cron.schedule(
  'prune-catalog-orphans',
  '30 3 * * *',
  $$ select public.prune_catalog_orphans(1, 500); $$
);
