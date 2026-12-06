-- Regression for 20261206180000_lesson_reviews. Always rolls back.
-- Expected (HML 06/12): TEST_RESULT R1-R9 PASS (rolled back)
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); s uuid := gen_random_uuid(); n int; r uuid; ok boolean; vis int; denied boolean := false; due timestamptz;
begin
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
   (a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-a-'||a||'@example.invalid',now(),now()),
   (b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-b-'||b||'@example.invalid',now(),now());
  insert into public.mika_teacher_sessions (id, owner_id, topic, level, status) values (s, a, 'Revisão QA', 'iniciante', 'active');
  perform set_config('request.jwt.claims', json_build_object('sub',a::text,'role','authenticated','aal','aal1')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  n := public.myryra_schedule_lesson_reviews(s); if n <> 3 then raise exception 'R1 fail %', n; end if;
  n := public.myryra_schedule_lesson_reviews(s); if n <> 0 then raise exception 'R2 fail %', n; end if;
  select id into r from public.myryra_lesson_reviews where session_id = s and stage = 1;
  ok := public.myryra_complete_lesson_review(r, true);
  select due_at into due from public.myryra_lesson_reviews where id = r;
  if not ok or due < now() + interval '23 hours' then raise exception 'R3 fail'; end if;
  if not public.myryra_complete_lesson_review(r) then raise exception 'R4 fail'; end if;
  if public.myryra_complete_lesson_review(r) then raise exception 'R5 fail'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',b::text,'role','authenticated','aal','aal1')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into vis from public.myryra_lesson_reviews; if vis <> 0 then raise exception 'R6 fail %', vis; end if;
  begin perform public.myryra_schedule_lesson_reviews(s); exception when others then denied := true; end;
  if not denied then raise exception 'R7 fail'; end if;
  if public.myryra_complete_lesson_review(gen_random_uuid()) then raise exception 'R8 fail'; end if;
  denied := false;
  begin insert into public.myryra_lesson_reviews(owner_id, session_id, stage, due_at) values (b, s, 3, now()); exception when others then denied := true; end;
  if not denied then raise exception 'R9 fail'; end if;
  reset role;
  raise exception 'TEST_RESULT R1-R9 PASS (rolled back)';
end $$;
