BEGIN;
ALTER TABLE public.evaluations ADD COLUMN implementation_id bigint REFERENCES public.implementations,
 ADD COLUMN evaluator_term_id bigint REFERENCES public.office_terms,
 ADD COLUMN assigned_by bigint REFERENCES public.users,
 ADD UNIQUE(implementation_id,evaluator_term_id);
CREATE INDEX review_term ON public.evaluations(evaluator_term_id,period_id);
ALTER TABLE public.evaluation_details ADD COLUMN realization_id bigint REFERENCES public.indicator_realizations,
 ADD UNIQUE(evaluation_id,realization_id);
ALTER TABLE public.ami_assignments ADD COLUMN auditor_term_id bigint REFERENCES public.office_terms;
ALTER TABLE public.ami_instruments ADD COLUMN schedule_id bigint REFERENCES public.ami_schedules;
CREATE INDEX instruments_schedule ON public.ami_instruments(schedule_id);
CREATE TABLE public.evaluation_ai_suggestions(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 evaluation_id bigint NOT NULL REFERENCES public.evaluations,
 generated_by bigint NOT NULL REFERENCES public.users,
 generated_at timestamptz NOT NULL DEFAULT now(),
 provider varchar(40) NOT NULL,
 suggestion_text text NOT NULL,
 request_id varchar(80) NOT NULL,
 UNIQUE(evaluation_id,request_id)
);
COMMIT;
