from __future__ import annotations

import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass

from app.data import KebijakanMood, KonfigurasiData
from app.mesin import (
    JUMLAH_PAKET_DEFAULT,
    KandidatKombinasi,
    PaketTerpilih,
    SumberModel,
    format_rupiah,
    rekomendasikan,
)
from app.model_ml import ModelRekomendasi
from app.skema import MenuTersedia

ANGGARAN_CHAT_DEFAULT = 20000
PEDAS_CHAT_DEFAULT = 1

BALASAN_LUAR_KONTEKS = (
    "Maaf, saya hanya bisa membantu rekomendasi menu lauk dan sayur di Warung Makan Bu Eni. "
    "Coba ceritakan suasana hatimu, selera pedas, atau anggaran makanmu ya."
)

KATA_KUNCI_MAKANAN = (
    "makan",
    "makanan",
    "menu",
    "lauk",
    "sayur",
    "paket",
    "warung",
    "bu eni",
    "lapar",
    "laper",
    "kenyang",
    "enaknya",
    "pesen",
    "pesan",
    "kuah",
    "manis",
    "goreng",
    "gorengan",
    "ayam",
    "tempe",
    "tahu",
    "telur",
    "bandeng",
    "pindang",
    "oseng",
    "sop",
    "bobor",
    "balado",
    "bacem",
    "semur",
    "ati",
    "porsi",
    "nasi",
    "pedas",
    "pedes",
    "budget",
    "anggaran",
)

KATA_KUNCI_SAPAAN = (
    "halo",
    "hai",
    "hello",
    "pagi",
    "siang",
    "sore",
    "malam",
    "permisi",
    "assalamualaikum",
)

KATA_KUNCI_LUAR_KONTEKS = (
    "presiden",
    "menteri",
    "pemilu",
    "politik",
    "partai",
    "gubernur",
    "dpr",
    "python",
    "javascript",
    "coding",
    "koding",
    "program",
    "algoritma",
    "skrip",
    "html",
    "css",
    "sql",
    "debug",
    "matematika",
    "integral",
    "turunan",
    "persamaan",
    "rumus",
    "fisika",
    "kimia",
    "biologi",
    "newton",
    "sejarah",
    "geografi",
    "ibu kota",
    "ibukota",
    "planet",
    "gravitasi",
    "cuaca",
    "saham",
    "bitcoin",
    "kripto",
    "crypto",
    "kurs",
    "dolar",
    "piala dunia",
    "sepak bola",
    "liga",
    "film",
    "musik",
    "lagu",
    "puisi",
    "cerpen",
    "translate",
    "terjemahkan",
    "bahasa inggris",
    "obat",
    "dokter",
    "penyakit",
    "demam",
    "diagnosa",
    "pengacara",
    "pinjaman",
    "investasi",
)

KATA_KUNCI_MOOD: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "sedih",
        ("sedih", "galau", "murung", "bete", "kecewa", "nangis", "patah hati", "sendu", "down"),
    ),
    (
        "capek",
        ("capek", "cape", "lelah", "letih", "pegel", "pegal", "ngantuk", "lesu", "habis kerja"),
    ),
    (
        "stres",
        ("stres", "stress", "pusing", "mumet", "penat", "deadline", "kesal", "kesel", "burnout"),
    ),
    (
        "senang",
        ("senang", "seneng", "happy", "bahagia", "gembira", "semangat", "ceria", "mood bagus"),
    ),
    ("biasa", ("biasa", "netral", "santai")),
)

POLA_TIDAK_PEDAS = re.compile(
    r"\b(?:tidak|tak|ga|gak|ngga|nggak|enggak|tdk|tanpa|jangan|anti|bukan|no)\s+ped[ae]s\b"
    r"|\b(?:ped[ae]s|level)\s*0\b"
)
POLA_PEDAS_SEDANG = re.compile(
    r"\b(?:agak|sedikit|dikit|lumayan|cukup)\s+ped[ae]s\b"
    r"|\bped[ae]s\s*(?:sedang|ringan|dikit|sedikit|1)\b"
    r"|\blevel\s*1\b"
)
POLA_PEDAS_TINGGI = re.compile(
    r"\b(?:sangat|super|ekstra|extra|paling|pengen|mau|suka|cari|yang|yg)?\s*"
    r"ped[ae]s(?:\s*(?:banget|bgt|pol|poll|maksimal|parah|2))?\b"
    r"|\blevel\s*2\b"
)

POLA_ANGGARAN_RIBU = re.compile(r"\b(\d+(?:[.,]\d+)?)\s*(?:k|rb|ribu)\b")
POLA_ANGGARAN_RP = re.compile(r"(?:rp\.?\s*|budget\s+|anggaran\s+|uang\s+)(\d{1,3}(?:[.,]\d{3})+|\d{4,6})\b")
POLA_ANGGARAN_ANGKA = re.compile(r"\b(\d{1,3}(?:\.\d{3})+|\d{4,6})\b")

