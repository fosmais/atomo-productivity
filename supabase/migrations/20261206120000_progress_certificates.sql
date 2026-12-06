-- MYRYRA — Certificado de Progresso verificável (estratégia E1).
-- Opt-in, revogável, sem dados pessoais além do primeiro nome escolhido pelo usuário.
-- Os números são calculados pelo banco (missões concluídas com avaliação aprovada),
-- nunca recebidos do cliente. Leitura pública apenas por token, via função.

create table if not exists public.myryra_progress_certificates (
  id uuid primary key default gen_random_uuid(),
  public_token text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  journey_id uuid not null references public.myryra_journeys(id) on delete cascade,
  display_name text,
  journey_title text,
  verified_missions integer not null,
  completed_missions integer not null,
  total_missions integer not null,
  last_verified_at timestamptz,
  content_hash text not null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint progress_certificate_token_format check (public_token ~ '^[0-9a-f]{32}$'),
  constraint progress_certificate_name_len check (display_name is null or char_length(display_name) between 1 and 40),
  constraint progress_certificate_counts check (verified_missions >= 0 and completed_missions >= verified_missions and total_missions >= completed_missions)
);

create unique index if not exists progress_certificate_one_active_per_journey
  on public.myryra_progress_certificates (journey_id) where revoked_at is null;
create index if not exists progress_certificate_owner_idx on public.myryra_progress_certificates (owner_id);

alter table public.myryra_progress_certificates enable row level security;

drop policy if exists progress_certificates_owner_read on public.myryra_progress_certificates;
create policy progress_certificates_owner_read on public.myryra_progress_certificates
  as permissive for select to authenticated using ((select auth.uid()) = owner_id);

revoke all on public.myryra_progress_certificates from anon, authenticated;
grant select on public.myryra_progress_certificates to authenticated;

-- Issue (or refresh) the certificate of a journey owned by the caller.
create or replace function public.myryra_issue_progress_certificate(p_journey_id uuid, p_display_name text, p_show_title boolean)
returns table (public_token text, verified_missions integer, completed_missions integer, total_missions integer, issued_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner uuid := (select auth.uid());
  v_title text;
  v_status text;
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_verified integer;
  v_completed integer;
  v_total integer;
  v_last timestamptz;
  v_token text := encode(extensions.gen_random_bytes(16), 'hex');
  v_issued timestamptz := now();
begin
  if v_owner is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if v_name is not null and (char_length(v_name) > 40 or v_name !~ '^[[:alpha:]][[:alpha:] .''-]*$') then
    raise exception 'Invalid display name' using errcode = '22023';
  end if;

  select j.title, j.status into v_title, v_status
  from public.myryra_journeys j where j.id = p_journey_id and j.owner_id = v_owner;
  if not found then raise exception 'Journey not found' using errcode = 'P0002'; end if;

  select count(*),
         count(*) filter (where m.status = 'completed'),
         count(*) filter (where m.status = 'completed' and exists (
           select 1 from public.myryra_journey_mission_assessment_policy p
           join public.myryra_journey_learning_progress lp on lp.mission_id = m.id and lp.owner_id = v_owner
           where p.mission_id = m.id and p.owner_id = v_owner and p.requires_assessment
             and lp.assessment_passed is true and lp.assessed_at is not null
             and lp.assessment_score >= p.minimum_score)),
         max(lp2.assessed_at) filter (where lp2.assessment_passed is true)
    into v_total, v_completed, v_verified, v_last
  from public.myryra_journey_missions m
  left join public.myryra_journey_learning_progress lp2 on lp2.mission_id = m.id and lp2.owner_id = v_owner
  where m.journey_id = p_journey_id;

  if v_verified < 1 then
    raise exception 'No verified progress yet' using errcode = '23514';
  end if;

  -- One active certificate per journey: refresh replaces the previous snapshot.
  update public.myryra_progress_certificates c set revoked_at = v_issued
  where c.journey_id = p_journey_id and c.owner_id = v_owner and c.revoked_at is null;

  insert into public.myryra_progress_certificates
    (public_token, owner_id, journey_id, display_name, journey_title, verified_missions, completed_missions, total_missions, last_verified_at, content_hash, issued_at)
  values
    (v_token, v_owner, p_journey_id, v_name, case when p_show_title then left(v_title, 120) else null end,
     v_verified, v_completed, v_total, v_last,
     encode(extensions.digest(concat_ws('|', v_token, p_journey_id, coalesce(v_name,''), case when p_show_title then left(v_title,120) else '' end,
       v_verified, v_completed, v_total, coalesce(v_last::text,''), v_issued::text), 'sha256'), 'hex'),
     v_issued);

  return query select v_token, v_verified, v_completed, v_total, v_issued;
end;
$function$;

-- Revoke the caller's active certificate of a journey.
create or replace function public.myryra_revoke_progress_certificate(p_journey_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare v_owner uuid := (select auth.uid()); v_count integer;
begin
  if v_owner is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  update public.myryra_progress_certificates c set revoked_at = now()
  where c.journey_id = p_journey_id and c.owner_id = v_owner and c.revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

-- Public, token-only read. Returns nothing for unknown or revoked tokens.
create or replace function public.myryra_get_public_certificate(p_token text)
returns table (display_name text, journey_title text, verified_missions integer, completed_missions integer,
               total_missions integer, last_verified_at timestamptz, issued_at timestamptz, content_hash text)
language sql
stable
security definer
set search_path to ''
as $function$
  select c.display_name, c.journey_title, c.verified_missions, c.completed_missions, c.total_missions,
         c.last_verified_at, c.issued_at, c.content_hash
  from public.myryra_progress_certificates c
  where p_token ~ '^[0-9a-f]{32}$' and c.public_token = p_token and c.revoked_at is null
  limit 1;
$function$;

revoke execute on function public.myryra_issue_progress_certificate(uuid, text, boolean) from public, anon;
revoke execute on function public.myryra_revoke_progress_certificate(uuid) from public, anon;
revoke execute on function public.myryra_get_public_certificate(text) from public;
grant execute on function public.myryra_issue_progress_certificate(uuid, text, boolean) to authenticated, service_role;
grant execute on function public.myryra_revoke_progress_certificate(uuid) to authenticated, service_role;
grant execute on function public.myryra_get_public_certificate(text) to anon, authenticated, service_role;
