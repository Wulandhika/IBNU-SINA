BEGIN;
-- Salinan editorial teks yang secara eksplisit disetujui, tanpa FK ke bukti internal.
CREATE TABLE public.publications (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 category text NOT NULL CHECK(category IN ('profile','news','accreditations','standards','documents')),
 title varchar(255) NOT NULL, content text NOT NULL,
 approval_reference varchar(255) NOT NULL CHECK(btrim(approval_reference)<>''),
 published_by bigint NOT NULL REFERENCES public.users,
 published_at timestamptz NOT NULL DEFAULT now(),
 withdrawn_at timestamptz
);
CREATE INDEX public_category ON public.publications(category,published_at DESC) WHERE withdrawn_at IS NULL;
COMMIT;
