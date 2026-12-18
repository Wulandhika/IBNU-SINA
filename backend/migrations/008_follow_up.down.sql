BEGIN;
LOCK public.corrective_actions,public.improvement_proposals IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.corrective_actions WHERE evaluation_detail_id IS NOT NULL OR created_by IS NOT NULL)
 OR EXISTS(SELECT FROM public.improvement_proposals WHERE num_nonnulls(evaluation_id,action_id,unit_id,proposed_indicator,source_version_id,next_version_id)>0)
 THEN RAISE EXCEPTION 'Tindak lanjut sudah terisi'; END IF;
END $$;
ALTER TABLE public.improvement_proposals DROP COLUMN evaluation_id,DROP COLUMN action_id,DROP COLUMN unit_id,
 DROP COLUMN proposed_indicator,DROP COLUMN source_version_id,DROP COLUMN next_version_id;
ALTER TABLE public.corrective_actions DROP COLUMN evaluation_detail_id,DROP COLUMN created_by,ALTER COLUMN finding_id SET NOT NULL;
COMMIT;
