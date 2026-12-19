from __future__ import annotations

import csv
import json
import random
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.data import DIREKTORI_DATA, KonfigurasiData, muat_data
from app.mesin import (
    ALASAN_KOSONG,
    TOLERANSI_SKOR,
    kumpulkan_kandidat,
    pilih_kombinasi,
    rekomendasikan,
    susun_alasan,
)
from app.skema import MenuTersedia

FIXTURE_MENU = Path(__file__).resolve().parent / "fixtures" / "menu.csv"


def muat_menu_fixture() -> list[MenuTersedia]:
    with FIXTURE_MENU.open("r", encoding="utf-8-sig", newline="") as berkas:
        return [
            MenuTersedia(
                id=baris["menu_id"],
                nama=baris["nama_menu"],
                kategori=baris["kategori"],
                harga=int(baris["harga_rp"]),
            )
            for baris in csv.DictReader(berkas)
        ]


@pytest.fixture(scope="module")
def konfigurasi() -> KonfigurasiData:
    return muat_data(DIREKTORI_DATA)


@pytest.fixture(scope="module")
def menu_penuh() -> list[MenuTersedia]:
    return muat_menu_fixture()


@pytest.mark.parametrize(
    ("mood", "tingkat_pedas", "anggaran", "skor_acuan", "ukuran_seri_acuan"),
    [
        ("capek", 1, 15000, 85.0, 16),
        ("senang", 0, 10000, 80.0, None),
        ("sedih", 0, 6500, 53.333333, None),
        ("stres", 2, 20000, 100.0, None),
        ("biasa", 1, 15000, 100.0, None),
        ("capek", 2, 20000, 100.0, None),
        ("senang", 2, 20000, 80.0, 4),
        ("sedih", 0, 10000, 100.0, 4),
        ("stres", 1, 6500, 85.0, 2),
        ("biasa", 0, 20000, 100.0, 18),
    ],
)
def test_skor_acuan_dan_ukuran_seri(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    skor_acuan: float,
    ukuran_seri_acuan: int | None,
) -> None:
    semua_kandidat = kumpulkan_kandidat(menu_penuh, mood, tingkat_pedas, anggaran, konfigurasi)
    hasil = rekomendasikan(menu_penuh, mood, tingkat_pedas, anggaran, konfigurasi, acak_tetap=True)

    assert hasil.terpilih is not None
    assert hasil.skor_tertinggi is not None
    assert hasil.terpilih.skor == pytest.approx(skor_acuan, abs=TOLERANSI_SKOR)
    assert hasil.skor_tertinggi == pytest.approx(skor_acuan, abs=TOLERANSI_SKOR)
    assert all(k.skor <= hasil.terpilih.skor + TOLERANSI_SKOR for k in semua_kandidat)
    if ukuran_seri_acuan is not None:
        assert len(hasil.himpunan_seri) == ukuran_seri_acuan


