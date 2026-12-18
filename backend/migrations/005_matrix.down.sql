BEGIN;
LOCK public.standard_assignments,public.documents,public.standard_indicators,public.standard_targets IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.standard_assignments) OR EXISTS(SELECT FROM public.documents WHERE period_id IS NOT NULL OR version_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.standard_indicators WHERE version_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.standard_targets WHERE assignment_id IS NOT NULL OR version_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Data matriks terisi'; END IF;
END $$;
ALTER TABLE public.documents DROP COLUMN period_id,DROP COLUMN version_id;
ALTER TABLE public.standard_targets DROP COLUMN assignment_id,DROP COLUMN version_id;
DROP TABLE public.standard_assignments;
ALTER TABLE public.standard_indicators DROP COLUMN version_id;
ALTER TABLE public.standard_versions DROP CONSTRAINT version_standard_pair;
COMMIT;
