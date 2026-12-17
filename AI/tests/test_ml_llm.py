from __future__ import annotations

import csv
import json
import sys
from pathlib import Path
from typing import Any

import httpx
import joblib
import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.data import DIREKTORI_DATA, KonfigurasiData, muat_data
from app.llm import buat_alasan_gemini, buat_daftar_alasan_gemini
from app.mesin import TOLERANSI_SKOR, rekomendasikan
from app.model_ml import JALUR_MODEL, ModelRekomendasi, muat_model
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
def model_ml() -> ModelRekomendasi:
    return muat_model(JALUR_MODEL)


@pytest.fixture(scope="module")
def menu_penuh() -> list[MenuTersedia]:
    return muat_menu_fixture()


def test_model_ml_selaras_dengan_aturan_180_skenario(
    konfigurasi: KonfigurasiData,
    model_ml: ModelRekomendasi,
    menu_penuh: list[MenuTersedia],
) -> None:
    kombinasi_unik: set[str] = set()
    jumlah_gorengan = 0

    for mood in konfigurasi.kebijakan_mood:
        for tingkat_pedas in konfigurasi.pengaturan.pilihan_pedas:
            for anggaran in konfigurasi.pengaturan.anggaran_grid:
                hasil_aturan = rekomendasikan(
                    menu_penuh, mood, tingkat_pedas, anggaran, konfigurasi, acak_tetap=True
                )
                hasil_ml = rekomendasikan(
                    menu_penuh,
                    mood,
                    tingkat_pedas,
                    anggaran,
                    konfigurasi,
                    acak_tetap=True,
                    model=model_ml,
                )

                assert hasil_aturan.terpilih is not None
                assert hasil_ml.terpilih is not None
                assert hasil_ml.sumber_model == "fine-tune"
                assert hasil_ml.skor_tertinggi == pytest.approx(
                    hasil_aturan.skor_tertinggi, abs=TOLERANSI_SKOR
                )
                assert [k.combo_id for k in hasil_ml.himpunan_seri] == [
                    k.combo_id for k in hasil_aturan.himpunan_seri
                ]
                assert hasil_ml.terpilih.combo_id == hasil_aturan.terpilih.combo_id
                assert hasil_ml.terpilih.total_harga <= anggaran
                assert hasil_ml.terpilih.pedas_kombinasi <= tingkat_pedas

                kombinasi_unik.add(hasil_ml.terpilih.combo_id)
                if hasil_ml.terpilih.lauk_id == "L01":
                    jumlah_gorengan += 1

    assert len(kombinasi_unik) >= 30
    assert jumlah_gorengan <= 80


