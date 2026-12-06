-- MYRYRA — HML regression for the public portfolio. Homologation only.
create temporary table if not exists pf_results (id serial, test text, actual text, pass boolean);
truncate pf_results;
grant insert, select on pf_results to authenticated, anon;
grant usage on sequence pf_results_id_seq to authenticated, anon;

do $$
declare
  a uuid := 'aaaaaaaa-0000-4000-8000-00000000a051';
  b uuid := 'bbbbbbbb-0000-4000-8000-00000000b052';
  ca text := json_build_object('sub','aaaaaaaa-0000-4000-8000-00000000a051','role','authenticated','aal','aal1')::text;
  cb text := json_build_object('sub','bbbbbbbb-0000-4000-8000-00000000b052','role','authenticated','aal','aal1')::text;
  j uuid; m uuid; ex uuid; err text; n int; h text; tok text;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (a,'authenticated','authenticated','hml-pf-a@example.invalid','{}','{}',now(),now()),
         (b,'authenticated','authenticated','hml-pf-b@example.invalid','{}','{}',now(),now())
  on conflict (id) do nothing;

  -- owner with one verified mission and an active certificate
  perform set_config('request.jwt.claims', ca, true); set local role authenticated;
  j := public.myryra_create_journey_with_missions('Abrir minha ONG', null, null, array['Aula: estatuto da ONG']);
  reset role;
  select id into m from public.myryra_journey_missions where journey_id = j limit 1;
  insert into public.myryra_journey_mission_assessment_policy(mission_id, owner_id, requires_assessment, minimum_score)
    values (m, a, true, 70) on conflict (mission_id) do update set requires_assessment = true;
  insert into public.myryra_journey_assigned_exercises(mission_id, owner_id, version, exercise) values (m, a, 1, 'Explique o estatuto da ONG.') returning id into ex;
  insert into public.myryra_journey_learning_progress(mission_id, owner_id, answer, assessment_score, assessment_passed, assessment_attempts, assessed_at, assessed_exercise_id)
    values (m, a, 'ok', 90, true, 1, now(), ex);
  set local role service_role; update public.myryra_journey_missions set status='completed', completed_at=now() where id=m; reset role;
  perform set_config('request.jwt.claims', ca, true); set local role authenticated;
  select public_token into tok from public.myryra_issue_progress_certificate(j, 'Ana', true);
  h := public.myryra_save_public_profile('Ana-Silva', 'Ana', 'Construindo uma ONG de educação', false);
  reset role;
  insert into pf_results(test, actual, pass) values ('P1 handle normalised to lowercase', h, h = 'ana-silva');

  set local role anon;
  select count(*) into n from public.myryra_get_public_portfolio('ana-silva');
  reset role;
  insert into pf_results(test, actual, pass) values ('P2 disabled page shows nothing', n::text, n = 0);

  perform set_config('request.jwt.claims', ca, true); set local role authenticated;
  perform public.myryra_save_public_profile('ana-silva', 'Ana', 'Construindo uma ONG de educação', true);
  reset role;
  set local role anon;
  select count(*) into n from public.myryra_get_public_portfolio('ANA-SILVA') where certificate_token = tok and verified_missions = 1;
  reset role;
  insert into pf_results(test, actual, pass) values ('P3 enabled page lists active certificate (case-insensitive)', n::text, n = 1);

  err := null;
  begin perform set_config('request.jwt.claims', cb, true); set local role authenticated; perform public.myryra_save_public_profile('ana-silva', 'Bia', null, true);
  exception when others then err := sqlstate; end; reset role;
  insert into pf_results(test, actual, pass) values ('P4 handle already taken', coalesce(err,'NO ERROR'), err = '23505');

  err := null;
  begin perform set_config('request.jwt.claims', cb, true); set local role authenticated; perform public.myryra_save_public_profile('admin', 'Bia', null, true);
  exception when others then err := sqlstate; end; reset role;
  insert into pf_results(test, actual, pass) values ('P5 reserved handle refused', coalesce(err,'NO ERROR'), err = '22023');

  err := null;
  begin perform set_config('request.jwt.claims', cb, true); set local role authenticated; perform public.myryra_save_public_profile('bia', '<script>', null, true);
  exception when others then err := sqlstate; end; reset role;
  insert into pf_results(test, actual, pass) values ('P6 unsafe display name refused', coalesce(err,'NO ERROR'), err = '22023');

  err := null;
  begin set local role anon; perform public.myryra_save_public_profile('x-y', 'X', null, true); exception when others then err := sqlstate; end; reset role;
  insert into pf_results(test, actual, pass) values ('P7 anonymous cannot save', coalesce(err,'NO ERROR'), err = '42501');

  perform set_config('request.jwt.claims', cb, true); set local role authenticated;
  select count(*) into n from public.myryra_public_profiles;
  reset role;
  insert into pf_results(test, actual, pass) values ('P8 others cannot read profile rows', n::text, n = 0);

  perform set_config('request.jwt.claims', ca, true); set local role authenticated;
  perform public.myryra_revoke_progress_certificate(j);
  reset role;
  set local role anon;
  select count(*) into n from public.myryra_get_public_portfolio('ana-silva') where certificate_token is not null;
  reset role;
  insert into pf_results(test, actual, pass) values ('P9 revoked certificate disappears', n::text, n = 0);

  delete from public.myryra_public_profiles where owner_id in (a, b);
  delete from public.myryra_progress_certificates where owner_id in (a, b);
  delete from public.myryra_journey_myra_ledger where owner_id in (a, b);
  delete from public.myryra_journey_learning_progress where owner_id in (a, b);
  delete from public.myryra_journey_assigned_exercises where owner_id in (a, b);
  delete from public.myryra_journey_mission_assessment_policy where owner_id in (a, b);
  delete from public.myryra_journey_missions where journey_id in (select id from public.myryra_journeys where owner_id in (a, b));
  delete from public.myryra_journeys where owner_id in (a, b);
  delete from auth.users where id in (a, b);
end $$;

select id, test, actual, pass from pf_results order by id;
