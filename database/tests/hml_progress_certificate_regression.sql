-- MYRYRA — HML regression for verifiable progress certificates. Homologation only.
create temporary table if not exists cert_results (id serial, test text, actual text, pass boolean);
truncate cert_results;
grant insert, select on cert_results to authenticated, anon;
grant usage on sequence cert_results_id_seq to authenticated, anon;

do $$
declare
  a uuid := 'aaaaaaaa-0000-4000-8000-00000000a031';
  b uuid := 'bbbbbbbb-0000-4000-8000-00000000b032';
  claims_a text := json_build_object('sub','aaaaaaaa-0000-4000-8000-00000000a031','role','authenticated','aal','aal1')::text;
  claims_b text := json_build_object('sub','bbbbbbbb-0000-4000-8000-00000000b032','role','authenticated','aal','aal1')::text;
  j uuid; m1 uuid; ex uuid; err text; tok text; tok2 text; n int; v int; c int; t int; nm text; ttl text; h text;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (a,'authenticated','authenticated','hml-cert-a@example.invalid','{}','{}',now(),now()),
         (b,'authenticated','authenticated','hml-cert-b@example.invalid','{}','{}',now(),now())
  on conflict (id) do nothing;
  perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
  j := public.myryra_create_journey_with_missions('Inglês para entrevista', null, null, array['Aula de inglês 1','Aula de inglês 2']);
  reset role;
  select id into m1 from public.myryra_journey_missions where journey_id = j and title = 'Aula de inglês 1';

  -- C1: no verified progress -> refused
  err := null;
  begin perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    perform * from public.myryra_issue_progress_certificate(j, 'Ana', true);
  exception when others then err := sqlstate; end; reset role;
  insert into cert_results(test, actual, pass) values ('C1 refuse without verified progress', coalesce(err,'NO ERROR'), err = '23514');

  -- verified progress (server path): exercise + passed assessment + completion
  insert into public.myryra_journey_assigned_exercises(mission_id, owner_id, version, exercise) values (m1, a, 1, 'Apresente-se em inglês.') returning id into ex;
  insert into public.myryra_journey_learning_progress(mission_id, owner_id, answer, assessment_score, assessment_passed, assessment_attempts, assessed_at, assessed_exercise_id)
  values (m1, a, 'Hi, I am Ana.', 85, true, 1, now(), ex);
  set local role service_role;
  update public.myryra_journey_missions set status = 'completed', completed_at = now() where id = m1;
  reset role;

  -- C2: issue computes counts in the database
  perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
  select public_token, verified_missions, completed_missions, total_missions into tok, v, c, t from public.myryra_issue_progress_certificate(j, 'Ana', true);
  reset role;
  insert into cert_results(test, actual, pass) values ('C2 issue with DB-computed counts', format('v=%s c=%s t=%s', v, c, t), v = 1 and c = 1 and t = 2 and tok ~ '^[0-9a-f]{32}$');

  -- C3: anonymous read by token returns only safe fields
  set local role anon;
  select display_name, journey_title, content_hash into nm, ttl, h from public.myryra_get_public_certificate(tok);
  reset role;
  insert into cert_results(test, actual, pass) values ('C3 anon reads by token', format('%s / %s / hash %s', nm, ttl, length(h)), nm = 'Ana' and ttl = 'Inglês para entrevista' and length(h) = 64);

  -- C4: anonymous cannot read the table directly
  err := null;
  begin set local role anon; perform count(*) from public.myryra_progress_certificates; exception when others then err := sqlstate; end; reset role;
  insert into cert_results(test, actual, pass) values ('C4 anon blocked from table', coalesce(err,'NO ERROR'), err = '42501');

  -- C5: another user cannot issue for A's journey
  err := null;
  begin perform set_config('request.jwt.claims', claims_b, true); set local role authenticated;
    perform * from public.myryra_issue_progress_certificate(j, 'Intruso', true);
  exception when others then err := sqlstate; end; reset role;
  insert into cert_results(test, actual, pass) values ('C5 cross-user issue refused', coalesce(err,'NO ERROR'), err = 'P0002');

  -- C6: another user cannot see A's certificate rows
  perform set_config('request.jwt.claims', claims_b, true); set local role authenticated;
  select count(*) into n from public.myryra_progress_certificates where journey_id = j;
  reset role;
  insert into cert_results(test, actual, pass) values ('C6 cross-user rows hidden', n::text, n = 0);

  -- C7: invalid name refused; accented name and hidden title accepted
  err := null;
  begin perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    perform * from public.myryra_issue_progress_certificate(j, 'http://x.co', true);
  exception when others then err := sqlstate; end; reset role;
  insert into cert_results(test, actual, pass) values ('C7a invalid display name refused', coalesce(err,'NO ERROR'), err = '22023');
  perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
  select public_token into tok2 from public.myryra_issue_progress_certificate(j, 'João', false);
  reset role;
  set local role anon;
  select display_name, journey_title into nm, ttl from public.myryra_get_public_certificate(tok2);
  reset role;
  insert into cert_results(test, actual, pass) values ('C7b accented name, title hidden', format('%s / %s', nm, coalesce(ttl,'(oculto)')), nm = 'João' and ttl is null);

  -- C8: reissue revokes the previous token; one active per journey
  set local role anon;
  select count(*) into n from public.myryra_get_public_certificate(tok);
  reset role;
  select count(*) into v from public.myryra_progress_certificates where journey_id = j and revoked_at is null;
  insert into cert_results(test, actual, pass) values ('C8 reissue revokes old token', format('old=%s active=%s', n, v), n = 0 and v = 1);

  -- C9: revoke hides the certificate
  perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
  perform public.myryra_revoke_progress_certificate(j);
  reset role;
  set local role anon;
  select count(*) into n from public.myryra_get_public_certificate(tok2);
  reset role;
  insert into cert_results(test, actual, pass) values ('C9 revoked certificate not public', n::text, n = 0);

  -- C10: malformed token never matches
  set local role anon;
  select count(*) into n from public.myryra_get_public_certificate('''; select 1 --');
  reset role;
  insert into cert_results(test, actual, pass) values ('C10 malformed token', n::text, n = 0);

  delete from public.myryra_progress_certificates where owner_id in (a, b);
  delete from public.myryra_journey_myra_ledger where owner_id in (a, b);
  delete from public.myryra_journey_learning_progress where owner_id in (a, b);
  delete from public.myryra_journey_assigned_exercises where owner_id in (a, b);
  delete from public.myryra_journey_mission_assessment_policy where owner_id in (a, b);
  delete from public.myryra_journey_missions where journey_id in (select id from public.myryra_journeys where owner_id in (a, b));
  delete from public.myryra_journeys where owner_id in (a, b);
  delete from auth.users where id in (a, b);
end $$;

select id, test, actual, pass from cert_results order by id;
