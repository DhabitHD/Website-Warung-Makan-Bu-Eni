-- Migrasi 001 (keputusan K4, 3 Des 2026): nomor_meja wajib pada pesanan.
-- Idempoten: hanya mengubah kolom bila masih nullable.
-- Untuk database yang sudah terpasang; database baru sudah NOT NULL via schema.sql.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pesanan'
      AND column_name = 'nomor_meja' AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE pesanan ALTER COLUMN nomor_meja SET NOT NULL;
    RAISE NOTICE '001: nomor_meja diset NOT NULL';
  ELSE
    RAISE NOTICE '001: nomor_meja sudah NOT NULL, dilewati';
  END IF;
END
$$;
