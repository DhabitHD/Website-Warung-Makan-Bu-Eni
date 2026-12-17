from __future__ import annotations

import json
import logging
import os
from collections.abc import Sequence
from typing import TYPE_CHECKING, Any

import httpx

from app.data import KebijakanMood

if TYPE_CHECKING:
    from app.mesin import KandidatKombinasi

LOGGER = logging.getLogger(__name__)

MODEL_GEMINI_DEFAULT = "gemini-3.5-flash-lite"
MODEL_GEMINI_CADANGAN = ("gemini-3.6-flash",)
TIMEOUT_GEMINI_DEFAULT = 5.0
BASE_URL_GEMINI = "https://generativelanguage.googleapis.com/v1beta/models"
_MODEL_TIDAK_TERSEDIA: set[str] = set()

LABEL_PEDAS = {
    0: "tidak pedas (tingkat 0)",
    1: "pedas sedang (tingkat 1)",
    2: "sangat pedas (tingkat 2)",
}


def _format_rupiah(nominal: int) -> str:
    return f"{nominal:,}".replace(",", ".")


def _timeout_gemini() -> float:
    mentah = os.getenv("GEMINI_TIMEOUT_DETIK", "").strip()
    if not mentah:
        return TIMEOUT_GEMINI_DEFAULT
    try:
        nilai = float(mentah)
    except ValueError:
        return TIMEOUT_GEMINI_DEFAULT
    return nilai if 0.2 <= nilai <= 15.0 else TIMEOUT_GEMINI_DEFAULT


def _ringkas_kecocokan(kandidat: KandidatKombinasi, kebijakan: KebijakanMood) -> str:
    atribut_cocok: list[str] = []
    if kandidat.sayur_berkuah == 1 and kebijakan.bobot_kuah > 0:
        atribut_cocok.append("sayurnya berkuah")
    if kandidat.ada_manis == 1 and kebijakan.bobot_manis > 0:
        atribut_cocok.append("ada rasa manis")
    if kandidat.ada_gorengan == 1 and kebijakan.bobot_gorengan > 0:
        atribut_cocok.append("ada gorengan")
    return ", ".join(atribut_cocok) if atribut_cocok else "pilihan seimbang"


def bangun_prompt_alasan(
    kandidat: KandidatKombinasi,
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    kebijakan: KebijakanMood,
) -> str:
    kecocokan = _ringkas_kecocokan(kandidat, kebijakan)
    pedas_pilihan = LABEL_PEDAS.get(tingkat_pedas, f"tingkat {tingkat_pedas}")
    pedas_paket = LABEL_PEDAS.get(kandidat.pedas_kombinasi, f"tingkat {kandidat.pedas_kombinasi}")

    return (
        "Kamu adalah pelayan warung makan rumahan bernama Warung Makan Bu Eni. "
        "Sapa pembeli dengan kata 'kamu' (jangan sebut pembeli sebagai Bu Eni). "
        "Tulis 1 sampai 2 kalimat singkat dalam bahasa Indonesia yang ramah dan lugas "
        "(maksimal 220 karakter) untuk menjelaskan alasan paket makan berikut dipilih.\n"
        f"- Suasana hati pembeli: {mood}\n"
        f"- Batas pedas pembeli: {pedas_pilihan}\n"
        f"- Anggaran pembeli: Rp{_format_rupiah(anggaran)}\n"
        f"- Lauk terpilih: {kandidat.nama_lauk} (Rp{_format_rupiah(kandidat.harga_lauk)})\n"
        f"- Sayur terpilih: {kandidat.nama_sayur} (Rp{_format_rupiah(kandidat.harga_sayur)})\n"
        f"- Total harga paket: Rp{_format_rupiah(kandidat.total_harga)}\n"
        f"- Tingkat pedas paket: {pedas_paket}\n"
        f"- Kecocokan utama: {kecocokan}\n"
        "Aturan wajib:\n"
        "1. Sebutkan nama lauk, nama sayur, dan total harga dalam format Rp dengan titik ribuan.\n"
        "2. Jangan membuat klaim kesehatan, gizi, atau bahwa makanan memperbaiki suasana hati.\n"
        "3. Jangan menyebut menu atau harga lain di luar data di atas.\n"
        "4. Jangan memakai emoji, markdown, tanda kutip pembungkus, atau daftar berpoin."
    )


