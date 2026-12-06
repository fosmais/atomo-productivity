-- P0: myryra_accept_legal_document (20261202000100) records evidence_source = 'authenticated_rpc',
-- but the table check constraint only allowed registration/google_onboarding/settings,
-- so every acceptance failed with 23514. Additive fix: allow the RPC's value. No RLS/MFA change.
alter table public.myryra_privacy_acceptances
  drop constraint if exists myryra_privacy_acceptances_evidence_source_check;
alter table public.myryra_privacy_acceptances
  add constraint myryra_privacy_acceptances_evidence_source_check
  check (evidence_source = any (array['registration'::text, 'google_onboarding'::text, 'settings'::text, 'authenticated_rpc'::text]));
