-- Katalog lengkap 18 menu untuk database pengembangan (tugas B7).
-- Sumber: Dokumen/Katalog Menu Warung Makan Bu Eni - Katalog.csv (nama, kategori,
-- harga, porsi, keterangan rasa — K7/K8, data resmi UMKM per 5 Des 2026).
-- Foto: Frontend/public/foto-menu/{ID}.jpg (asli UMKM, disalin dari folder Foto Menu).
-- Dijalankan dengan: npm run db:migrasi -- --katalog

INSERT INTO menu (id, nama, kategori, harga, porsi, foto, keterangan_rasa, tersedia) VALUES
  ('L01', 'Gorengan', 'lauk', 1500, '1 buah', 'L01.jpg', 'Gurih, sedikit asin.', true),
  ('L02', 'Tempe Garit', 'lauk', 2000, '1 potong', 'L02.jpg', 'Tempenya gurih dengan sedikit rasa asin.', true),
  ('L03', 'Tahu Bacem', 'lauk', 2500, '1 potong', 'L03.jpg', 'Manis dan gurih dari bumbu bacem.', true),
  ('L04', 'Tempe Bacem', 'lauk', 2500, '1 potong', 'L04.jpg', 'Manis dan gurih, dengan rasa kedelai yang lebih terasa.', true),
  ('L05', 'Ayam Goreng', 'lauk', 9500, '1 potong', 'L05.jpg', 'Gurih dan sedikit asin.', true),
  ('L06', 'Ayam Bacem', 'lauk', 12000, '1 potong', 'L06.jpg', 'Cenderung manis, dengan rasa gurih dari bumbu bacem.', true),
  ('L07', 'Telur Balado', 'lauk', 5000, '1 butir', 'L07.jpg', 'Pedas dan gurih dari sambal balado.', true),
  ('L08', 'Semur Telur', 'lauk', 6000, '1 butir', 'L08.jpg', 'Manis kecap dengan sedikit rasa rempah.', true),
  ('L09', 'Rempelo Ati', 'lauk', 6000, '1 porsi', 'L09.jpg', 'Gurih, dengan rasa hati ayam yang khas.', true),
  ('L10', 'Bandeng Goreng', 'lauk', 7500, '1 potong', 'L10.jpg', 'Gurih dan sedikit asin, dengan rasa ikan yang khas.', true),
  ('L11', 'Pindang Balado', 'lauk', 8000, '1 porsi', 'L11.jpg', 'Gurih asin dari ikan pindang, dengan rasa pedas dari sambal balado.', true),
  ('S01', 'Oseng Tahu Toge', 'sayur', 5000, '1 porsi', 'S01.jpg', 'Gurih ringan, dengan rasa segar dari taoge.', true),
  ('S02', 'Oseng Terong', 'sayur', 5000, '1 porsi', 'S02.jpg', 'Gurih dengan sedikit rasa manis alami dari terong.', true),
  ('S03', 'Oseng Kulit Mlinjo', 'sayur', 6000, '1 porsi', 'S03.jpg', 'Gurih dengan sedikit rasa pahit khas kulit melinjo.', true),
  ('S04', 'Oseng Mie', 'sayur', 5000, '1 porsi', 'S04.jpg', 'Gurih dan sedikit manis.', true),
  ('S05', 'Kuah Lombok Ijo', 'sayur', 7000, '1 porsi', 'S05.jpg', 'Kuahnya gurih dengan rasa pedas khas cabai hijau.', true),
  ('S06', 'Kuah Bobor', 'sayur', 5000, '1 porsi', 'S06.jpg', 'Kuah santannya gurih ringan dengan aroma kencur.', true),
  ('S07', 'Sop Bening', 'sayur', 5000, '1 porsi', 'S07.jpg', 'Kuahnya ringan dan gurih, dengan sedikit rasa manis dari sayuran.', true);
