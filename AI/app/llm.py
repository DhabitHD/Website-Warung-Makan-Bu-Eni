from __future__ import annotations

import logging
import os
from typing import TYPE_CHECKING, Any

import httpx

from app.data import KebijakanMood

if TYPE_CHECKING:
    from app.mesin import KandidatKombinasi

LOGGER = logging.getLogger(__name__)

MODEL_GEMINI_DEFAULT = "gemini-3.5-flash-lite"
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


def bangun_prompt_alasan(
    kandidat: KandidatKombinasi,
    mood: str,
    tingkat_pedas: int,
    anggaran: int,
    kebijakan: KebijakanMood,
) -> str:
    atribut_cocok: list[str] = []
    if kandidat.sayur_berkuah == 1 and kebijakan.bobot_kuah > 0:
        atribut_cocok.append("sayurnya berkuah")
    if kandidat.ada_manis == 1 and kebijakan.bobot_manis > 0:
        atribut_cocok.append("ada rasa manis")
    if kandidat.ada_gorengan == 1 and kebijakan.bobot_gorengan > 0:
        atribut_cocok.append("ada gorengan")

    kecocokan = ", ".join(atribut_cocok) if atribut_cocok else "pilihan seimbang"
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


def _ekstrak_teks_gemini(data: dict[str, Any]) -> str | None:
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

    teks = " ".join(" ".join(potongan).split()).strip("\"' ")
    if len(teks) < 15 or len(teks) > 360:
        return None
    return teks


def _panggil_gemini(
    model: str,
    prompt: str,
    kunci_api: str,
    timeout: float,
    transport: httpx.BaseTransport | None,
) -> dict[str, Any]:
    konfigurasi_generasi: dict[str, Any] = {
        "temperature": 0.4,
        "maxOutputTokens": 150,
    }
    if "2.5" in model:
        konfigurasi_generasi["thinkingConfig"] = {"thinkingBudget": 0}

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

    model = os.getenv("GEMINI_MODEL", "").strip() or MODEL_GEMINI_DEFAULT
    timeout = _timeout_gemini()
    prompt = bangun_prompt_alasan(kandidat, mood, tingkat_pedas, anggaran, kebijakan)

    daftar_model: list[str] = []
    if transport is not None or model not in _MODEL_TIDAK_TERSEDIA:
        daftar_model.append(model)
    if MODEL_GEMINI_DEFAULT not in daftar_model:
        daftar_model.append(MODEL_GEMINI_DEFAULT)

    data: dict[str, Any] | None = None
    for indeks, nama_model in enumerate(daftar_model):
        try:
            data = _panggil_gemini(nama_model, prompt, kunci_api, timeout, transport)
            break
        except httpx.HTTPStatusError as galat:
            detail = _ringkas_galat_http(galat)
            # Jika model lama di env sudah pensiun (404), coba sekali lagi dengan model bawaan.
            if galat.response.status_code == 404 and indeks + 1 < len(daftar_model):
                if transport is None:
                    _MODEL_TIDAK_TERSEDIA.add(nama_model)
                LOGGER.warning(
                    "Model Gemini %s mengembalikan 404; mencoba model bawaan %s.",
                    nama_model,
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

    if data is None:
        return None
    return _ekstrak_teks_gemini(data)
