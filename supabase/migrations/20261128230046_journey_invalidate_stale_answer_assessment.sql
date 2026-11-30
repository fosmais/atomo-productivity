CREATE OR REPLACE FUNCTION public.myryra_protect_learning_assessment() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $f$
BEGIN
 IF current_user IN ('authenticated','anon') THEN
  IF TG_OP='INSERT' THEN
   IF NEW.assessment_score IS NOT NULL OR NEW.assessment_passed IS NOT NULL OR NEW.assessed_at IS NOT NULL OR NEW.assessed_exercise_id IS NOT NULL OR NEW.feedback IS NOT NULL OR NEW.assessment_attempts <> 0 THEN RAISE EXCEPTION 'Assessment fields are server-managed' USING ERRCODE='42501'; END IF;
  ELSIF ROW(NEW.assessment_score,NEW.assessment_passed,NEW.assessed_at,NEW.assessed_exercise_id,NEW.feedback,NEW.assessment_attempts) IS DISTINCT FROM ROW(OLD.assessment_score,OLD.assessment_passed,OLD.assessed_at,OLD.assessed_exercise_id,OLD.feedback,OLD.assessment_attempts) THEN RAISE EXCEPTION 'Assessment fields are server-managed' USING ERRCODE='42501';
  END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.answer IS DISTINCT FROM OLD.answer AND NEW.assessed_at IS NOT DISTINCT FROM OLD.assessed_at THEN
   NEW.assessment_score := NULL; NEW.assessment_passed := NULL; NEW.assessed_at := NULL; NEW.assessed_exercise_id := NULL; NEW.feedback := NULL;
  END IF;
 END IF;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.myryra_protect_learning_assessment() FROM PUBLIC, anon, authenticated;
