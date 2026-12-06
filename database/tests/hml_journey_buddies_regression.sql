-- MYRYRA — HML regression for "Dupla de meta". Homologation only.
create temporary table if not exists buddy_results (id serial, test text, actual text, pass boolean);
truncate buddy_results;
grant insert, select on buddy_results to authenticated, anon;
grant usage on sequence buddy_results_id_seq to authenticated, anon;

do $$
declare
  a uuid := 'aaaaaaaa-0000-4000-8000-00000000a041';
  b uuid := 'bbbbbbbb-0000-4000-8000-00000000b042';
  c uuid := 'cccccccc-0000-4000-8000-00000000c043';
  ca text := json_build_object('sub','aaaaaaaa-0000-4000-8000-00000000a041','role','authenticated','aal','aal1')::text;
  cb text := json_build_object('sub','bbbbbbbb-0000-4000-8000-00000000b042','role','authenticated','aal','aal1')::text;
  cc text := json_build_object('sub','cccccccc-0000-4000-8000-00000000c043','role','authenticated','aal','aal1')::text;
  j uuid; m1 uuid; ex uuid; tok text; pid uuid; err text; n int; v int; t int; nm text; ttl text; st text; ok boolean;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (a,'authenticated','authenticated','hml-buddy-a@example.invalid','{}','{}',now(),now()),
         (b,'authenticated','authenticated','hml-buddy-b@example.invalid','{}','{}',now(),now()),
         (c,'authenticated','authenticated','hml-buddy-c@example.invalid','{}','{}',now(),now())
  on conflict (id) do nothing;
  perform set_config('request.jwt.claims', ca, true); set local role authenticated;
  j := public.myryra_create_journey_with_missions('Maratona 2027', null, null, array['Aula de corrida 1','Aula de corrida 2']);
  tok := public.myryra_create_buddy_invite(j, 'Ana', false);
  reset role;
  select id into m1 from public.myryra_journey_missions where journey_id = j and title = 'Aula de corrida 1';
  insert into buddy_results(test, actual, pass) values ('D1 owner creates invite', coalesce(left(tok,6),'null')||'…', tok ~ '^[0-9a-f]{32}$');

  perform set_config('request.jwt.claims', cb, true); set local role authenticated;
  select display_name, journey_title, status into nm, ttl, st from public.myryra_preview_buddy_invite(tok);
  reset role;
  insert into buddy_results(test, actual, pass) values ('D2 partner previews (title hidden)', format('%s / %s / %s', nm, coalesce(ttl,'(oculto)'), st), nm = 'Ana' and ttl is null and st = 'open');

  err := null;
  begin set local role anon; perform * from public.myryra_preview_buddy_invite(tok); exception when others then err := sqlstate; end; reset role;
  insert into buddy_results(test, actual, pass) values ('D3 anonymous cannot preview', coalesce(err,'NO ERROR'), err = '42501');

  perform set_config('request.jwt.claims', cb, true); set local role authenticated;
  pid := public.myryra_accept_buddy_invite(tok);
  select verified, total, journey_title into v, t, ttl from public.myryra_buddy_following() limit 1;
  reset role;
  insert into buddy_results(test, actual, pass) values ('D4 partner accepts and sees counters only', format('v=%s t=%s title=%s', v, t, coalesce(ttl,'(oculto)')), pid is not null and v = 0 and t = 2 and ttl is null);

  err := null;
  begin perform set_config('request.jwt.claims', cc, true); set local role authenticated; perform public.myryra_accept_buddy_invite(tok); exception when others then err := sqlstate; end; reset role;
  insert into buddy_results(test, actual, pass) values ('D5 used invite refused for others', coalesce(err,'NO ERROR'), err = '23505');

  err := null;
  begin perform set_config('request.jwt.claims', ca, true); set local role authenticated;
    perform public.myryra_accept_buddy_invite(public.myryra_create_buddy_invite(j, 'Ana', false));
  exception when others then err := sqlstate; end; reset role;
  insert into buddy_results(test, actual, pass) values ('D6 owner cannot follow own journey', coalesce(err,'NO ERROR'), err = '22023');

  insert into public.myryra_journey_assigned_exercises(mission_id, owner_id, version, exercise) values (m1, a, 1, 'Corra 5 km.') returning id into ex;
  insert into public.myryra_journey_learning_progress(mission_id, owner_id, answer, assessment_score, assessment_passed, assessment_attempts, assessed_at, assessed_exercise_id)
  values (m1, a, 'Feito', 80, true, 1, now(), ex);
  set local role service_role; update public.myryra_journey_missions set status='completed', completed_at=now() where id=m1; reset role;
  perform set_config('request.jwt.claims', cb, true); set local role authenticated;
  select verified into v from public.myryra_buddy_following() limit 1;
  reset role;
  insert into buddy_results(test, actual, pass) values ('D7 partner sees verified progress live', format('v=%s', v), v = 1);

  perform set_config('request.jwt.claims', cc, true); set local role authenticated;
  select count(*) into n from public.myryra_buddy_following();
  select n + count(*) into n from public.myryra_journey_buddies;
  reset role;
  insert into buddy_results(test, actual, pass) values ('D8 stranger sees nothing', n::text, n = 0);

  perform set_config('request.jwt.claims', cb, true); set local role authenticated;
  select count(*) into n from public.myryra_journey_missions where journey_id = j;
  select n + count(*) into n from public.myryra_journeys where id = j;
  reset role;
  insert into buddy_results(test, actual, pass) values ('D9 partner cannot read missions or journey rows', n::text, n = 0);

  err := null;
  begin perform set_config('request.jwt.claims', ca, true); set local role authenticated;
    -- 1 active (accepted) + 2 new = 3 allowed; the 4th must be refused
    perform public.myryra_create_buddy_invite(j, 'Ana', false);
    perform public.myryra_create_buddy_invite(j, 'Ana', false);
  exception when others then err := sqlstate; end; reset role;
  insert into buddy_results(test, actual, pass) values ('D10a up to 3 active invites allowed', coalesce(err,'ok'), err is null);
  err := null;
  begin perform set_config('request.jwt.claims', ca, true); set local role authenticated;
    perform public.myryra_create_buddy_invite(j, 'Ana', false);
  exception when others then err := sqlstate; end; reset role;
  insert into buddy_results(test, actual, pass) values ('D10b 4th active invite refused', coalesce(err,'NO ERROR'), err = '23514');

  perform set_config('request.jwt.claims', cc, true); set local role authenticated;
  ok := public.myryra_end_buddy(pid);
  reset role;
  insert into buddy_results(test, actual, pass) values ('D11 stranger cannot end the pairing', ok::text, ok = false);

  perform set_config('request.jwt.claims', cb, true); set local role authenticated;
  ok := public.myryra_end_buddy(pid);
  select count(*) into n from public.myryra_buddy_following();
  reset role;
  insert into buddy_results(test, actual, pass) values ('D12 partner leaves; nothing visible afterwards', format('%s / %s', ok, n), ok and n = 0);

  delete from public.myryra_journey_buddies where owner_id in (a, b, c);
  delete from public.myryra_journey_myra_ledger where owner_id in (a, b, c);
  delete from public.myryra_journey_learning_progress where owner_id in (a, b, c);
  delete from public.myryra_journey_assigned_exercises where owner_id in (a, b, c);
  delete from public.myryra_journey_mission_assessment_policy where owner_id in (a, b, c);
  delete from public.myryra_journey_missions where journey_id in (select id from public.myryra_journeys where owner_id in (a, b, c));
  delete from public.myryra_journeys where owner_id in (a, b, c);
  delete from auth.users where id in (a, b, c);
end $$;

select id, test, actual, pass from buddy_results order by id;
