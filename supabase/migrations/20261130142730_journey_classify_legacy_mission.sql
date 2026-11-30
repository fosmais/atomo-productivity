CREATE OR REPLACE FUNCTION public.myryra_classify_legacy_mission(p_mission uuid, p_owner uuid, p_required boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
IF p_required IS NULL THEN RAISE EXCEPTION 'Classification required' USING ERRCODE='22023'; END IF;
INSERT INTO public.myryra_journey_mission_assessment_policy(mission_id,owner_id,requires_assessment,minimum_score)
SELECT m.id,j.owner_id,p_required,70 FROM public.myryra_journey_missions m JOIN public.myryra_journeys j ON j.id=m.journey_id WHERE m.id=p_mission AND j.owner_id=p_owner AND m.status='pending' AND (p_required OR NOT EXISTS(SELECT 1 FROM public.myryra_journey_assigned_exercises e WHERE e.mission_id=m.id))
ON CONFLICT(mission_id) DO NOTHING;
RETURN FOUND;
END $function$;
REVOKE ALL ON FUNCTION public.myryra_classify_legacy_mission(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.myryra_classify_legacy_mission(uuid,uuid,boolean) TO service_role;