LABEL_PEDAS_RINGKAS = {
    0: "tidak pedas",
    1: "pedas sedang",
    2: "sangat pedas",
}


@dataclass(frozen=True)
class PreferensiChat:
    mood: str
    tingkat_pedas: int
    anggaran: int
    mood_terdeteksi: bool
    pedas_terdeteksi: bool
    anggaran_terdeteksi: bool


@dataclass(frozen=True)
class HasilChat:
    balasan: str
    sumber_model: SumberModel
    preferensi: PreferensiChat
    daftar_paket: list[PaketTerpilih]


PembuatBalasanChatLLM = Callable[
    [str, Sequence[KandidatKombinasi], PreferensiChat, KebijakanMood],
    str | None,
]


def _ekstrak_anggaran(teks_kecil: str) -> int | None:
    cocok_ribu = POLA_ANGGARAN_RIBU.search(teks_kecil)
    if cocok_ribu:
        nilai_str = cocok_ribu.group(1).replace(",", ".")
        try:
            nominal = int(round(float(nilai_str) * 1000))
        except ValueError:
            nominal = 0
        if 1000 <= nominal <= 500000:
            return nominal

    for pola in (POLA_ANGGARAN_RP, POLA_ANGGARAN_ANGKA):
        cocok = pola.search(teks_kecil)
        if cocok:
            digit = re.sub(r"[.,]", "", cocok.group(1))
            if digit.isdigit():
                nominal = int(digit)
                if 1000 <= nominal <= 500000:
                    return nominal
    return None


def ekstrak_preferensi(
    pesan: str,
    daftar_mood: Sequence[str] | None = None,
) -> PreferensiChat:
    teks = " ".join(pesan.lower().split())
    mood_diizinkan = set(daftar_mood) if daftar_mood else None

    mood = "biasa"
    mood_terdeteksi = False
    for nama_mood, daftar_kata in KATA_KUNCI_MOOD:
        if mood_diizinkan is not None and nama_mood not in mood_diizinkan:
            continue
        for kata in daftar_kata:
            if re.search(rf"\b{re.escape(kata)}\b", teks):
                mood = nama_mood
                mood_terdeteksi = True
                break
        if mood_terdeteksi:
            break

    # Periksa negasi "tidak pedas" lebih dulu sebelum pola pedas positif.
    if POLA_TIDAK_PEDAS.search(teks):
        tingkat_pedas = 0
        pedas_terdeteksi = True
    elif POLA_PEDAS_SEDANG.search(teks):
        tingkat_pedas = 1
        pedas_terdeteksi = True
    elif POLA_PEDAS_TINGGI.search(teks):
        tingkat_pedas = 2
        pedas_terdeteksi = True
    else:
        tingkat_pedas = PEDAS_CHAT_DEFAULT
        pedas_terdeteksi = False

    nominal = _ekstrak_anggaran(teks)
    if nominal is not None:
        anggaran = nominal
        anggaran_terdeteksi = True
    else:
        anggaran = ANGGARAN_CHAT_DEFAULT
        anggaran_terdeteksi = False

    return PreferensiChat(
        mood=mood,
        tingkat_pedas=tingkat_pedas,
        anggaran=anggaran,
        mood_terdeteksi=mood_terdeteksi,
        pedas_terdeteksi=pedas_terdeteksi,
        anggaran_terdeteksi=anggaran_terdeteksi,
    )


def susun_balasan_chat_fallback(
    preferensi: PreferensiChat,
    daftar_paket: Sequence[PaketTerpilih],
) -> str:
    if not daftar_paket:
        return (
            f"Maaf, untuk anggaran Rp{format_rupiah(preferensi.anggaran)} dengan batas "
            f"{LABEL_PEDAS_RINGKAS.get(preferensi.tingkat_pedas, 'pedas tersebut')} belum ada "
            "kombinasi lauk dan sayur yang cocok. Coba naikkan sedikit anggarannya ya."
        )

    pembuka_bagian: list[str] = []
    if preferensi.mood_terdeteksi:
        pembuka_bagian.append(f"lagi {preferensi.mood}")
    if preferensi.pedas_terdeteksi:
        pembuka_bagian.append(f"ingin yang {LABEL_PEDAS_RINGKAS[preferensi.tingkat_pedas]}")
    if preferensi.anggaran_terdeteksi:
        pembuka_bagian.append(f"anggaran Rp{format_rupiah(preferensi.anggaran)}")

    pembuka = (
        f"Untuk kamu yang {' dan '.join(pembuka_bagian)}"
        if pembuka_bagian
        else "Halo, untuk pilihan makan hari ini"
    )

    utama = daftar_paket[0].kandidat
    kalimat = (
        f"{pembuka}, kamu bisa coba {utama.nama_lauk} dengan {utama.nama_sayur} "
        f"(total Rp{format_rupiah(utama.total_harga)})."
    )
    if len(daftar_paket) > 1:
        alternatif = " atau ".join(
            f"{p.kandidat.nama_lauk} + {p.kandidat.nama_sayur} "
            f"(Rp{format_rupiah(p.kandidat.total_harga)})"
            for p in daftar_paket[1:]
        )
        kalimat += f" Alternatif lain yang pas ada {alternatif}."
    return kalimat