def bangun_prompt_daftar_alasan(
    daftar_kandidat: Sequence[KandidatKombinasi],
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    kebijakan: KebijakanMood,
) -> str:
    pedas_pilihan = LABEL_PEDAS.get(tingkat_pedas, f"tingkat {tingkat_pedas}")
    baris_paket: list[str] = []
    for nomor, kandidat in enumerate(daftar_kandidat, start=1):
        kecocokan = _ringkas_kecocokan(kandidat, kebijakan)
        pedas_paket = LABEL_PEDAS.get(
            kandidat.pedas_kombinasi, f"tingkat {kandidat.pedas_kombinasi}"
        )
        baris_paket.append(
            f"Paket {nomor}: lauk {kandidat.nama_lauk} (Rp{_format_rupiah(kandidat.harga_lauk)}), "
            f"sayur {kandidat.nama_sayur} (Rp{_format_rupiah(kandidat.harga_sayur)}), "
            f"total Rp{_format_rupiah(kandidat.total_harga)}, pedas {pedas_paket}, "
            f"kecocokan: {kecocokan}."
        )

    daftar_teks = "\n".join(baris_paket)
    jumlah = len(daftar_kandidat)
    return (
        "Kamu adalah pelayan warung makan rumahan bernama Warung Makan Bu Eni. "
        "Sapa pembeli dengan kata 'kamu' (jangan sebut pembeli sebagai Bu Eni). "
        f"Buat tepat {jumlah} kalimat rekomendasi berbeda dalam format JSON array of strings "
        f"(urutan sesuai Paket 1 sampai Paket {jumlah}), masing-masing 1 sampai 2 kalimat singkat "
        "bahasa Indonesia yang ramah dan lugas (maksimal 220 karakter per item).\n"
        f"Konteks pembeli: suasana hati {mood}, batas pedas {pedas_pilihan}, "
        f"anggaran Rp{_format_rupiah(anggaran)}.\n"
        f"{daftar_teks}\n"
        "Aturan wajib untuk setiap elemen array:\n"
        "1. Sebutkan nama lauk, nama sayur, dan total harga paket itu (format Rp titik ribuan).\n"
        "2. Variasikan kalimat antar paket agar tidak monoton.\n"
        "3. Jangan membuat klaim kesehatan, gizi, atau bahwa makanan memperbaiki suasana hati.\n"
        "4. Jangan menyebut menu atau harga di luar data paket tersebut.\n"
        "5. Jangan memakai emoji, markdown, atau nomor urut di awal kalimat."
    )


def _bersihkan_teks(mentah: str) -> str | None:
    teks = " ".join(mentah.split()).strip("\"' ")
    if len(teks) < 15 or len(teks) > 360:
        return None
    return teks


def _ambil_teks_mentah_gemini(data: dict[str, Any]) -> str | None:
    kandidat_list = data.get("candidates")
    if not isinstance(kandidat_list, list) or not kandidat_list:
        return None
    konten = kandidat_list[0].get("content") if isinstance(kandidat_list[0], dict) else None
    bagian_list = konten.get("parts") if isinstance(konten, dict) else None
    if not isinstance(bagian_list, list):
        return None

    potongan = [
        bagian["text"].strip()
        for bagian in bagian_list
        if isinstance(bagian, dict) and isinstance(bagian.get("text"), str) and bagian["text"].strip()
    ]
    if not potongan:
        return None
    return "\n".join(potongan)


def _ekstrak_teks_gemini(data: dict[str, Any]) -> str | None:
    mentah = _ambil_teks_mentah_gemini(data)
    if mentah is None:
        return None
    return _bersihkan_teks(mentah)


def _ekstrak_daftar_teks_gemini(data: dict[str, Any], jumlah: int) -> list[str | None] | None:
    mentah = _ambil_teks_mentah_gemini(data)
    if mentah is None:
        return None

    teks_json = mentah.strip()
    if teks_json.startswith("```"):
        baris = [b for b in teks_json.splitlines() if not b.strip().startswith("```")]
        teks_json = "\n".join(baris).strip()

    try:
        terurai = json.loads(teks_json)
    except ValueError:
        return None

    if not isinstance(terurai, list) or len(terurai) != jumlah:
        return None

    hasil: list[str | None] = []
    for item in terurai:
        if isinstance(item, str):
            hasil.append(_bersihkan_teks(item))
        else:
            hasil.append(None)

    if not any(hasil):
        return None
    return hasil


def _panggil_gemini(
    model: str,
    prompt: str,
    kunci_api: str,
    timeout: float,
    transport: httpx.BaseTransport | None,
    konfigurasi_tambahan: dict[str, Any] | None = None,
    maks_token: int = 150,
) -> dict[str, Any]:
    konfigurasi_generasi: dict[str, Any] = {
        "temperature": 0.4,
        "maxOutputTokens": maks_token,
    }
    if "2.5" in model:
        konfigurasi_generasi["thinkingConfig"] = {"thinkingBudget": 0}
    if konfigurasi_tambahan:
        konfigurasi_generasi.update(konfigurasi_tambahan)

    badan = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": konfigurasi_generasi,
    }
    url = f"{BASE_URL_GEMINI}/{model}:generateContent"
    header = {
        "Content-Type": "application/json",
        "x-goog-api-key": kunci_api,
    }
    with httpx.Client(timeout=timeout, transport=transport) as klien:
        respons = klien.post(url, headers=header, json=badan)
        respons.raise_for_status()
        data = respons.json()
    if not isinstance(data, dict):
        raise ValueError("Respons Gemini bukan objek JSON.")
    return data


