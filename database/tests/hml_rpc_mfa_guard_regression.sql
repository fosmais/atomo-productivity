-- MYRYRA — HML regression: MFA guard in SECURITY DEFINER RPCs. Homologation only.
create temporary table if not exists mfa_results (id serial, test text, actual text, pass boolean);
truncate mfa_results;
grant insert, select on mfa_results to authenticated;
grant usage on sequence mfa_results_id_seq to authenticated;

do $$
declare
  m uuid := 'aaaaaaaa-0000-4000-8000-00000000a061';  -- has a verified authenticator
  n uuid := 'bbbbbbbb-0000-4000-8000-00000000b062';  -- no authenticator
  m1 text := json_build_object('sub','aaaaaaaa-0000-4000-8000-00000000a061','role','authenticated','aal','aal1')::text;
  m2 text := json_build_object('sub','aaaaaaaa-0000-4000-8000-00000000a061','role','authenticated','aal','aal2')::text;
  n1 text := json_build_object('sub','bbbbbbbb-0000-4000-8000-00000000b062','role','authenticated','aal','aal1')::text;
  j uuid; jn uuid; err text; tok text; cnt int;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (m,'authenticated','authenticated','hml-mfa-m@example.invalid','{}','{}',now(),now()),
         (n,'authenticated','authenticated','hml-mfa-n@example.invalid','{}','{}',now(),now())
  on conflict (id) do nothing;
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values ('cccccccc-0000-4000-8000-00000000c063', m, 'hml-totp', 'totp', 'verified', now(), now()) on conflict (id) do nothing;

  perform set_config('request.jwt.claims', m2, true); set local role authenticated;
  j := public.myryra_create_journey_with_missions('Concurso TRT', null, null, array['Estudar Português']);
  reset role;
  perform set_config('request.jwt.claims', n1, true); set local role authenticated;
  jn := public.myryra_create_journey_with_missions('Abrir ONG', null, null, array['Estatuto']);
  reset role;

  err := null;
  begin perform set_config('request.jwt.claims', m1, true); set local role authenticated; perform public.myryra_create_buddy_invite(j, 'Ana', false);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G1 enrolled user at aal1 cannot create buddy invite', coalesce(err,'NO ERROR'), err = '42501');

  err := null;
  begin perform set_config('request.jwt.claims', m2, true); set local role authenticated; tok := public.myryra_create_buddy_invite(j, 'Ana', false);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G2 enrolled user at aal2 can create buddy invite', coalesce(err,'ok'), err is null and tok is not null);

  err := null;
  begin perform set_config('request.jwt.claims', n1, true); set local role authenticated; perform public.myryra_create_buddy_invite(jn, 'Bia', false);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G3 user without authenticator works at aal1', coalesce(err,'ok'), err is null);

  err := null;
  begin perform set_config('request.jwt.claims', m1, true); set local role authenticated; perform public.myryra_save_public_profile('mfa-teste', 'Ana', null, true);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G4 aal1 cannot publish portfolio', coalesce(err,'NO ERROR'), err = '42501');

  err := null;
  begin perform set_config('request.jwt.claims', m1, true); set local role authenticated; perform public.myryra_revoke_progress_certificate(j);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G5 aal1 cannot revoke certificate', coalesce(err,'NO ERROR'), err = '42501');

  err := null;
  begin perform set_config('request.jwt.claims', m1, true); set local role authenticated; perform public.myryra_issue_progress_certificate(j, 'Ana', false);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G6 aal1 cannot issue certificate', coalesce(err,'NO ERROR'), err = '42501');

  -- invite from n accepted by m at aal1 must fail; at aal2 succeeds; following hidden at aal1
  perform set_config('request.jwt.claims', n1, true); set local role authenticated;
  tok := (select invite_token from public.myryra_journey_buddies where owner_id = n limit 1);
  reset role;
  err := null;
  begin perform set_config('request.jwt.claims', m1, true); set local role authenticated; perform public.myryra_accept_buddy_invite(tok);
  exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G7 aal1 cannot accept invite', coalesce(err,'NO ERROR'), err = '42501');

  perform set_config('request.jwt.claims', m2, true); set local role authenticated; perform public.myryra_accept_buddy_invite(tok); reset role;
  perform set_config('request.jwt.claims', m1, true); set local role authenticated;
  select count(*) into cnt from public.myryra_buddy_following();
  select cnt * 10 + count(*) into cnt from public.myryra_preview_buddy_invite(tok);
  reset role;
  insert into mfa_results(test, actual, pass) values ('G8 aal1 sees nothing in following/preview', cnt::text, cnt = 0);
  perform set_config('request.jwt.claims', m2, true); set local role authenticated;
  select count(*) into cnt from public.myryra_buddy_following();
  reset role;
  insert into mfa_results(test, actual, pass) values ('G9 aal2 sees following', cnt::text, cnt = 1);

  err := null;
  begin set local role anon; perform public.myryra_mfa_satisfied(); exception when others then err := sqlstate; end; reset role;
  insert into mfa_results(test, actual, pass) values ('G10 anon cannot call the guard', coalesce(err,'NO ERROR'), err = '42501');

  delete from public.myryra_public_profiles where owner_id in (m, n);
  delete from public.myryra_journey_buddies where owner_id in (m, n);
  delete from public.myryra_journey_mission_assessment_policy where owner_id in (m, n);
  delete from public.myryra_journey_missions where journey_id in (select id from public.myryra_journeys where owner_id in (m, n));
  delete from public.myryra_journeys where owner_id in (m, n);
  delete from auth.mfa_factors where user_id in (m, n);
  delete from auth.users where id in (m, n);
end $$;

select id, test, actual, pass from mfa_results order by id;
