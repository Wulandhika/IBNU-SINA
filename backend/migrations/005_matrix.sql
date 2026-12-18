BEGIN;
ALTER TABLE public.standard_indicators ADD COLUMN version_id bigint REFERENCES public.standard_versions;
ALTER TABLE public.standard_indicators ADD CONSTRAINT indicator_version_pair UNIQUE (id,version_id);
ALTER TABLE public.standard_versions ADD CONSTRAINT version_standard_pair UNIQUE(id,standard_id);
ALTER TABLE public.standard_indicators ADD CONSTRAINT indicator_parent FOREIGN KEY(version_id,standard_id)
 REFERENCES public.standard_versions(id,standard_id);
CREATE TABLE public.standard_assignments(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 period_id bigint NOT NULL REFERENCES public.periods,
 unit_id bigint NOT NULL REFERENCES public.organizational_units,
 standard_id bigint NOT NULL REFERENCES public.quality_standards,
 version_id bigint NOT NULL,
 assigned_by bigint NOT NULL REFERENCES public.users,
 assigned_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'assigned' CHECK(status='assigned'),
 FOREIGN KEY(version_id,standard_id) REFERENCES public.standard_versions(id,standard_id),
 UNIQUE(period_id,unit_id,standard_id),
 UNIQUE(id,period_id,unit_id,version_id),
 UNIQUE(id,period_id,unit_id,standard_id)
);
ALTER TABLE public.standard_targets ADD COLUMN assignment_id bigint, ADD COLUMN version_id bigint,
 ADD CONSTRAINT target_scope CHECK(assignment_id IS NULL OR (unit_id IS NOT NULL AND version_id IS NOT NULL)),
 ADD CONSTRAINT target_owner FOREIGN KEY(assignment_id,period_id,unit_id,version_id)
 REFERENCES public.standard_assignments(id,period_id,unit_id,version_id),
 ADD CONSTRAINT target_indicator FOREIGN KEY(indicator_id,version_id) REFERENCES public.standard_indicators(id,version_id),
 ADD UNIQUE(assignment_id,indicator_id);
ALTER TABLE public.documents ADD COLUMN period_id bigint REFERENCES public.periods,
 ADD COLUMN version_id bigint REFERENCES public.standard_versions;
CREATE INDEX documents_period ON public.documents(period_id,version_id);
COMMIT;