def _ringkas_galat_http(galat: httpx.HTTPStatusError) -> str:
    try:
        isi_galat = galat.response.json().get("error", {})
        if isinstance(isi_galat, dict):
            status_teks = isi_galat.get("status", "")
            pesan_teks = isi_galat.get("message", "")
            return f"{status_teks}: {pesan_teks}".strip(": ")
    except ValueError:
        return ""
    return ""


def _kirim_dengan_fallback_model(
    prompt: str,
    kunci_api: str,
    transport: httpx.BaseTransport | None,
    konfigurasi_tambahan: dict[str, Any] | None = None,
    maks_token: int = 150,
) -> dict[str, Any] | None:
    model = os.getenv("GEMINI_MODEL", "").strip() or MODEL_GEMINI_DEFAULT
    timeout = _timeout_gemini()

    daftar_model: list[str] = []
    if transport is not None or model not in _MODEL_TIDAK_TERSEDIA:
        daftar_model.append(model)
    for kandidat_model in (MODEL_GEMINI_DEFAULT, *MODEL_GEMINI_CADANGAN):
        if kandidat_model not in daftar_model and (
            transport is not None or kandidat_model not in _MODEL_TIDAK_TERSEDIA
        ):
            daftar_model.append(kandidat_model)

    for indeks, nama_model in enumerate(daftar_model):
        try:
            return _panggil_gemini(
                nama_model,
                prompt,
                kunci_api,
                timeout,
                transport,
                konfigurasi_tambahan=konfigurasi_tambahan,
                maks_token=maks_token,
            )
        except httpx.HTTPStatusError as galat:
            detail = _ringkas_galat_http(galat)
            status = galat.response.status_code
            # Jika model lama pensiun (404) atau sedang padat (503), coba model cadangan.
            if status in (404, 503) and indeks + 1 < len(daftar_model):
                if status == 404 and transport is None:
                    _MODEL_TIDAK_TERSEDIA.add(nama_model)
                LOGGER.warning(
                    "Model Gemini %s mengembalikan %s; mencoba model cadangan %s.",
                    nama_model,
                    status,
                    daftar_model[indeks + 1],
                )
                continue
            LOGGER.warning(
                "Gagal mengambil alasan dari Gemini (HTTP %s, model=%s%s); memakai template.",
                galat.response.status_code,
                nama_model,
                f", {detail}" if detail else "",
            )
            return None
        except (httpx.HTTPError, ValueError) as galat:
            LOGGER.warning(
                "Gagal mengambil alasan dari Gemini (%s); memakai template.",
                type(galat).__name__,
            )
            return None
    return None


def buat_alasan_gemini(
    kandidat: KandidatKombinasi,
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    kebijakan: KebijakanMood,
    transport: httpx.BaseTransport | None = None,
) -> str | None:
    kunci_api = os.getenv("GEMINI_API_KEY", "").strip()
    if not kunci_api:
        return None

    prompt = bangun_prompt_alasan(kandidat, mood, tingkat_pedas, anggaran, kebijakan)
    data = _kirim_dengan_fallback_model(prompt, kunci_api, transport, maks_token=150)
    if data is None:
        return None
    return _ekstrak_teks_gemini(data)


def buat_daftar_alasan_gemini(
    daftar_kandidat: Sequence[KandidatKombinasi],
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    kebijakan: KebijakanMood,
    transport: httpx.BaseTransport | None = None,
) -> list[str | None] | None:
    if not daftar_kandidat:
        return []
    if len(daftar_kandidat) == 1:
        tunggal = buat_alasan_gemini(
            daftar_kandidat[0], mood, tingkat_pedas, anggaran, kebijakan, transport=transport
        )
        return [tunggal] if tunggal is not None else None

    kunci_api = os.getenv("GEMINI_API_KEY", "").strip()
    if not kunci_api:
        return None

    prompt = bangun_prompt_daftar_alasan(daftar_kandidat, mood, tingkat_pedas, anggaran, kebijakan)
    skema_json = {
        "responseMimeType": "application/json",
        "responseSchema": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
    }
    maks_token = max(200, 140 * len(daftar_kandidat))
    data = _kirim_dengan_fallback_model(
        prompt,
        kunci_api,
        transport,
        konfigurasi_tambahan=skema_json,
        maks_token=maks_token,
    )
    if data is None:
        return None
    return _ekstrak_daftar_teks_gemini(data, len(daftar_kandidat))
