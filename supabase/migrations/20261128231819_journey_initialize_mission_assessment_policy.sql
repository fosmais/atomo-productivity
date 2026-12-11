CREATE OR REPLACE FUNCTION public.myryra_initialize_mission_assessment_policy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
 INSERT INTO public.myryra_journey_mission_assessment_policy(mission_id,owner_id,requires_assessment,minimum_score)
 SELECT NEW.id,j.owner_id,true,70 FROM public.myryra_journeys j WHERE j.id=NEW.journey_id
 ON CONFLICT (mission_id) DO NOTHING;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.myryra_initialize_mission_assessment_policy() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER myryra_initialize_mission_assessment_policy AFTER INSERT ON public.myryra_journey_missions FOR EACH ROW EXECUTE FUNCTION public.myryra_initialize_mission_assessment_policy();
