from __future__ import annotations

import os
import secrets
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException

from app.data import DIREKTORI_DATA, muat_data
from app.llm import buat_alasan_gemini
from app.mesin import PembuatAlasanLLM, mode_skor_aktif, rekomendasikan
from app.model_ml import JALUR_MODEL, muat_model
from app.skema import (
    ItemRekomendasi,
    PermintaanRekomendasi,
    ResponsKesehatan,
    ResponsRekomendasi,
    buat_skema_permintaan,
)

JALUR_ENV_LOKAL = Path(__file__).resolve().parent.parent / ".env"


def _muat_env_lokal(jalur: Path = JALUR_ENV_LOKAL) -> None:
    if not jalur.is_file():
        return
    for baris in jalur.read_text(encoding="utf-8").splitlines():
        teks = baris.strip()
        if not teks or teks.startswith("#") or "=" not in teks:
            continue
        kunci, nilai = teks.split("=", 1)
        kunci = kunci.strip()
        nilai = nilai.strip().strip("\"'")
        if kunci:
            os.environ.setdefault(kunci, nilai)


def verifikasi_kunci_api(authorization: str | None = Header(default=None)) -> None:
    kunci_diharapkan = os.getenv("AI_API_KEY", "")
    if not kunci_diharapkan:
        return
    if not authorization:
        raise HTTPException(status_code=401, detail="Autentikasi diperlukan.")
    bagian = authorization.split(" ", 1)
    if len(bagian) != 2 or bagian[0].lower() != "bearer":
        raise HTTPException(status_code=401, detail="Format Authorization tidak valid.")
    if not secrets.compare_digest(
        bagian[1].encode("utf-8"),
        kunci_diharapkan.encode("utf-8"),
    ):
        raise HTTPException(status_code=401, detail="Kunci API tidak valid.")


def buat_aplikasi(
    direktori_data: Path | None = None,
    jalur_model: Path | None = None,
    pembuat_alasan_llm: PembuatAlasanLLM | None = buat_alasan_gemini,
) -> FastAPI:
    _muat_env_lokal()
    konfigurasi = muat_data(direktori_data or DIREKTORI_DATA)
    model_ml = muat_model(jalur_model or JALUR_MODEL)
    skema_permintaan = buat_skema_permintaan(tuple(konfigurasi.kebijakan_mood.keys()))

    aplikasi = FastAPI(title="Layanan Rekomendasi Warung Makan Bu Eni")
    aplikasi.state.konfigurasi = konfigurasi
    aplikasi.state.model_ml = model_ml

    @aplikasi.get("/health", response_model=ResponsKesehatan)
    def cek_kesehatan() -> ResponsKesehatan:
        return ResponsKesehatan(status="ok")

    def tangani_rekomendasi(permintaan: PermintaanRekomendasi) -> ResponsRekomendasi:
        model_aktif = model_ml if mode_skor_aktif() == "model" else None
        hasil = rekomendasikan(
            menu_tersedia=permintaan.menu_tersedia,
            mood=permintaan.mood,
            tingkat_pedas=permintaan.tingkat_pedas,
            anggaran=permintaan.anggaran,
            konfigurasi=konfigurasi,
            model=model_aktif,
            pembuat_alasan_llm=pembuat_alasan_llm,
        )
        if hasil.terpilih is None:
            return ResponsRekomendasi(
                items=[],
                sumber_model=hasil.sumber_model,
                alasan=hasil.alasan,
            )
        return ResponsRekomendasi(
            items=[
                ItemRekomendasi(menu_id=hasil.terpilih.lauk_id, jumlah=1),
                ItemRekomendasi(menu_id=hasil.terpilih.sayur_id, jumlah=1),
            ],
            sumber_model=hasil.sumber_model,
            alasan=hasil.alasan,
        )

    # Anotasi diganti ke model dinamis agar mood tervalidasi terhadap kebijakan_mood.csv.
    tangani_rekomendasi.__annotations__["permintaan"] = skema_permintaan
    aplikasi.post(
        "/rekomendasi",
        response_model=ResponsRekomendasi,
        dependencies=[Depends(verifikasi_kunci_api)],
    )(tangani_rekomendasi)

    return aplikasi


app = buat_aplikasi()
