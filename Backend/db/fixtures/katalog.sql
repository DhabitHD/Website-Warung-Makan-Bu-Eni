-- Katalog lengkap 18 menu untuk database pengembangan (tugas B7).
-- Sumber: dataset-bu-eni-mood-pedas-v4/data/menu.csv (nama, kategori, harga)
-- dan Frontend/src/features/menu/services/menu.mock.ts (nama berkas foto).
-- porsi dan keterangan_rasa belum tersedia dari UMKM, sehingga dikosongkan (NULL).
-- Dijalankan dengan: npm run db:migrasi -- --katalog

INSERT INTO menu (id, nama, kategori, harga, foto, tersedia) VALUES
  ('L01', 'Gorengan', 'lauk', 1500, 'gorengan.jpg', true),
  ('L02', 'Tempe Garit', 'lauk', 2000, 'tempegarit.jpg', true),
  ('L03', 'Tahu Bacem', 'lauk', 2500, 'tahubacem.jpg', true),
  ('L04', 'Tempe Bacem', 'lauk', 2500, 'tempebacem.jpg', true),
  ('L05', 'Ayam Goreng', 'lauk', 9500, 'ayamgoreng.jpg', true),
  ('L06', 'Ayam Bacem', 'lauk', 12000, 'ayambacem.jpg', true),
  ('L07', 'Telur Balado', 'lauk', 5000, 'telurbalado.jpg', true),
  ('L08', 'Semur Telur', 'lauk', 6000, 'semurtelur.jpg', true),
  ('L09', 'Rempelo Ati', 'lauk', 6000, 'rempeloati.jpg', true),
  ('L10', 'Bandeng Goreng', 'lauk', 7500, 'bandenggoreng.jpg', true),
  ('L11', 'Pindang Balado', 'lauk', 8000, 'pindangbalado.jpg', true),
  ('S01', 'Oseng Tahu Toge', 'sayur', 5000, 'osengtahutoge.jpg', true),
  ('S02', 'Oseng Terong', 'sayur', 5000, 'osengterong.jpg', true),
  ('S03', 'Oseng Kulit Mlinjo', 'sayur', 6000, 'osengkulitmlinjo.jpg', true),
  ('S04', 'Oseng Mie', 'sayur', 5000, 'osengmie.jpg', true),
  ('S05', 'Kuah Lombok Ijo', 'sayur', 7000, 'kuahlombokijo.jpg', true),
  ('S06', 'Kuah Bobor', 'sayur', 5000, 'kuahbabor.jpg', true),
  ('S07', 'Sop Bening', 'sayur', 5000, 'sopbening.jpg', true);
