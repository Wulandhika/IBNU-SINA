BEGIN;
LOCK public.periods IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.periods WHERE annual_start IS NOT NULL AND
   (annual_start<>2026 OR period_name<>'PPEPP 2026/2027' OR status='closed'))
 OR EXISTS(SELECT FROM public.activity_logs WHERE table_name='periods') THEN
 RAISE EXCEPTION 'Periode sudah digunakan'; END IF;
END $$;
-- Hanya baris baru bawaan 004. FK tetap melindungi periode yang sudah direferensikan.
DELETE FROM public.periods WHERE annual_start=2026;
DROP INDEX public.one_active_cycle;
ALTER TABLE public.periods DROP COLUMN annual_start;
COMMIT;
