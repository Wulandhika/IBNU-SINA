-- Usulan 3B. Jalankan hanya setelah persetujuan, pada skema public.
-- Data lama tetap tanpa pemetaan sampai dipilih oleh administrator.
BEGIN;
ALTER TABLE public.organizational_units
    ADD CONSTRAINT units_id_faculty_key UNIQUE (id, faculty_id);

ALTER TABLE public.study_programs
    ADD COLUMN unit_id bigint,
    ADD CONSTRAINT programs_unit_key UNIQUE (unit_id),
    ADD CONSTRAINT programs_unit_requires_faculty
        CHECK (unit_id IS NULL OR faculty_id IS NOT NULL),
    ADD CONSTRAINT programs_unit_faculty_fk
        FOREIGN KEY (unit_id, faculty_id)
        REFERENCES public.organizational_units (id, faculty_id);
COMMIT;
