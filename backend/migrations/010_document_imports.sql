BEGIN;
CREATE TABLE public.document_imports (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 period_id bigint NOT NULL REFERENCES public.periods(id),
 document_title varchar(255) NOT NULL,
 document_category varchar(100) NOT NULL,
 original_filename varchar(255) NOT NULL,
 file_format varchar(10) NOT NULL CHECK(file_format IN ('docx','pdf','xlsx')),
 mime_type varchar(150) NOT NULL,
 file_size_bytes integer NOT NULL CHECK(file_size_bytes BETWEEN 1 AND 10485760),
 file_sha256 char(64) NOT NULL CHECK(file_sha256 ~ '^[a-f0-9]{64}$'),
 source_url text,
 uploaded_by bigint NOT NULL REFERENCES public.users(id),
 extraction_status text NOT NULL CHECK(extraction_status IN ('preview','needs_review','needs_ocr','failed','confirmed','cancelled')),
 raw_text text NOT NULL DEFAULT '' CHECK(octet_length(raw_text)<=2097152),
 extraction_result jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(octet_length(extraction_result::text)<=8388608),
 warnings jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(warnings)='array'),
 confirmed_by bigint REFERENCES public.users(id),
 confirmed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((extraction_status='confirmed' AND confirmed_at IS NOT NULL AND confirmed_by IS NOT NULL)
    OR (extraction_status<>'confirmed' AND confirmed_at IS NULL AND confirmed_by IS NULL))
);
CREATE UNIQUE INDEX document_import_hash_once
 ON public.document_imports(period_id,file_sha256) WHERE extraction_status<>'cancelled';
CREATE INDEX document_import_period ON public.document_imports(period_id,created_at DESC);
CREATE INDEX document_import_owner ON public.document_imports(uploaded_by,created_at DESC);

CREATE TABLE public.document_import_rows (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 import_id bigint NOT NULL REFERENCES public.document_imports(id) ON DELETE CASCADE,
 row_number integer NOT NULL CHECK(row_number BETWEEN 1 AND 5000),
 standard_code varchar(50),
 standard_name varchar(255),
 standard_statement text,
 indicator_code varchar(50),
 indicator_name varchar(255),
 target_value_text varchar(1000),
 source_location jsonb NOT NULL DEFAULT '{}'::jsonb,
 verification_status text NOT NULL CHECK(verification_status IN ('ready','needs_review','invalid')),
 issues jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(issues)='array'),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(import_id,row_number)
);
CREATE INDEX document_import_rows_import ON public.document_import_rows(import_id,row_number);

CREATE TABLE public.document_import_row_units (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 row_id bigint NOT NULL REFERENCES public.document_import_rows(id) ON DELETE CASCADE,
 unit_name text NOT NULL CHECK(length(btrim(unit_name)) BETWEEN 1 AND 200),
 unit_id bigint REFERENCES public.organizational_units(id),
 matched_at timestamptz,
 matched_by bigint REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(row_id,unit_name),
 CHECK((unit_id IS NULL AND matched_at IS NULL AND matched_by IS NULL)
    OR (unit_id IS NOT NULL AND matched_at IS NOT NULL AND matched_by IS NOT NULL))
);
CREATE UNIQUE INDEX document_import_row_unit_once
 ON public.document_import_row_units(row_id,unit_id) WHERE unit_id IS NOT NULL;
CREATE INDEX document_import_units ON public.document_import_row_units(unit_id,row_id);

CREATE TABLE public.document_import_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 import_id bigint NOT NULL REFERENCES public.document_imports(id) ON DELETE RESTRICT,
 actor_id bigint NOT NULL REFERENCES public.users(id),
 action text NOT NULL CHECK(action IN ('uploaded','corrected','confirmed','cancelled')),
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(octet_length(details::text)<=65536),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_import_events_history ON public.document_import_events(import_id,created_at,id);
COMMIT;
