BEGIN;
LOCK public.evaluations,public.evaluation_details,public.ami_assignments,public.ami_instruments,public.evaluation_ai_suggestions IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.evaluations WHERE implementation_id IS NOT NULL OR evaluator_term_id IS NOT NULL OR assigned_by IS NOT NULL)
 OR EXISTS(SELECT FROM public.evaluation_details WHERE realization_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.ami_assignments WHERE auditor_term_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.ami_instruments WHERE schedule_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.evaluation_ai_suggestions)
 THEN RAISE EXCEPTION 'Evaluasi sudah terisi'; END IF;
END $$;
DROP TABLE public.evaluation_ai_suggestions;
ALTER TABLE public.evaluations DROP COLUMN implementation_id,DROP COLUMN evaluator_term_id,DROP COLUMN assigned_by;
ALTER TABLE public.evaluation_details DROP COLUMN realization_id;
ALTER TABLE public.ami_assignments DROP COLUMN auditor_term_id;
ALTER TABLE public.ami_instruments DROP COLUMN schedule_id;
COMMIT;