def _mengandung_kata(teks: str, daftar_kata: Sequence[str]) -> bool:
    return any(re.search(rf"\b{re.escape(kata)}\b", teks) for kata in daftar_kata)


def apakah_di_luar_konteks(pesan: str, preferensi: PreferensiChat) -> bool:
    teks = " ".join(pesan.lower().split())
    ada_konteks_warung = _mengandung_kata(teks, KATA_KUNCI_MAKANAN)

    # Topik eksplisit di luar usaha (politik, koding, matematika, film, medis, dll.)
    # ditolak kecuali pembeli jelas menyebut konteks makanan/menu warung.
    if _mengandung_kata(teks, KATA_KUNCI_LUAR_KONTEKS) and not ada_konteks_warung:
        return True

    # Pertanyaan hitung-hitungan angka sederhana (mis. "25 dikali 48" atau "12 + 34").
    if re.search(r"\b\d+\s*(?:\+|\-|\*|/|x|dikali|dibagi|ditambah|dikurang)\s*\d+\b", teks):
        if not ada_konteks_warung:
            return True

    ada_sinyal_rekomendasi = (
        ada_konteks_warung
        or preferensi.mood_terdeteksi
        or preferensi.pedas_terdeteksi
        or preferensi.anggaran_terdeteksi
    )
    if ada_sinyal_rekomendasi:
        return False

    # Sapaan singkat tanpa pertanyaan aneh tetap diterima agar ramah.
    if _mengandung_kata(teks, KATA_KUNCI_SAPAAN) and len(teks.split()) <= 5:
        return False

    return True


def jawab_chat(
    pesan: str,
    menu_tersedia: Sequence[MenuTersedia],
    konfigurasi: KonfigurasiData,
    model: ModelRekomendasi | None = None,
    pembuat_balasan_chat: PembuatBalasanChatLLM | None = None,
    jumlah_paket: int = JUMLAH_PAKET_DEFAULT,
    acak_tetap: bool | None = None,
) -> HasilChat:
    preferensi = ekstrak_preferensi(pesan, daftar_mood=tuple(konfigurasi.kebijakan_mood.keys()))
    if apakah_di_luar_konteks(pesan, preferensi):
        sumber_dasar: SumberModel = "fine-tune" if model is not None else "aturan"
        return HasilChat(
            balasan=BALASAN_LUAR_KONTEKS,
            sumber_model=sumber_dasar,
            preferensi=preferensi,
            daftar_paket=[],
        )

    hasil_rekom = rekomendasikan(
        menu_tersedia=menu_tersedia,
        mood=preferensi.mood,
        tingkat_pedas=preferensi.tingkat_pedas,
        anggaran=preferensi.anggaran,
        konfigurasi=konfigurasi,
        acak_tetap=acak_tetap,
        model=model,
        pembuat_alasan_llm=None,
        pembuat_daftar_alasan_llm=None,
        jumlah_paket=jumlah_paket,
    )

    if not hasil_rekom.daftar_paket:
        return HasilChat(
            balasan=susun_balasan_chat_fallback(preferensi, []),
            sumber_model=hasil_rekom.sumber_model,
            preferensi=preferensi,
            daftar_paket=[],
        )

    kebijakan = konfigurasi.kebijakan_mood[preferensi.mood]
    kandidat_terpilih = [p.kandidat for p in hasil_rekom.daftar_paket]
    balasan_llm = (
        pembuat_balasan_chat(pesan, kandidat_terpilih, preferensi, kebijakan)
        if pembuat_balasan_chat is not None
        else None
    )
    if balasan_llm:
        return HasilChat(
            balasan=balasan_llm,
            sumber_model="llm",
            preferensi=preferensi,
            daftar_paket=hasil_rekom.daftar_paket,
        )

    return HasilChat(
        balasan=susun_balasan_chat_fallback(preferensi, hasil_rekom.daftar_paket),
        sumber_model=hasil_rekom.sumber_model,
        preferensi=preferensi,
        daftar_paket=hasil_rekom.daftar_paket,
    )
