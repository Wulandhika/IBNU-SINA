BEGIN;
LOCK public.publications IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN IF EXISTS(SELECT FROM public.publications) THEN RAISE EXCEPTION 'Riwayat publikasi terisi'; END IF; END $$;
DROP TABLE public.publications;
COMMIT;
