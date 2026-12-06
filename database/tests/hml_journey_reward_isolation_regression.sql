-- MYRYRA — HML regression: Professora/Journey rewards (FAIL 27) and cross-user isolation.
-- Run ONLY on a homologation database (never PROD). Creates two synthetic auth users,
-- exercises the real triggers/RLS as the `authenticated` role, records PASS/FAIL rows
-- in a temporary table and deletes every synthetic row at the end.
-- Usage: execute the whole file in one call, then: select * from pg_temp.regression_results order by id;

create temporary table if not exists regression_results (id serial, test text, expected text, actual text, pass boolean);
truncate regression_results;
grant insert, select on regression_results to authenticated;
grant usage on sequence regression_results_id_seq to authenticated;

do $$
declare
  a uuid := 'aaaaaaaa-0000-4000-8000-00000000a001';
  b uuid := 'bbbbbbbb-0000-4000-8000-00000000b002';
  j uuid; m_edu uuid; m_gen uuid; ex uuid; n int; err text;
  claims_a text := json_build_object('sub', 'aaaaaaaa-0000-4000-8000-00000000a001', 'role', 'authenticated', 'aal', 'aal1')::text;
  claims_b text := json_build_object('sub', 'bbbbbbbb-0000-4000-8000-00000000b002', 'role', 'authenticated', 'aal', 'aal1')::text;
