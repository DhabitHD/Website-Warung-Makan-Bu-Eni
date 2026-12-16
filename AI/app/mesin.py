from __future__ import annotations

import hashlib
import os
import random
from collections.abc import Sequence
from dataclasses import dataclass

from app.data import KebijakanMood, KonfigurasiData, Pengaturan
from app.skema import MenuTersedia

ALASAN_KOSONG = "Tidak ada kombinasi yang sesuai dengan pilihan."
TOLERANSI_SKOR = 1e-9


@dataclass(frozen=True)
class KandidatKombinasi:
    combo_id: str
    lauk_id: str
    sayur_id: str
    nama_lauk: str
    nama_sayur: str
    harga_lauk: int
    harga_sayur: int
    total_harga: int
    pedas_kombinasi: int
    sayur_berkuah: int
    ada_manis: int
    ada_gorengan: int
    skor: float


@dataclass(frozen=True)
class HasilRekomendasi:
    terpilih: KandidatKombinasi | None
    skor_tertinggi: float | None
    himpunan_seri: list[KandidatKombinasi]
    alasan: str


def hitung_skor(
    sayur_berkuah: int,
    ada_manis: int,
    ada_gorengan: int,
    pedas_kombinasi: int,
    tingkat_pedas: int,
    kebijakan: KebijakanMood,
    pengaturan: Pengaturan,
) -> float:
    bobot = (kebijakan.bobot_kuah, kebijakan.bobot_manis, kebijakan.bobot_gorengan)
    atribut = (sayur_berkuah, ada_manis, ada_gorengan)
    jumlah_bobot = sum(bobot)
    skor_mood = (
        sum(w * a for w, a in zip(bobot, atribut)) / jumlah_bobot
        if jumlah_bobot > 0
        else 1.0
    )
    skor_pedas = 1.0 - abs(tingkat_pedas - pedas_kombinasi) / 2.0
    return round(
        pengaturan.bobot_mood * skor_mood + pengaturan.bobot_pedas * skor_pedas,
        6,
    )


def kumpulkan_kandidat(
    menu_tersedia: Sequence[MenuTersedia],
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    konfigurasi: KonfigurasiData,
) -> list[KandidatKombinasi]:
    if mood not in konfigurasi.kebijakan_mood:
        raise ValueError(f"Mood tidak dikenal: {mood}")

    kebijakan = konfigurasi.kebijakan_mood[mood]
    atribut_peta = konfigurasi.atribut_menu
    menu_dikenal = [menu for menu in menu_tersedia if menu.id in atribut_peta]
    daftar_lauk = [menu for menu in menu_dikenal if menu.kategori == "lauk"]
    daftar_sayur = [menu for menu in menu_dikenal if menu.kategori == "sayur"]

    kandidat: list[KandidatKombinasi] = []
    for lauk in daftar_lauk:
        atribut_lauk = atribut_peta[lauk.id]
        for sayur in daftar_sayur:
            atribut_sayur = atribut_peta[sayur.id]
            total_harga = lauk.harga + sayur.harga
            pedas_kombinasi = max(atribut_lauk.level_pedas, atribut_sayur.level_pedas)
            if total_harga > anggaran or pedas_kombinasi > tingkat_pedas:
                continue

            sayur_berkuah = atribut_sayur.berkuah
            ada_manis = max(atribut_lauk.manis, atribut_sayur.manis)
            ada_gorengan = max(atribut_lauk.gorengan, atribut_sayur.gorengan)
            skor = hitung_skor(
                sayur_berkuah=sayur_berkuah,
                ada_manis=ada_manis,
                ada_gorengan=ada_gorengan,
                pedas_kombinasi=pedas_kombinasi,
                tingkat_pedas=tingkat_pedas,
                kebijakan=kebijakan,
                pengaturan=konfigurasi.pengaturan,
            )
            kandidat.append(
                KandidatKombinasi(
                    combo_id=f"{lauk.id}_{sayur.id}",
                    lauk_id=lauk.id,
                    sayur_id=sayur.id,
                    nama_lauk=lauk.nama,
                    nama_sayur=sayur.nama,
                    harga_lauk=lauk.harga,
                    harga_sayur=sayur.harga,
                    total_harga=total_harga,
                    pedas_kombinasi=pedas_kombinasi,
                    sayur_berkuah=sayur_berkuah,
                    ada_manis=ada_manis,
                    ada_gorengan=ada_gorengan,
                    skor=skor,
                )
            )
    return kandidat