def test_sifat_umum_seluruh_skenario(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    jumlah_skenario = 0
    for mood in konfigurasi.kebijakan_mood:
        for tingkat_pedas in konfigurasi.pengaturan.pilihan_pedas:
            for anggaran in konfigurasi.pengaturan.anggaran_grid:
                jumlah_skenario += 1
                hasil = rekomendasikan(
                    menu_penuh,
                    mood,
                    tingkat_pedas,
                    anggaran,
                    konfigurasi,
                    acak_tetap=True,
                )
                assert hasil.terpilih is not None
                assert hasil.terpilih.total_harga <= anggaran
                assert hasil.terpilih.pedas_kombinasi <= tingkat_pedas
    assert jumlah_skenario == 180


def test_variasi_acak_capek_pedas1_anggaran15000(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    hasil_awal = rekomendasikan(menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True)
    anggota_seri = {k.combo_id for k in hasil_awal.himpunan_seri}
    assert len(anggota_seri) == 16

    terpilih_berbeda: set[str] = set()
    for seed in range(200):
        pilihan = pilih_kombinasi(hasil_awal.himpunan_seri, random.Random(seed))
        assert pilihan.combo_id in anggota_seri
        terpilih_berbeda.add(pilihan.combo_id)

    assert len(terpilih_berbeda) >= 8


def test_tie_breaker_berbobot_harga_anggaran_besar(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    hasil_awal = rekomendasikan(menu_penuh, "capek", 1, 30000, konfigurasi, acak_tetap=True)
    seri = hasil_awal.himpunan_seri
    anggota_seri = {k.combo_id for k in seri}
    rata_seragam = sum(k.total_harga for k in seri) / len(seri)

    pilihan_list = [pilih_kombinasi(seri, random.Random(seed)) for seed in range(200)]
    assert all(p.combo_id in anggota_seri for p in pilihan_list)
    rata_terpilih = sum(p.total_harga for p in pilihan_list) / len(pilihan_list)
    proporsi_minimal_11k = sum(1 for p in pilihan_list if p.total_harga >= 11000) / len(pilihan_list)

    assert rata_terpilih > rata_seragam + 2000
    assert proporsi_minimal_11k >= 0.75


def test_sebaran_180_skenario_seed_dari_input(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    kombinasi_berbeda: set[str] = set()
    jumlah_gorengan = 0

    for mood in konfigurasi.kebijakan_mood:
        for tingkat_pedas in konfigurasi.pengaturan.pilihan_pedas:
            for anggaran in konfigurasi.pengaturan.anggaran_grid:
                hasil = rekomendasikan(
                    menu_penuh,
                    mood,
                    tingkat_pedas,
                    anggaran,
                    konfigurasi,
                    acak_tetap=True,
                )
                assert hasil.terpilih is not None
                kombinasi_berbeda.add(hasil.terpilih.combo_id)
                if hasil.terpilih.lauk_id == "L01":
                    jumlah_gorengan += 1

    assert len(kombinasi_berbeda) >= 30
    assert jumlah_gorengan <= 80


def test_acak_bebas_tetap_anggota_himpunan_seri(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    acuan = rekomendasikan(menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True)
    anggota_seri = {k.combo_id for k in acuan.himpunan_seri}

    for _ in range(10):
        hasil = rekomendasikan(menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=False)
        assert hasil.terpilih is not None
        assert hasil.terpilih.combo_id in anggota_seri


def test_kasus_tepi_mesin(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    # Anggaran di bawah paket termurah (Rp6.500).
    hasil_kurang = rekomendasikan(menu_penuh, "capek", 1, 6000, konfigurasi, acak_tetap=True)
    assert hasil_kurang.terpilih is None
    assert hasil_kurang.himpunan_seri == []
    assert hasil_kurang.alasan == ALASAN_KOSONG

    # Tanpa sayur sama sekali.
    hanya_lauk = [m for m in menu_penuh if m.kategori == "lauk"]
    hasil_tanpa_sayur = rekomendasikan(hanya_lauk, "biasa", 2, 20000, konfigurasi, acak_tetap=True)
    assert hasil_tanpa_sayur.terpilih is None
    assert hasil_tanpa_sayur.alasan == ALASAN_KOSONG

    # ID menu tidak dikenal harus diabaikan.
    menu_dengan_asing = [
        MenuTersedia(id="X99", nama="Menu Baru", kategori="lauk", harga=1000),
        MenuTersedia(id="L01", nama="Gorengan", kategori="lauk", harga=1500),
        MenuTersedia(id="S06", nama="Kuah Bobor", kategori="sayur", harga=5000),
    ]
    hasil_asing = rekomendasikan(menu_dengan_asing, "capek", 0, 7000, konfigurasi, acak_tetap=True)
    assert hasil_asing.terpilih is not None
    assert hasil_asing.terpilih.combo_id == "L01_S06"


def test_harga_diambil_dari_permintaan_bukan_csv(
    konfigurasi: KonfigurasiData,
) -> None:
    menu_mahal = [
        MenuTersedia(id="L01", nama="Gorengan Spesial", kategori="lauk", harga=12000),
        MenuTersedia(id="S06", nama="Kuah Bobor", kategori="sayur", harga=5000),
    ]
    hasil = rekomendasikan(menu_mahal, "capek", 0, 15000, konfigurasi, acak_tetap=True)
    assert hasil.terpilih is None
    assert hasil.alasan == ALASAN_KOSONG


def test_template_alasan(
    konfigurasi: KonfigurasiData,
    menu_penuh: list[MenuTersedia],
) -> None:
    # 1 atribut cocok: capek (sayurnya berkuah).
    hasil_capek = rekomendasikan(menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True)
    assert hasil_capek.terpilih is not None
    assert hasil_capek.alasan.startswith("Cocok untuk suasana capek: sayurnya berkuah.")
    assert "Rp" in hasil_capek.alasan

    # 2 atribut cocok: stres (sayurnya berkuah dan ada gorengan).
    hasil_stres = rekomendasikan(menu_penuh, "stres", 2, 20000, konfigurasi, acak_tetap=True)
    assert hasil_stres.terpilih is not None
    assert hasil_stres.alasan.startswith(
        "Cocok untuk suasana stres: sayurnya berkuah dan ada gorengan."
    )

    # 0 atribut cocok: biasa.
    hasil_biasa = rekomendasikan(menu_penuh, "biasa", 0, 20000, konfigurasi, acak_tetap=True)
    assert hasil_biasa.terpilih is not None
    assert hasil_biasa.alasan.startswith("Pilihan seimbang untuk suasana biasa, dengan pedas tingkat 0")
    assert "." in hasil_biasa.alasan.split("Rp", 1)[1]

    # 3 atribut cocok sekaligus (penggabungan "a, b, dan c"): senang dengan L08? Tidak, buat
    # kasus sintetis kandidat dengan berkuah=1, manis=1, gorengan=1.
    contoh = hasil_stres.terpilih
    kandidat_tiga = type(contoh)(
        combo_id="L01_S06",
        lauk_id="L01",
        sayur_id="S06",
        nama_lauk="Lauk",
        nama_sayur="Sayur",
        harga_lauk=10000,
        harga_sayur=5000,
        total_harga=15000,
        pedas_kombinasi=0,
        sayur_berkuah=1,
        ada_manis=1,
        ada_gorengan=1,
        skor=100.0,
    )
    alasan_tiga = susun_alasan(kandidat_tiga, "senang", konfigurasi.kebijakan_mood["senang"])
    assert alasan_tiga == (
        "Cocok untuk suasana senang: sayurnya berkuah, ada rasa manis, dan ada gorengan. "
        "Pedasnya tidak melebihi pilihanmu dan total Rp15.000 masih dalam anggaran."
    )


def test_validasi_data_startup(tmp_path: Path) -> None:
    # Berkas hilang.
    with pytest.raises(FileNotFoundError):
        muat_data(tmp_path)

    # Salin data valid lalu rusak satu per satu.
    for nama in ("atribut_menu.csv", "kebijakan_mood.csv", "settings.json"):
        shutil.copy2(DIREKTORI_DATA / nama, tmp_path / nama)
    assert len(muat_data(tmp_path).atribut_menu) == 18

    # Bobot mood + bobot pedas != 100.
    pengaturan_path = tmp_path / "settings.json"
    pengaturan = json.loads(pengaturan_path.read_text(encoding="utf-8"))
    pengaturan["bobot_mood"] = 60
    pengaturan_path.write_text(json.dumps(pengaturan), encoding="utf-8")
    with pytest.raises(ValueError, match="100"):
        muat_data(tmp_path)

    shutil.copy2(DIREKTORI_DATA / "settings.json", pengaturan_path)

    # Bobot mood negatif.
    mood_path = tmp_path / "kebijakan_mood.csv"
    isi_mood = mood_path.read_text(encoding="utf-8-sig").replace("biasa,Biasa aja,0,0,0", "biasa,Biasa aja,-1,0,0")
    mood_path.write_text(isi_mood, encoding="utf-8-sig")
    with pytest.raises(ValueError, match="nonnegatif"):
        muat_data(tmp_path)

    shutil.copy2(DIREKTORI_DATA / "kebijakan_mood.csv", mood_path)

    # level_pedas di luar 0..2.
    atribut_path = tmp_path / "atribut_menu.csv"
    isi_atribut = atribut_path.read_text(encoding="utf-8-sig").replace("L01,Gorengan,0,0,0,1", "L01,Gorengan,3,0,0,1")
    atribut_path.write_text(isi_atribut, encoding="utf-8-sig")
    with pytest.raises(ValueError, match="level_pedas"):
        muat_data(tmp_path)
