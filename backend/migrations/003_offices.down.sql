BEGIN;
LOCK public.positions, public.office_terms IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.positions) THEN RAISE EXCEPTION 'Jabatan terisi'; END IF;
END $$;
DROP TABLE public.office_terms, public.positions;
COMMIT;
