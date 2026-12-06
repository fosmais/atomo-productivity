-- MYRYRA — HML regression for "Meta → Agenda em 1 toque" booking (myryra_book_journey_lesson).
-- Run ONLY on homologation. Synthetic user, results in a temp table, full cleanup.
create temporary table if not exists agenda_results (id serial, test text, actual text, pass boolean);
truncate agenda_results;
grant insert, select on agenda_results to authenticated;
grant usage on sequence agenda_results_id_seq to authenticated;

do $$
declare
  a uuid := 'aaaaaaaa-0000-4000-8000-00000000a011';
  b uuid := 'bbbbbbbb-0000-4000-8000-00000000b022';
  claims_a text := json_build_object('sub','aaaaaaaa-0000-4000-8000-00000000a011','role','authenticated','aal','aal1')::text;
  claims_b text := json_build_object('sub','bbbbbbbb-0000-4000-8000-00000000b022','role','authenticated','aal','aal1')::text;
  j uuid; m1 uuid; m2 uuid; ev uuid; err text; t timestamptz := date_trunc('hour', now()) + interval '2 days';
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (a,'authenticated','authenticated','hml-agenda-a@example.invalid','{}','{}',now(),now()),
         (b,'authenticated','authenticated','hml-agenda-b@example.invalid','{}','{}',now(),now())
  on conflict (id) do nothing;

  perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
  j := public.myryra_create_journey_with_missions('Agenda HML', null, null, array['Aula de inglês 1','Aula de inglês 2']);
  reset role;
  select id into m1 from public.myryra_journey_missions where journey_id = j and title = 'Aula de inglês 1';
  select id into m2 from public.myryra_journey_missions where journey_id = j and title = 'Aula de inglês 2';

  -- A1: approved slot is booked as a 20-minute blocking event
  err := null; ev := null;
  begin perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    ev := public.myryra_book_journey_lesson(j, m1, t);
  exception when others then err := sqlerrm; end; reset role;
  insert into agenda_results(test, actual, pass) select 'A1 book approved slot', coalesce(err, 'ok'),
    err is null and exists(select 1 from public.events e where e.id = ev and e.blocks_time and e.ends_at - e.starts_at = interval '20 minutes');

  -- A2: same mission twice is refused (no duplicate booking)
  err := null;
  begin perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    perform public.myryra_book_journey_lesson(j, m1, t + interval '1 day');
  exception when others then err := sqlstate; end; reset role;
  insert into agenda_results(test, actual, pass) values ('A2 duplicate mission refused', coalesce(err,'NO ERROR'), err = '23505');

  -- A3: overlapping slot is refused (calendar conflict)
  err := null;
  begin perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    perform public.myryra_book_journey_lesson(j, m2, t + interval '10 minutes');
  exception when others then err := sqlstate; end; reset role;
  insert into agenda_results(test, actual, pass) values ('A3 overlapping slot refused', coalesce(err,'NO ERROR'), err = '23P01');

  -- A4: another user cannot book a mission of A's journey
  err := null;
  begin perform set_config('request.jwt.claims', claims_b, true); set local role authenticated;
    perform public.myryra_book_journey_lesson(j, m2, t + interval '1 day');
  exception when others then err := sqlstate; end; reset role;
  insert into agenda_results(test, actual, pass) values ('A4 cross-user booking refused', coalesce(err,'NO ERROR'), err = 'P0002');

  -- A5: past time refused
  err := null;
  begin perform set_config('request.jwt.claims', claims_a, true); set local role authenticated;
    perform public.myryra_book_journey_lesson(j, m2, now() - interval '1 hour');
  exception when others then err := sqlstate; end; reset role;
  insert into agenda_results(test, actual, pass) values ('A5 past time refused', coalesce(err,'NO ERROR'), err = '22023');

  delete from public.events where user_id in (a, b);
  delete from public.myryra_journey_mission_assessment_policy where owner_id in (a, b);
  delete from public.myryra_journey_missions where journey_id in (select id from public.myryra_journeys where owner_id in (a, b));
  delete from public.myryra_journeys where owner_id in (a, b);
  delete from auth.users where id in (a, b);
end $$;

select id, test, actual, pass from agenda_results order by id;
