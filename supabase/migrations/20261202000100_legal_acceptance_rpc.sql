CREATE OR REPLACE FUNCTION public.myryra_accept_legal_document(
    p_document_version_id uuid,
    p_request_id uuid,
    p_accepted boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user uuid := auth.uid();
    v_document uuid;
    v_acceptance uuid;
BEGIN
    IF v_user IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF EXISTS (
        SELECT 1 FROM auth.mfa_factors
        WHERE user_id = v_user
          AND status = 'verified'
    ) AND (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' THEN
        RAISE EXCEPTION 'MFA_REQUIRED';
    END IF;

    IF p_accepted IS DISTINCT FROM TRUE
       OR p_request_id IS NULL THEN
        RAISE EXCEPTION 'Explicit acceptance required';
    END IF;

    SELECT d.id INTO v_document
    FROM public.myryra_privacy_document_versions d
    WHERE d.status = 'published'
      AND d.effective_at <= now()
      AND d.published_at <= now()
      AND d.document_type IN ('terms', 'privacy_notice')
      AND d.document_type = (
          SELECT document_type
          FROM public.myryra_privacy_document_versions
          WHERE id = p_document_version_id
      )
    ORDER BY d.effective_at DESC,
             d.published_at DESC,
             d.id DESC
    LIMIT 1;

    IF v_document IS DISTINCT FROM p_document_version_id
       OR v_document IS NULL THEN
        RAISE EXCEPTION 'Invalid document version';
    END IF;

    INSERT INTO public.myryra_privacy_acceptances (
        user_id,
        document_version_id,
        action,
        evidence_source,
        ui_locale,
        request_id
    )
    VALUES (
        v_user,
        v_document,
        'accepted',
        'authenticated_rpc',
        'pt-BR',
        p_request_id
    )
    ON CONFLICT (user_id, request_id)
    DO NOTHING
    RETURNING id INTO v_acceptance;

    IF v_acceptance IS NULL THEN
        SELECT id INTO v_acceptance
        FROM public.myryra_privacy_acceptances
        WHERE user_id = v_user
          AND request_id = p_request_id
          AND document_version_id = v_document
          AND action = 'accepted';

        IF v_acceptance IS NULL THEN
            RAISE EXCEPTION 'Request conflict';
        END IF;
    END IF;

    RETURN v_acceptance;
END;
$function$;

REVOKE ALL ON FUNCTION
public.myryra_accept_legal_document(uuid,uuid,boolean)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.myryra_accept_legal_document(uuid,uuid,boolean)
TO authenticated;