begin
  if current_database() is null or exists (select 1 from public.myryra_journeys where owner_id not in (a, b) limit 1) then
    raise exception 'Refusing to run: database contains real journeys (not an empty HML database).';
  end if;

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (a, 'authenticated', 'authenticated', 'hml-regression-a@example.invalid', '{}', '{}', now(), now()),
         (b, 'authenticated', 'authenticated', 'hml-regression-b@example.invalid', '{}', '{}', now(), now())
  on conflict (id) do nothing;

  -- T1: user A creates a journey through the real RPC
  perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
  j := public.myryra_create_journey_with_missions('Regressão HML', null, null, array['Aula de frações', 'Organizar a mesa']);
  reset role;
  select id into m_edu from public.myryra_journey_missions where journey_id = j and title = 'Aula de frações';
  select id into m_gen from public.myryra_journey_missions where journey_id = j and title = 'Organizar a mesa';
  insert into regression_results(test, expected, actual, pass) values ('T1 create journey via RPC', 'journey + 2 missions', coalesce(j::text,'null'), j is not null and m_edu is not null and m_gen is not null);

  -- T2: educational mission gets a required assessment policy automatically
  select count(*) into n from public.myryra_journey_mission_assessment_policy where mission_id = m_edu and requires_assessment;
  insert into regression_results(test, expected, actual, pass) values ('T2 educational policy auto-initialized', '1', n::text, n = 1);

  -- T3 (FAIL 27): completing without assessment must be rejected
  err := null;
  begin
    perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m_edu;
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T3a client cannot update missions directly', 'error', coalesce(err, 'NO ERROR'), err is not null);
  err := null;
  begin
    set local role service_role;
    update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m_edu;
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T3b server completion without assessment blocked (FAIL 27)', 'error', coalesce(err, 'NO ERROR'), err is not null);

  -- T4: no MYRA credited
  select count(*) into n from public.myryra_journey_myra_ledger where owner_id = a;
  insert into regression_results(test, expected, actual, pass) values ('T4 no MYRA without assessment', '0', n::text, n = 0);

  -- T5: user B cannot read or modify user A's journey/missions
  perform set_config('request.jwt.claims', claims_b, true); set local role authenticated;
  select count(*) into n from public.myryra_journeys where id = j;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T5a cross-user read journey', '0', n::text, n = 0);
  perform set_config('request.jwt.claims', claims_b, true); set local role authenticated;
  update public.myryra_journey_missions set title = 'hijack' where id = m_edu;
  get diagnostics n = row_count;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T5b cross-user update mission', '0 rows', n::text, n = 0);

  -- T6: user B cannot attach a lesson to user A's journey
  err := null;
  begin
    perform set_config('request.jwt.claims', claims_b, true); set local role authenticated;
    insert into public.mika_teacher_sessions(owner_id, journey_id, topic, level) values (b, j, 'intruso', 'iniciante');
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T6 cross-user lesson on foreign journey', 'error', coalesce(err, 'NO ERROR'), err is not null);

  -- T7: user A cannot forge an assessment result from the client
  err := null;
  begin
    perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    insert into public.myryra_journey_learning_progress(mission_id, owner_id, answer, assessment_score, assessment_passed, assessed_at)
    values (m_edu, a, 'forjado', 100, true, now());
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T7 client cannot forge assessment', 'error', coalesce(err, 'NO ERROR'), err is not null);

  -- T8: server-side valid assessment, then completion credits MYRA exactly once
  insert into public.myryra_journey_assigned_exercises(mission_id, owner_id, version, exercise) values (m_edu, a, 1, 'Quanto é 1/2 + 1/4?') returning id into ex;
  insert into public.myryra_journey_learning_progress(mission_id, owner_id, answer, assessment_score, assessment_passed, assessment_attempts, assessed_at, assessed_exercise_id)
  values (m_edu, a, '3/4', 80, true, 1, now(), ex);
  err := null;
  begin
    set local role service_role;
    update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m_edu;
  exception when others then err := sqlerrm; end;
  reset role;
  select count(*) into n from public.myryra_journey_myra_ledger where source_mission_id = m_edu;
  insert into regression_results(test, expected, actual, pass) values ('T8 server completion with valid assessment credits once', 'no error, ledger=1', coalesce(err, 'ok')||', ledger='||n, err is null and n = 1);

  -- T9: re-completing never duplicates the reward
  err := null;
  begin
    set local role service_role;
    update public.myryra_journey_missions set status = 'pending', completed_at = null where id = m_edu;
    update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m_edu;
  exception when others then err := sqlerrm; end;
  reset role;
  select count(*) into n from public.myryra_journey_myra_ledger where source_mission_id = m_edu;
  insert into regression_results(test, expected, actual, pass) values ('T9 no duplicate reward on re-completion', 'ledger=1', 'ledger='||n||coalesce(' ('||err||')',''), n = 1);

  -- T10 (known gap, documents current behavior): non-educational mission has no policy and cannot be completed
  err := null;
  begin
    set local role service_role;
    update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m_gen;
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T10 KNOWN GAP: non-educational mission completion', 'should succeed', coalesce(err, 'ok'), err is null);

  -- T11: API fix path — server records a non-assessment policy, then completion succeeds
  err := null;
  begin
    set local role service_role;
    perform public.myryra_initialize_mission_policy(m_gen, a, false);
    update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m_gen;
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T11 non-educational mission completes after server policy init', 'ok', coalesce(err, 'ok'), err is null);

  -- T12: a mission with an assigned exercise can never be waived (no FAIL 27 bypass via init)
  err := null;
  begin
    set local role service_role;
    update public.myryra_journey_missions set status = 'pending', completed_at = null where id = m_edu;
    delete from public.myryra_journey_mission_assessment_policy where mission_id = m_edu;
    perform public.myryra_initialize_mission_policy(m_edu, a, false);
  exception when others then err := sqlerrm; end;
  reset role;
  insert into regression_results(test, expected, actual, pass) values ('T12 cannot waive assessment of mission with exercise', 'error', coalesce(err, 'NO ERROR'), err is not null);

  -- cleanup (synthetic rows only)
  delete from public.myryra_journey_myra_ledger where owner_id in (a, b);
  delete from public.myryra_journey_learning_progress where owner_id in (a, b);
  delete from public.myryra_journey_assigned_exercises where owner_id in (a, b);
  delete from public.mika_teacher_sessions where owner_id in (a, b);
  delete from public.myryra_journey_mission_assessment_policy where owner_id in (a, b);
  delete from public.myryra_journey_missions where journey_id in (select id from public.myryra_journeys where owner_id in (a, b));
  delete from public.myryra_journeys where owner_id in (a, b);
  delete from auth.users where id in (a, b);
end $$;

select id, test, expected, actual, pass from regression_results order by id;
