CREATE OR REPLACE FUNCTION public.myryra_sync_calendar_teacher() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
 IF OLD.teacher_session_id IS NOT NULL AND NEW.teacher_session_id IS DISTINCT FROM OLD.teacher_session_id THEN
 RAISE EXCEPTION 'Teacher session link cannot be changed' USING ERRCODE='23514';
 END IF;
 IF NEW.teacher_session_id IS NOT NULL AND (NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.starts_at IS DISTINCT FROM OLD.starts_at) THEN
 UPDATE public.mika_teacher_sessions SET scheduled_at=CASE WHEN NEW.deleted_at IS NOT NULL THEN NULL ELSE NEW.starts_at END WHERE id=NEW.teacher_session_id AND owner_id=NEW.user_id AND status='active';
 IF NOT FOUND THEN RAISE EXCEPTION 'Active lesson not found' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.myryra_sync_calendar_teacher() FROM PUBLIC,anon;
CREATE TRIGGER myryra_sync_calendar_teacher AFTER UPDATE OF starts_at,deleted_at,teacher_session_id ON public.events FOR EACH ROW EXECUTE FUNCTION public.myryra_sync_calendar_teacher();
CREATE OR REPLACE FUNCTION public.myryra_sync_teacher_calendar() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
 IF NEW.scheduled_at IS NULL OR NEW.status='cancelled' THEN DELETE FROM public.events WHERE teacher_session_id=NEW.id AND user_id=NEW.owner_id;
 ELSIF NEW.status='active' THEN
 INSERT INTO public.events(user_id,title,starts_at,ends_at,category,blocks_time,teacher_session_id) VALUES(NEW.owner_id,'MIKA Professora: '||NEW.topic,NEW.scheduled_at,NEW.scheduled_at+make_interval(mins=>NEW.duration_minutes),'study',true,NEW.id)
 ON CONFLICT(teacher_session_id) DO UPDATE SET title=excluded.title,starts_at=excluded.starts_at,ends_at=excluded.ends_at,deleted_at=NULL WHERE events.user_id=NEW.owner_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Calendar ownership mismatch'; END IF;
 END IF;
 RETURN NEW;
END $$;
