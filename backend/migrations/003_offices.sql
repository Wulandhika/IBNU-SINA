BEGIN;
CREATE TABLE public.positions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 title varchar(150) NOT NULL CHECK (btrim(title)<>''),
 role_id bigint NOT NULL REFERENCES public.roles,
 unit_id bigint NOT NULL REFERENCES public.organizational_units,
 UNIQUE(unit_id,title)
);
CREATE TABLE public.office_terms (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 position_id bigint NOT NULL REFERENCES public.positions,
 user_id bigint NOT NULL REFERENCES public.users,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 ends_on date,
 revoked_at timestamptz,
 appointed_by bigint NOT NULL REFERENCES public.users,
 CHECK(revoked_at IS NULL OR revoked_at>=started_at),
 CHECK(ends_on IS NULL OR ends_on>=(started_at AT TIME ZONE 'Asia/Jakarta')::date)
);
CREATE UNIQUE INDEX one_current_term ON public.office_terms(position_id) WHERE revoked_at IS NULL;
CREATE INDEX terms_user ON public.office_terms(user_id,position_id);
COMMIT;
