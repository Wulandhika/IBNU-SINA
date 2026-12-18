-- Tolak rollback bila ada pemetaan agar tidak menghilangkan data.
BEGIN;
LOCK TABLE public.study_programs IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.study_programs WHERE unit_id IS NOT NULL) THEN
        RAISE EXCEPTION 'Rollback dibatalkan karena pemetaan prodi sudah terisi';
    END IF;
END;
$$;
ALTER TABLE public.study_programs
    DROP CONSTRAINT programs_unit_faculty_fk,
    DROP CONSTRAINT programs_unit_requires_faculty,
    DROP CONSTRAINT programs_unit_key,
    DROP COLUMN unit_id;
ALTER TABLE public.organizational_units DROP CONSTRAINT units_id_faculty_key;
COMMIT;
