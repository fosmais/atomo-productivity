ALTER TABLE public.events ADD COLUMN IF NOT EXISTS teacher_session_id uuid REFERENCES public.mika_teacher_sessions(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS events_teacher_session_unique ON public.events(teacher_session_id);
CREATE OR REPLACE FUNCTION public.myryra_sync_teacher_calendar() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.scheduled_at IS NULL OR NEW.status = 'cancelled' THEN
   DELETE FROM public.events WHERE teacher_session_id=NEW.id AND user_id=NEW.owner_id;
 ELSIF NEW.status='active' THEN
   INSERT INTO public.events(user_id,title,starts_at,ends_at,category,blocks_time,teacher_session_id)
   VALUES(NEW.owner_id,'MIKA Professora: '||NEW.topic,NEW.scheduled_at,NEW.scheduled_at+make_interval(mins=>NEW.duration_minutes),'study',true,NEW.id)
   ON CONFLICT(teacher_session_id) DO UPDATE SET title=excluded.title,starts_at=excluded.starts_at,ends_at=excluded.ends_at,deleted_at=NULL WHERE events.user_id=NEW.owner_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Calendar ownership mismatch'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.myryra_sync_teacher_calendar() FROM PUBLIC,anon;
CREATE TRIGGER myryra_sync_teacher_calendar AFTER INSERT OR UPDATE OF scheduled_at,topic,duration_minutes,status ON public.mika_teacher_sessions FOR EACH ROW EXECUTE FUNCTION public.myryra_sync_teacher_calendar();
