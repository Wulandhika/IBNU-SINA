-- Cabut semua sesi melalui rotasi kunci sebelum kembali ke aplikasi lama.
BEGIN;
DROP INDEX public.users_normalized_email;
ALTER TABLE public.users DROP COLUMN token_version;
COMMIT;