def ambil_himpunan_seri(kandidat: Sequence[KandidatKombinasi]) -> list[KandidatKombinasi]:
    if not kandidat:
        return []
    skor_tertinggi = max(item.skor for item in kandidat)
    seri = [item for item in kandidat if abs(item.skor - skor_tertinggi) <= TOLERANSI_SKOR]
    seri.sort(key=lambda item: (item.total_harga, item.combo_id))
    return seri


def buat_seed(mood: str, tingkat_pedas: int, anggaran: int) -> int:
    kunci = f"{mood}|{tingkat_pedas}|{anggaran}".encode("utf-8")
    return int.from_bytes(hashlib.sha256(kunci).digest()[:8], "big")


def acak_tetap_aktif(nilai_env: str | None = None) -> bool:
    nilai = os.getenv("AI_ACAK_TETAP") if nilai_env is None else nilai_env
    if nilai is None or nilai.strip() == "":
        return True
    return nilai.strip() != "0"


def buat_rng(
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    acak_tetap: bool = True,
) -> random.Random:
    if acak_tetap:
        return random.Random(buat_seed(mood, tingkat_pedas, anggaran))
    return random.Random()


def pilih_kombinasi(
    himpunan_seri: Sequence[KandidatKombinasi],
    rng: random.Random,
) -> KandidatKombinasi:
    if not himpunan_seri:
        raise ValueError("Himpunan seri kosong.")
    return rng.choice(himpunan_seri)


def format_rupiah(nominal: int) -> str:
    return f"{nominal:,}".replace(",", ".")


def _gabung_frasa(frasa: Sequence[str]) -> str:
    if len(frasa) == 1:
        return frasa[0]
    if len(frasa) == 2:
        return f"{frasa[0]} dan {frasa[1]}"
    return f"{', '.join(frasa[:-1])}, dan {frasa[-1]}"


def susun_alasan(
    kandidat: KandidatKombinasi,
    mood: str,
    kebijakan: KebijakanMood,
) -> str:
    atribut_cocok: list[str] = []
    if kandidat.sayur_berkuah == 1 and kebijakan.bobot_kuah > 0:
        atribut_cocok.append("sayurnya berkuah")
    if kandidat.ada_manis == 1 and kebijakan.bobot_manis > 0:
        atribut_cocok.append("ada rasa manis")
    if kandidat.ada_gorengan == 1 and kebijakan.bobot_gorengan > 0:
        atribut_cocok.append("ada gorengan")

    total_teks = format_rupiah(kandidat.total_harga)
    if atribut_cocok:
        rincian = _gabung_frasa(atribut_cocok)
        return (
            f"Cocok untuk suasana {mood}: {rincian}. "
            f"Pedasnya tidak melebihi pilihanmu dan total Rp{total_teks} masih dalam anggaran."
        )
    return (
        f"Pilihan seimbang untuk suasana {mood}, dengan pedas tingkat "
        f"{kandidat.pedas_kombinasi} dan total Rp{total_teks} dalam anggaran."
    )


def rekomendasikan(
    menu_tersedia: Sequence[MenuTersedia],
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    konfigurasi: KonfigurasiData,
    rng: random.Random | None = None,
    acak_tetap: bool | None = None,
) -> HasilRekomendasi:
    kandidat = kumpulkan_kandidat(
        menu_tersedia=menu_tersedia,
        mood=mood,
        tingkat_pedas=tingkat_pedas,
        anggaran=anggaran,
        konfigurasi=konfigurasi,
    )
    himpunan_seri = ambil_himpunan_seri(kandidat)
    if not himpunan_seri:
        return HasilRekomendasi(
            terpilih=None,
            skor_tertinggi=None,
            himpunan_seri=[],
            alasan=ALASAN_KOSONG,
        )

    if rng is None:
        pakai_seed = acak_tetap_aktif() if acak_tetap is None else acak_tetap
        rng = buat_rng(mood, tingkat_pedas, anggaran, acak_tetap=pakai_seed)

    terpilih = pilih_kombinasi(himpunan_seri, rng)
    kebijakan = konfigurasi.kebijakan_mood[mood]
    alasan = susun_alasan(terpilih, mood, kebijakan)
    skor_tertinggi = max(item.skor for item in himpunan_seri)
    return HasilRekomendasi(
        terpilih=terpilih,
        skor_tertinggi=skor_tertinggi,
        himpunan_seri=himpunan_seri,
        alasan=alasan,
    )
