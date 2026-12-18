BEGIN;
-- Baris semester lama tidak diubah dan tidak menjadi siklus tahunan.
ALTER TABLE public.periods ADD COLUMN annual_start integer UNIQUE,
 ADD CONSTRAINT annual_calendar CHECK (annual_start IS NULL OR (
 annual_start BETWEEN 1900 AND 9998 AND academic_year IS NOT NULL
 AND academic_year=annual_start::text||'/'||(annual_start+1)::text
 AND start_date=make_date(annual_start,9,1)
 AND end_date=make_date(annual_start+1,8,31)
 AND status IS NOT NULL AND status IN ('draft','active','closed')));
CREATE UNIQUE INDEX one_active_cycle ON public.periods(status) WHERE annual_start IS NOT NULL AND status='active';
INSERT INTO public.periods(period_name,academic_year,annual_start,start_date,end_date,status)
VALUES ('PPEPP 2026/2027','2026/2027',2026,DATE '2026-09-01',DATE '2027-08-31',
 CASE WHEN (now() AT TIME ZONE 'Asia/Jakarta')::date BETWEEN DATE '2026-09-01' AND DATE '2027-08-31'
 THEN 'active' ELSE 'draft' END);
COMMIT;
