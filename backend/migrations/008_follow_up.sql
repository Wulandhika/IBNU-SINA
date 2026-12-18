BEGIN;
ALTER TABLE public.corrective_actions ALTER COLUMN finding_id DROP NOT NULL,
 ADD COLUMN evaluation_detail_id bigint REFERENCES public.evaluation_details,
 ADD COLUMN created_by bigint REFERENCES public.users,
 ADD CONSTRAINT action_origin CHECK(num_nonnulls(finding_id,evaluation_detail_id)=1);
CREATE INDEX action_eval ON public.corrective_actions(evaluation_detail_id);
ALTER TABLE public.improvement_proposals
 ADD COLUMN evaluation_id bigint REFERENCES public.evaluations,
 ADD COLUMN action_id bigint REFERENCES public.corrective_actions,
 ADD COLUMN unit_id bigint REFERENCES public.organizational_units,
 ADD COLUMN proposed_indicator text,
 ADD COLUMN source_version_id bigint REFERENCES public.standard_versions,
 ADD COLUMN next_version_id bigint REFERENCES public.standard_versions;
CREATE INDEX proposals_period_unit ON public.improvement_proposals(period_id,unit_id);
COMMIT;
