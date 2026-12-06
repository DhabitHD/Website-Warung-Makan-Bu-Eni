import type { MenuItem } from '@/types/menu'

/**
 * Data menu sementara (mock) — sesuai daftar resmi UMKM.
 * Nanti diganti dengan respons API pada Tahap 4 (API Integration).
 * Harga dalam Rupiah.
 */
export const MOCK_MENU: MenuItem[] = [
  // ── LAUK (11) ─────────────────────────────────────────
  { id: 'L01', nama: 'Gorengan', harga: 1500, kategori: 'lauk', foto: 'L01.jpg' , porsi: '1 buah', keteranganRasa: 'Gurih, sedikit asin.' },
  { id: 'L02', nama: 'Tempe Garit', harga: 2000, kategori: 'lauk', foto: 'L02.jpg' , porsi: '1 potong', keteranganRasa: 'Tempenya gurih dengan sedikit rasa asin.' },
  { id: 'L03', nama: 'Tahu Bacem', harga: 2500, kategori: 'lauk', foto: 'L03.jpg' , porsi: '1 potong', keteranganRasa: 'Manis dan gurih dari bumbu bacem.' },
  { id: 'L04', nama: 'Tempe Bacem', harga: 2500, kategori: 'lauk', foto: 'L04.jpg' , porsi: '1 potong', keteranganRasa: 'Manis dan gurih, dengan rasa kedelai yang lebih terasa.' },
  { id: 'L05', nama: 'Ayam Goreng', harga: 9500, kategori: 'lauk', foto: 'L05.jpg' , porsi: '1 potong', keteranganRasa: 'Gurih dan sedikit asin.' },
  { id: 'L06', nama: 'Ayam Bacem', harga: 12000, kategori: 'lauk', foto: 'L06.jpg' , porsi: '1 potong', keteranganRasa: 'Cenderung manis, dengan rasa gurih dari bumbu bacem.' },
  { id: 'L07', nama: 'Telur Balado', harga: 5000, kategori: 'lauk', foto: 'L07.jpg' , porsi: '1 butir', keteranganRasa: 'Pedas dan gurih dari sambal balado.' },
  { id: 'L08', nama: 'Semur Telur', harga: 6000, kategori: 'lauk', foto: 'L08.jpg' , porsi: '1 butir', keteranganRasa: 'Manis kecap dengan sedikit rasa rempah.' },
  { id: 'L09', nama: 'Rempelo Ati', harga: 6000, kategori: 'lauk', foto: 'L09.jpg' , porsi: '1 porsi', keteranganRasa: 'Gurih, dengan rasa hati ayam yang khas.' },
  { id: 'L10', nama: 'Bandeng Goreng', harga: 7500, kategori: 'lauk', foto: 'L10.jpg' , porsi: '1 potong', keteranganRasa: 'Gurih dan sedikit asin, dengan rasa ikan yang khas.' },
  { id: 'L11', nama: 'Pindang Balado', harga: 8000, kategori: 'lauk', foto: 'L11.jpg' , porsi: '1 porsi', keteranganRasa: 'Gurih asin dari ikan pindang, dengan rasa pedas dari sambal balado.' },

  // ── SAYUR (7) ─────────────────────────────────────────
  { id: 'S01', nama: 'Oseng Tahu Toge', harga: 5000, kategori: 'sayur', foto: 'S01.jpg' , porsi: '1 porsi', keteranganRasa: 'Gurih ringan, dengan rasa segar dari taoge.' },
  { id: 'S02', nama: 'Oseng Terong', harga: 5000, kategori: 'sayur', foto: 'S02.jpg' , porsi: '1 porsi', keteranganRasa: 'Gurih dengan sedikit rasa manis alami dari terong.' },
  { id: 'S03', nama: 'Oseng Kulit Mlinjo', harga: 6000, kategori: 'sayur', foto: 'S03.jpg' , porsi: '1 porsi', keteranganRasa: 'Gurih dengan sedikit rasa pahit khas kulit melinjo.' },
  { id: 'S04', nama: 'Oseng Mie', harga: 5000, kategori: 'sayur', foto: 'S04.jpg' , porsi: '1 porsi', keteranganRasa: 'Gurih dan sedikit manis.' },
  { id: 'S05', nama: 'Kuah Lombok Ijo', harga: 7000, kategori: 'sayur', foto: 'S05.jpg' , porsi: '1 porsi', keteranganRasa: 'Kuahnya gurih dengan rasa pedas khas cabai hijau.' },
  { id: 'S06', nama: 'Kuah Bobor', harga: 5000, kategori: 'sayur', foto: 'S06.jpg' , porsi: '1 porsi', keteranganRasa: 'Kuah santannya gurih ringan dengan aroma kencur.' },
  { id: 'S07', nama: 'Sop Bening', harga: 5000, kategori: 'sayur', foto: 'S07.jpg' , porsi: '1 porsi', keteranganRasa: 'Kuahnya ringan dan gurih, dengan sedikit rasa manis dari sayuran.' },
]