def test_validasi_artefak_model_ml(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        muat_model(tmp_path / "tidak_ada.joblib")

    rusak = tmp_path / "rusak.joblib"
    joblib.dump({"features": ["mood"]}, rusak)
    with pytest.raises(ValueError):
        muat_model(rusak)


def test_gemini_tanpa_api_key_langsung_none(
    konfigurasi: KonfigurasiData,
    model_ml: ModelRekomendasi,
    menu_penuh: list[MenuTersedia],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    hasil = rekomendasikan(
        menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True, model=model_ml
    )
    assert hasil.terpilih is not None
    teks = buat_alasan_gemini(
        hasil.terpilih, "capek", 1, 15000, konfigurasi.kebijakan_mood["capek"]
    )
    assert teks is None


def test_gemini_sukses_dan_header_aman(
    konfigurasi: KonfigurasiData,
    model_ml: ModelRekomendasi,
    menu_penuh: list[MenuTersedia],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "kunci-gemini-uji")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    rekaman: dict[str, Any] = {}

    def tangani(request: httpx.Request) -> httpx.Response:
        rekaman["url"] = str(request.url)
        rekaman["header_key"] = request.headers.get("x-goog-api-key")
        rekaman["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        "Ayam Goreng dan Kuah Bobor pas untuk suasana capek, "
                                        "pedasnya aman di tingkat 0 dengan total Rp14.500."
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    hasil = rekomendasikan(
        menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True, model=model_ml
    )
    assert hasil.terpilih is not None
    teks = buat_alasan_gemini(
        hasil.terpilih,
        "capek",
        1,
        15000,
        konfigurasi.kebijakan_mood["capek"],
        transport=httpx.MockTransport(tangani),
    )

    assert teks is not None
    assert "Ayam Goreng" in teks
    assert "kunci-gemini-uji" not in rekaman["url"]
    assert "gemini-3.5-flash-lite:generateContent" in rekaman["url"]
    assert rekaman["header_key"] == "kunci-gemini-uji"


def test_gemini_fallback_model_404(
    konfigurasi: KonfigurasiData,
    model_ml: ModelRekomendasi,
    menu_penuh: list[MenuTersedia],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "kunci-gemini-uji")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")
    dipanggil: list[str] = []

    def tangani(request: httpx.Request) -> httpx.Response:
        dipanggil.append(str(request.url))
        if "gemini-2.5-flash" in str(request.url):
            return httpx.Response(
                404,
                json={"error": {"status": "NOT_FOUND", "message": "model retired"}},
            )
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        "Paket Ayam Goreng dan Kuah Bobor cocok untuk suasana capek "
                                        "dengan total Rp14.500."
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    hasil = rekomendasikan(
        menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True, model=model_ml
    )
    assert hasil.terpilih is not None
    teks = buat_alasan_gemini(
        hasil.terpilih,
        "capek",
        1,
        15000,
        konfigurasi.kebijakan_mood["capek"],
        transport=httpx.MockTransport(tangani),
    )
    assert teks is not None
    assert len(dipanggil) == 2
    assert "gemini-3.5-flash-lite" in dipanggil[1]


def test_gemini_galat_dan_timeout_fallback_none(
    konfigurasi: KonfigurasiData,
    model_ml: ModelRekomendasi,
    menu_penuh: list[MenuTersedia],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "kunci-gemini-uji")
    hasil = rekomendasikan(
        menu_penuh, "capek", 1, 15000, konfigurasi, acak_tetap=True, model=model_ml
    )
    assert hasil.terpilih is not None

    # HTTP 500 -> None.
    teks_500 = buat_alasan_gemini(
        hasil.terpilih,
        "capek",
        1,
        15000,
        konfigurasi.kebijakan_mood["capek"],
        transport=httpx.MockTransport(lambda req: httpx.Response(500, text="server error")),
    )
    assert teks_500 is None

    # Timeout -> None.
    def lempar_timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timeout", request=request)

    teks_timeout = buat_alasan_gemini(
        hasil.terpilih,
        "capek",
        1,
        15000,
        konfigurasi.kebijakan_mood["capek"],
        transport=httpx.MockTransport(lempar_timeout),
    )
    assert teks_timeout is None

    # Respons kosong -> None.
    teks_kosong = buat_alasan_gemini(
        hasil.terpilih,
        "capek",
        1,
        15000,
        konfigurasi.kebijakan_mood["capek"],
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"candidates": []})),
    )
    assert teks_kosong is None


def test_tiga_kombinasi_dan_batch_gemini_alasan(
    konfigurasi: KonfigurasiData,
    model_ml: ModelRekomendasi,
    menu_penuh: list[MenuTersedia],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "kunci-gemini-uji")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    hasil = rekomendasikan(
        menu_penuh,
        "capek",
        1,
        30000,
        konfigurasi,
        acak_tetap=True,
        model=model_ml,
        jumlah_paket=3,
    )
    assert len(hasil.daftar_paket) == 3
    kandidat_tiga = [p.kandidat for p in hasil.daftar_paket]
    assert len({k.combo_id for k in kandidat_tiga}) == 3
    assert len({k.lauk_id for k in kandidat_tiga}) == 3
    assert all(k.total_harga <= 30000 and k.pedas_kombinasi <= 1 for k in kandidat_tiga)

    panggilan = 0

    def tangani_batch(request: httpx.Request) -> httpx.Response:
        nonlocal panggilan
        panggilan += 1
        badan = json.loads(request.content.decode("utf-8"))
        assert badan["generationConfig"]["responseMimeType"] == "application/json"
        daftar = [
            f"Paket {i + 1}: {k.nama_lauk} dan {k.nama_sayur} pas dengan total Rp{k.total_harga}."
            for i, k in enumerate(kandidat_tiga)
        ]
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": json.dumps(daftar)}]}}]},
        )

    alasan_tiga = buat_daftar_alasan_gemini(
        kandidat_tiga,
        "capek",
        1,
        30000,
        konfigurasi.kebijakan_mood["capek"],
        transport=httpx.MockTransport(tangani_batch),
    )
    assert panggilan == 1
    assert alasan_tiga is not None
    assert len(alasan_tiga) == 3
    assert all(isinstance(teks, str) and len(teks) >= 15 for teks in alasan_tiga)

    # Anggaran ketat (hanya 2 kombinasi layak di pedas 0, anggaran 6500): tetap kembali 2 paket unik.
    hasil_ketat = rekomendasikan(
        menu_penuh,
        "capek",
        0,
        6500,
        konfigurasi,
        acak_tetap=True,
        model=model_ml,
        jumlah_paket=3,
    )
    assert len(hasil_ketat.daftar_paket) == 2
    assert len({p.kandidat.combo_id for p in hasil_ketat.daftar_paket}) == 2
