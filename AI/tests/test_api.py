from __future__ import annotations

import csv
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.data import DIREKTORI_DATA, muat_data
from app.main import app
from app.mesin import ALASAN_KOSONG, rekomendasikan
from app.skema import MenuTersedia

FIXTURE_MENU = Path(__file__).resolve().parent / "fixtures" / "menu.csv"


def muat_payload_menu() -> list[dict[str, Any]]:
    with FIXTURE_MENU.open("r", encoding="utf-8-sig", newline="") as berkas:
        return [
            {
                "id": baris["menu_id"],
                "nama": baris["nama_menu"],
                "kategori": baris["kategori"],
                "harga": int(baris["harga_rp"]),
            }
            for baris in csv.DictReader(berkas)
        ]


@pytest.fixture()
def klien(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.delenv("AI_API_KEY", raising=False)
    monkeypatch.setenv("AI_ACAK_TETAP", "1")
    return TestClient(app)


@pytest.fixture(scope="module")
def payload_menu() -> list[dict[str, Any]]:
    return muat_payload_menu()


def test_health(klien: TestClient) -> None:
    respons = klien.get("/health")
    assert respons.status_code == 200
    assert respons.json() == {"status": "ok"}


def test_rekomendasi_bentuk_json_dan_konsisten(
    klien: TestClient,
    payload_menu: list[dict[str, Any]],
) -> None:
    permintaan = {
        "mood": "capek",
        "tingkat_pedas": 1,
        "anggaran": 15000,
        "menu_tersedia": payload_menu,
        "field_tambahan": "harus_diabaikan",
    }
    r1 = klien.post("/rekomendasi", json=permintaan)
    r2 = klien.post("/rekomendasi", json=permintaan)

    assert r1.status_code == 200
    assert r2.status_code == 200

    isi1 = r1.json()
    isi2 = r2.json()
    assert isi1 == isi2
    assert set(isi1.keys()) == {"items", "sumber_model", "alasan"}
    assert isi1["sumber_model"] == "aturan"
    assert isinstance(isi1["alasan"], str) and len(isi1["alasan"]) > 0
    assert len(isi1["items"]) == 2
    for item in isi1["items"]:
        assert set(item.keys()) == {"menu_id", "jumlah"}
        assert item["jumlah"] == 1
    assert isi1["items"][0]["menu_id"].startswith("L")
    assert isi1["items"][1]["menu_id"].startswith("S")


def test_alias_anggaran_rp(
    klien: TestClient,
    payload_menu: list[dict[str, Any]],
) -> None:
    r_anggaran = klien.post(
        "/rekomendasi",
        json={
            "mood": "stres",
            "tingkat_pedas": 2,
            "anggaran": 20000,
            "menu_tersedia": payload_menu,
        },
    )
    r_alias = klien.post(
        "/rekomendasi",
        json={
            "mood": "stres",
            "tingkat_pedas": 2,
            "anggaran_rp": 20000,
            "menu_tersedia": payload_menu,
        },
    )
    assert r_anggaran.status_code == 200
    assert r_alias.status_code == 200
    assert r_alias.json() == r_anggaran.json()


def test_acak_bebas_lewat_env(
    klien: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    payload_menu: list[dict[str, Any]],
) -> None:
    monkeypatch.setenv("AI_ACAK_TETAP", "0")
    konfigurasi = muat_data(DIREKTORI_DATA)
    menu_obj = [MenuTersedia(**m) for m in payload_menu]
    acuan = rekomendasikan(menu_obj, "capek", 1, 15000, konfigurasi, acak_tetap=True)
    anggota_seri = {k.combo_id for k in acuan.himpunan_seri}

    for _ in range(5):
        respons = klien.post(
            "/rekomendasi",
            json={
                "mood": "capek",
                "tingkat_pedas": 1,
                "anggaran": 15000,
                "menu_tersedia": payload_menu,
            },
        )
        assert respons.status_code == 200
        isi = respons.json()
        combo_id = f"{isi['items'][0]['menu_id']}_{isi['items'][1]['menu_id']}"
        assert combo_id in anggota_seri


def test_kasus_tepi_api(
    klien: TestClient,
    payload_menu: list[dict[str, Any]],
) -> None:
    # Anggaran 6000 -> items kosong.
    r_kurang = klien.post(
        "/rekomendasi",
        json={
            "mood": "capek",
            "tingkat_pedas": 1,
            "anggaran": 6000,
            "menu_tersedia": payload_menu,
        },
    )
    assert r_kurang.status_code == 200
    assert r_kurang.json() == {
        "items": [],
        "sumber_model": "aturan",
        "alasan": ALASAN_KOSONG,
    }

    # Mood tidak dikenal -> 422.
    r_mood = klien.post(
        "/rekomendasi",
        json={
            "mood": "lapar",
            "tingkat_pedas": 1,
            "anggaran": 15000,
            "menu_tersedia": payload_menu,
        },
    )
    assert r_mood.status_code == 422

    # tingkat_pedas 3 -> 422.
    r_pedas = klien.post(
        "/rekomendasi",
        json={
            "mood": "capek",
            "tingkat_pedas": 3,
            "anggaran": 15000,
            "menu_tersedia": payload_menu,
        },
    )
    assert r_pedas.status_code == 422

    # menu_tersedia tanpa sayur -> items kosong.
    hanya_lauk = [m for m in payload_menu if m["kategori"] == "lauk"]
    r_tanpa_sayur = klien.post(
        "/rekomendasi",
        json={
            "mood": "biasa",
            "tingkat_pedas": 2,
            "anggaran": 20000,
            "menu_tersedia": hanya_lauk,
        },
    )
    assert r_tanpa_sayur.status_code == 200
    assert r_tanpa_sayur.json() == {
        "items": [],
        "sumber_model": "aturan",
        "alasan": ALASAN_KOSONG,
    }

    # ID menu tidak dikenal diabaikan, kombinasi valid tetap terpilih.
    r_id_asing = klien.post(
        "/rekomendasi",
        json={
            "mood": "capek",
            "tingkat_pedas": 0,
            "anggaran": 10000,
            "menu_tersedia": [
                {"id": "Z99", "nama": "Asing", "kategori": "lauk", "harga": 1000, "extra": 1},
                {"id": "L01", "nama": "Gorengan", "kategori": "lauk", "harga": 1500},
                {"id": "S06", "nama": "Kuah Bobor", "kategori": "sayur", "harga": 5000},
            ],
        },
    )
    assert r_id_asing.status_code == 200
    assert r_id_asing.json()["items"] == [
        {"menu_id": "L01", "jumlah": 1},
        {"menu_id": "S06", "jumlah": 1},
    ]


def test_autentikasi_bearer(
    klien: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    payload_menu: list[dict[str, Any]],
) -> None:
    monkeypatch.setenv("AI_API_KEY", "kunci-rahasia-uji")
    permintaan = {
        "mood": "capek",
        "tingkat_pedas": 1,
        "anggaran": 15000,
        "menu_tersedia": payload_menu,
    }

    # /health tetap bisa diakses tanpa kunci.
    assert klien.get("/health").status_code == 200

    # Tanpa header -> 401.
    assert klien.post("/rekomendasi", json=permintaan).status_code == 401

    # Kunci salah -> 401.
    assert (
        klien.post(
            "/rekomendasi",
            json=permintaan,
            headers={"Authorization": "Bearer kunci-salah"},
        ).status_code
        == 401
    )

    # Skema salah -> 401.
    assert (
        klien.post(
            "/rekomendasi",
            json=permintaan,
            headers={"Authorization": "Basic kunci-rahasia-uji"},
        ).status_code
        == 401
    )

    # Kunci benar -> 200.
    r_ok = klien.post(
        "/rekomendasi",
        json=permintaan,
        headers={"Authorization": "Bearer kunci-rahasia-uji"},
    )
    assert r_ok.status_code == 200
    assert len(r_ok.json()["items"]) == 2
