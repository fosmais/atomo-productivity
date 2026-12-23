-- MYRYRA — as missões de uma jornada guardam a ordem do plano.
-- Antes, todas eram gravadas no mesmo instante e a tela ordena por created_at: depois de concluir uma missão,
-- o banco podia devolver as demais fora de ordem. Agora cada missão fica 1 microssegundo depois da anterior.
-- Só muda o INSERT; validações, confirmação repetida e permissões continuam iguais.
create or replace function public.myryra_confirm_journey_atomic(p_title text, p_target_date date, p_confirmation_key uuid, p_mission_titles text[])
 returns table(journey_id uuid, mission_count integer)
 language plpgsql
 set search_path to ''
as $function$
declare
  v_owner uuid := (select auth.uid());
  v_id uuid;
  v_existing record;
  v_titles text[];
  v_stored text[];
begin
  if v_owner is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_confirmation_key is null or p_title is null or length(btrim(p_title))=0 or length(p_title)>120
    or p_mission_titles is null or cardinality(p_mission_titles) not between 1 and 104
    or exists (select 1 from unnest(p_mission_titles) t where t is null or length(btrim(t))=0 or length(t)>160)
  then raise exception 'Invalid journey' using errcode='22023'; end if;
  insert into public.myryra_journeys(owner_id,title,target_date,confirmation_key,status,visibility)
    values(v_owner,p_title,p_target_date,p_confirmation_key,'active','private')
    on conflict (owner_id,confirmation_key) where confirmation_key is not null do nothing
    returning id into v_id;
  if v_id is not null then
    insert into public.myryra_journey_missions(journey_id,title,status,created_at)
      select v_id,t.title,'pending',now() + t.ord * interval '1 microsecond'
      from unnest(p_mission_titles) with ordinality as t(title,ord) order by t.ord;
    return query select v_id,cardinality(p_mission_titles);
    return;
  end if;
  select j.id,j.title,j.target_date into v_existing
    from public.myryra_journeys j
    where j.owner_id=v_owner and j.confirmation_key=p_confirmation_key;
  if not found then raise exception 'Confirmation unavailable' using errcode='40001'; end if;
  if v_existing.title is distinct from p_title or v_existing.target_date is distinct from p_target_date then
    raise exception 'Confirmation used for different goal' using errcode='22023';
  end if;
  select array_agg(t order by t) into v_titles from unnest(p_mission_titles) as t;
  select array_agg(m.title order by m.title) into v_stored
    from public.myryra_journey_missions m where m.journey_id=v_existing.id;
  if v_titles is distinct from v_stored then
    raise exception 'Confirmation used for different missions' using errcode='22023';
  end if;
  return query select v_existing.id,cardinality(p_mission_titles);
end;
$function$;

-- O replanejamento também guarda a ordem (mesma função, só o INSERT muda).
create or replace function public.myryra_apply_journey_replan_atomic(p_journey_id uuid, p_expected_updated_at text, p_mission_titles text[])
 returns jsonb
 language plpgsql
 set search_path to ''
as $function$
declare v_owner uuid := (select auth.uid()); v_updated timestamptz; v_completed integer; v_removed integer; v_added integer; v_count integer;
begin
 if v_owner is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
 if p_expected_updated_at is null or p_expected_updated_at !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' then raise exception 'Revisão inválida' using errcode='22023'; end if;
 if p_mission_titles is null or array_ndims(p_mission_titles) <> 1 or coalesce(array_length(p_mission_titles,1),0) not between 1 and 104 then raise exception 'Missões inválidas' using errcode='22023'; end if;
 if exists (select 1 from unnest(p_mission_titles) as t(title) where title is null or length(btrim(title)) not between 1 and 160) then raise exception 'Título inválido' using errcode='22023'; end if;
 if (select count(distinct translate(lower(btrim(title)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')) from unnest(p_mission_titles) as t(title)) <> cardinality(p_mission_titles) then raise exception 'Missões duplicadas' using errcode='22023'; end if;
 select updated_at into v_updated from public.myryra_journeys where id=p_journey_id and owner_id=v_owner and status='active' for update;
 if not found then raise exception 'Jornada não encontrada' using errcode='42501'; end if;
 if v_updated <> p_expected_updated_at::timestamptz then raise exception 'Jornada modificada' using errcode='40001'; end if;
 select count(*) into v_completed from public.myryra_journey_missions where journey_id=p_journey_id and status='completed';
 if v_completed + cardinality(p_mission_titles) > 104 then raise exception 'Limite de missões excedido' using errcode='22023'; end if;
 if exists(select 1 from public.myryra_journey_missions m join unnest(p_mission_titles) t(title) on translate(lower(btrim(m.title)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')=translate(lower(btrim(t.title)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') where m.journey_id=p_journey_id and m.status='completed') then raise exception 'Missão concluída repetida' using errcode='22023'; end if;
 delete from public.myryra_journey_missions where journey_id=p_journey_id and status='pending';
 get diagnostics v_removed = row_count;
 insert into public.myryra_journey_missions(journey_id,title,status,created_at)
 select p_journey_id,btrim(t.title),'pending',now() + t.ord * interval '1 microsecond' from unnest(p_mission_titles) with ordinality as t(title,ord) order by t.ord;
 get diagnostics v_added = row_count;
 update public.myryra_journeys set updated_at=clock_timestamp() where id=p_journey_id and owner_id=v_owner;
 return jsonb_build_object('completed_preserved',v_completed,'pending_removed',v_removed,'pending_created',v_added);
end;
$function$;
