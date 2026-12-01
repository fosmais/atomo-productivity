CREATE OR REPLACE FUNCTION public.myryra_sync_calendar_teacher() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE minutes numeric;
BEGIN
 IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
 IF OLD.teacher_session_id IS DISTINCT FROM NEW.teacher_session_id THEN RAISE EXCEPTION 'Teacher session link cannot be changed' USING ERRCODE='23514'; END IF;
 IF NEW.teacher_session_id IS NOT NULL AND (NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at) THEN
 minutes:=extract(epoch FROM (NEW.ends_at-NEW.starts_at))/60;
 IF minutes NOT IN (15,20,30,45,60) THEN RAISE EXCEPTION 'Invalid lesson duration' USING ERRCODE='23514'; END IF;
 UPDATE public.mika_teacher_sessions SET scheduled_at=CASE WHEN NEW.deleted_at IS NOT NULL THEN NULL ELSE NEW.starts_at END,duration_minutes=minutes::integer WHERE id=NEW.teacher_session_id AND owner_id=NEW.user_id AND status='active';
 IF NOT FOUND THEN RAISE EXCEPTION 'Active lesson not found' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER myryra_sync_calendar_teacher ON public.events;
CREATE TRIGGER myryra_sync_calendar_teacher AFTER UPDATE OF starts_at,ends_at,deleted_at,teacher_session_id ON public.events FOR EACH ROW EXECUTE FUNCTION public.myryra_sync_calendar_teacher();
CREATE FUNCTION public.myryra_clear_deleted_teacher_event() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF pg_trigger_depth()=1 AND OLD.teacher_session_id IS NOT NULL THEN
 UPDATE public.mika_teacher_sessions SET scheduled_at=NULL WHERE id=OLD.teacher_session_id AND owner_id=OLD.user_id AND status='active';
 END IF;
 RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.myryra_clear_deleted_teacher_event() FROM PUBLIC,anon;
CREATE TRIGGER myryra_clear_deleted_teacher_event AFTER DELETE ON public.events FOR EACH ROW EXECUTE FUNCTION public.myryra_clear_deleted_teacher_event();
