CREATE OR REPLACE FUNCTION public.myryra_validate_teacher_event_owner() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.teacher_session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.mika_teacher_sessions s WHERE s.id=NEW.teacher_session_id AND s.owner_id=NEW.user_id) THEN
 RAISE EXCEPTION 'Invalid teacher session ownership' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.myryra_validate_teacher_event_owner() FROM PUBLIC,anon;
CREATE TRIGGER myryra_validate_teacher_event_owner BEFORE INSERT OR UPDATE OF teacher_session_id,user_id ON public.events FOR EACH ROW EXECUTE FUNCTION public.myryra_validate_teacher_event_owner();
