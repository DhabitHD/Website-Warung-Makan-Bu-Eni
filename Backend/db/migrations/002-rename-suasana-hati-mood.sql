-- Migrasi 002 (keputusan penamaan, 6 Des 2026): kolom riwayat mengikuti
-- penamaan dataset — `suasana_hati` menjadi `mood` (disetujui Rifqi).
-- Idempoten: hanya mengganti bila kolom lama masih ada.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'riwayat_rekomendasi'
      AND column_name = 'suasana_hati'
  ) THEN
    ALTER TABLE riwayat_rekomendasi RENAME COLUMN suasana_hati TO mood;
    RAISE NOTICE '002: suasana_hati diganti menjadi mood';
  ELSE
    RAISE NOTICE '002: kolom mood sudah ada, dilewati';
  END IF;
END
$$;
