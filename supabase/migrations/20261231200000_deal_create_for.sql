-- "Tá combinado" asked to the MIKA in a chat app: the server creates it for the linked account.
-- Same rules for both doors: the signed-in one now calls the server one. No table or data changes.
create or replace function public.myryra_deal_create_for(p_owner uuid, p_from text, p_title text, p_place text, p_note text, p_options timestamptz[], p_min integer, p_cost integer, p_reply_by date)
returns text
language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid := p_owner; v_token text := encode(extensions.gen_random_bytes(16), 'hex'); v_options timestamptz[]; v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_user is null then raise exception 'Owner required' using errcode = '28000'; end if;
  select array_agg(distinct o order by o) into v_options from unnest(p_options) o where o is not null;
  if v_options is null or cardinality(v_options) > 5 or v_options[1] <= now() or v_options[cardinality(v_options)] > now() + interval '1 year' then raise exception 'Invalid dates' using errcode = '22023'; end if;
  if p_reply_by is null or p_reply_by < v_today or p_reply_by > (v_options[cardinality(v_options)] at time zone 'America/Sao_Paulo')::date then raise exception 'Invalid deadline' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 9511));
  if (select count(*) from public.myryra_deals d where d.owner_id = v_user and d.status = 'open' and d.expires_at > now()) >= 5 then raise exception 'Too many open deals' using errcode = '23514'; end if;
  insert into public.myryra_deals (owner_id, token, from_name, title, place, note, options, min_people, cost_cents, reply_by, expires_at)
  values (v_user, v_token, btrim(p_from), btrim(p_title), nullif(btrim(coalesce(p_place, '')), ''), nullif(btrim(coalesce(p_note, '')), ''), v_options, p_min, p_cost, p_reply_by, v_options[cardinality(v_options)] + interval '30 days');
  return v_token;
end;
$function$;

create or replace function public.myryra_deal_create(p_from text, p_title text, p_place text, p_note text, p_options timestamptz[], p_min integer, p_cost integer, p_reply_by date)
returns text
language plpgsql security definer set search_path to ''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  return public.myryra_deal_create_for((select auth.uid()), p_from, p_title, p_place, p_note, p_options, p_min, p_cost, p_reply_by);
end;
$function$;

revoke execute on function public.myryra_deal_create_for(uuid, text, text, text, text, timestamptz[], integer, integer, date) from public, anon, authenticated;
grant execute on function public.myryra_deal_create_for(uuid, text, text, text, text, timestamptz[], integer, integer, date) to service_role;
revoke execute on function public.myryra_deal_create(text, text, text, text, timestamptz[], integer, integer, date) from public, anon;
grant execute on function public.myryra_deal_create(text, text, text, text, timestamptz[], integer, integer, date) to authenticated, service_role;
