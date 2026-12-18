BEGIN;
LOCK public.implementations,public.indicator_realizations,public.evidence_documents IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.implementations WHERE assignment_id IS NOT NULL OR term_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.indicator_realizations WHERE assignment_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.evidence_documents WHERE external_url IS NOT NULL OR description IS NOT NULL)
 THEN RAISE EXCEPTION 'Laporan terisi'; END IF;
END $$;
DROP INDEX public.proof_realization;
ALTER TABLE public.evidence_documents DROP COLUMN external_url,DROP COLUMN description;
ALTER TABLE public.indicator_realizations DROP COLUMN assignment_id;
ALTER TABLE public.implementations DROP COLUMN assignment_id,DROP COLUMN term_id;
COMMIT;
