-- Regression for 20261206170000: an authenticated acceptance must persist (was 23514).
-- Runs in a DO block that always raises at the end, so nothing is kept.
do $$
declare v_user uuid := gen_random_uuid(); v_doc uuid; v_id uuid; v_id2 uuid; v_src text;
begin
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  values (v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qa-legal-'||v_user||'@example.invalid', now(), now());
  select id into v_doc from public.myryra_privacy_document_versions
   where status='published' and document_type='terms' order by effective_at desc, published_at desc, id desc limit 1;
  perform set_config('request.jwt.claim.sub', v_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_user::text, 'role','authenticated','aal','aal1')::text, true);
  v_id := public.myryra_accept_legal_document(v_doc, '11111111-1111-4111-8111-111111111111', true);
  v_id2 := public.myryra_accept_legal_document(v_doc, '11111111-1111-4111-8111-111111111111', true);
  select evidence_source into v_src from public.myryra_privacy_acceptances where id = v_id;
  raise exception 'TEST_RESULT ok=% idempotent=% source=% (rolled back)', v_id is not null, v_id = v_id2, v_src;
end $$;
-- Expected (HML 06/12): TEST_RESULT ok=t idempotent=t source=authenticated_rpc (rolled back)
