BEGIN;
LOCK public.document_import_events,public.document_import_row_units,public.document_import_rows,public.document_imports IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.document_imports) THEN
  RAISE EXCEPTION 'Rollback ditolak: histori document import harus dipertahankan';
 END IF;
END $$;
DROP TABLE public.document_import_events;
DROP TABLE public.document_import_row_units;
DROP TABLE public.document_import_rows;
DROP TABLE public.document_imports;
COMMIT;
