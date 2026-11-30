CREATE OR REPLACE FUNCTION public.myryra_confirm_journey_snapshot_atomic(p_title text, p_target_date date, p_confirmation_key uuid, p_mission_titles text[], p_snapshot_id uuid)
 RETURNS TABLE(journey_id uuid, mission_count integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_owner uuid := (select auth.uid()); v_journey uuid; v_count integer; v_link uuid; v_draft jsonb; v_titles text[];
begin
 if v_owner is null or p_snapshot_id is null then raise exception 'Authentication and snapshot required' using errcode='28000'; end if;
 if not exists(select 1 from public.myryra_journey_draft_snapshots s where s.id=p_snapshot_id and s.owner_id=v_owner and s.expires_at>now()) then
  raise exception 'Snapshot unavailable' using errcode='22023';
 end if;
 select s.draft into v_draft from public.myryra_journey_draft_snapshots s where s.id=p_snapshot_id and s.owner_id=v_owner and s.expires_at>now();
 if jsonb_typeof(v_draft->'missions') is distinct from 'array' then raise exception 'Invalid snapshot' using errcode='22023'; end if;
 select array_agg(x.value->>'title' order by x.ordinality) into v_titles from jsonb_array_elements(v_draft->'missions') with ordinality x(value,ordinality);
 if v_titles is distinct from p_mission_titles or v_draft->>'title' is distinct from p_title or nullif(v_draft->>'targetDate','') is distinct from p_target_date::text then raise exception 'Snapshot content mismatch' using errcode='22023'; end if;
 select r.journey_id,r.mission_count into v_journey,v_count
 from public.myryra_confirm_journey_atomic(p_title,p_target_date,p_confirmation_key,p_mission_titles) r;
 insert into public.myryra_journey_snapshot_confirmations(snapshot_id,owner_id,journey_id)
 values(p_snapshot_id,v_owner,v_journey) on conflict (snapshot_id) do nothing;
 select c.journey_id into v_link from public.myryra_journey_snapshot_confirmations c where c.snapshot_id=p_snapshot_id and c.owner_id=v_owner;
 if v_link is distinct from v_journey then
  raise exception 'Snapshot already confirmed' using errcode='23505';
 end if;
 return query select v_journey,v_count;
end $function$;
