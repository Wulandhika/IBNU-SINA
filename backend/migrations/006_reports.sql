BEGIN;
ALTER TABLE public.implementations ADD COLUMN assignment_id bigint UNIQUE,
 ADD COLUMN term_id bigint REFERENCES public.office_terms,
 ADD CONSTRAINT report_scope FOREIGN KEY(assignment_id,period_id,unit_id,standard_id)
 REFERENCES public.standard_assignments(id,period_id,unit_id,standard_id),
 ADD UNIQUE(id,assignment_id);
ALTER TABLE public.indicator_realizations ADD COLUMN assignment_id bigint,
 ADD CONSTRAINT realization_assignment FOREIGN KEY(implementation_id,assignment_id) REFERENCES public.implementations(id,assignment_id),
 ADD CONSTRAINT realization_target FOREIGN KEY(assignment_id,indicator_id) REFERENCES public.standard_targets(assignment_id,indicator_id);
ALTER TABLE public.evidence_documents ADD COLUMN external_url text,
 ADD COLUMN description text, ADD CONSTRAINT drive_only CHECK(external_url IS NULL OR
 (realization_id IS NOT NULL AND external_url ~ '^https://(drive|docs)[.]google[.]com/'));
CREATE INDEX proof_realization ON public.evidence_documents(realization_id);
COMMIT;
