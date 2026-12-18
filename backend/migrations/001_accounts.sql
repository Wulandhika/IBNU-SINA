BEGIN;
ALTER TABLE public.users ADD COLUMN token_version integer NOT NULL DEFAULT 0 CHECK (token_version >= 0);
CREATE UNIQUE INDEX users_normalized_email ON public.users (lower(btrim(email)));
COMMIT;
