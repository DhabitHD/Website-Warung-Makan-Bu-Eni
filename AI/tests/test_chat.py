from __future__ import annotations

import csv
import sys
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.chat import BALASAN_LUAR_KONTEKS, ekstrak_preferensi
from app.data import DIREKTORI_DATA, muat_data
from app.llm import bangun_prompt_chat, buat_balasan_chat_gemini
from app.main import app, buat_aplikasi
from app.mesin import rekomendasikan
from app.model_ml import JALUR_MODEL, muat_model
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


@pytest.mark.parametrize(
    ("pesan", "mood_diharapkan", "pedas_diharapkan", "anggaran_diharapkan"),
    [
        (
            "saya lagi sedih dan saya ingin makan yang tidak pedas, enaknya makan apa yaa",
            "sedih",
            0,
            20000,
        ),
        ("lagi capek banget nih, budget 15rb", "capek", 1, 15000),
        ("stres banyak deadline pengen yang pedas banget uang 20k", "stres", 2, 20000),
        ("lagi senang, agak pedas aja, Rp 12.500", "senang", 1, 12500),
        ("halo enaknya makan apa ya", "biasa", 1, 20000),
        ("ga pedes dong, anggaran 10ribu", "biasa", 0, 10000),
    ],
)
def test_ekstrak_preferensi_chat(
    pesan: str,
    mood_diharapkan: str,
    pedas_diharapkan: int,
    anggaran_diharapkan: int,
) -> None:
    hasil = ekstrak_preferensi(pesan)
    assert hasil.mood == mood_diharapkan
    assert hasil.tingkat_pedas == pedas_diharapkan
    assert hasil.anggaran == anggaran_diharapkan


def test_chat_endpoint_fallback_dan_llm(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("AI_ACAK_TETAP", "1")
    monkeypatch.setenv("AI_MODE_SKOR", "model")
    payload_menu = muat_payload_menu()

    # Tanpa GEMINI_API_KEY -> fallback template tetap rapi dan mengembalikan 3 kombinasi.
    klien = TestClient(app)
    r_fb = klien.post(
        "/chat",
        json={
            "pesan": "saya lagi sedih dan saya ingin makan yang tidak pedas, enaknya makan apa yaa",
            "menu_tersedia": payload_menu,
        },
    )
    assert r_fb.status_code == 200
    isi = r_fb.json()
    assert isi["sumber_model"] == "fine-tune"
    assert isi["preferensi"] == {"mood": "sedih", "tingkat_pedas": 0, "anggaran": 20000}
    assert "sedih" in isi["balasan"].lower()
    assert "tidak pedas" in isi["balasan"].lower()
    assert len(isi["rekomendasi"]) == 3

    # Dengan LLM -> sumber_model == "llm".
    def chat_llm_palsu(pesan: str, daftar_kandidat: Any, preferensi: Any, kebijakan: Any) -> str:
        utama = daftar_kandidat[0]
        return (
            f"Untuk kamu yang lagi {preferensi.mood}, coba {utama.nama_lauk} "
            f"dan {utama.nama_sayur} ya."
        )

    klien_llm = TestClient(buat_aplikasi(pembuat_balasan_chat=chat_llm_palsu))
    r_llm = klien_llm.post(
        "/chat",
        json={
            "pesan": "lagi sedih, jangan pedas ya",
            "menu_tersedia": payload_menu,
        },
    )
    assert r_llm.status_code == 200
    assert r_llm.json()["sumber_model"] == "llm"
    assert "sedih" in r_llm.json()["balasan"].lower()

    # Anggaran terlalu kecil (3rb) -> rekomendasi kosong + balasan sopan.
    r_kecil = klien.post(
        "/chat",
        json={
            "pesan": "uangku cuma 3rb nih",
            "menu_tersedia": payload_menu,
        },
    )
    assert r_kecil.status_code == 200
    assert r_kecil.json()["rekomendasi"] == []
    assert "3.000" in r_kecil.json()["balasan"]


def test_buat_balasan_chat_gemini_mock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "kunci-chat-uji")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    konfigurasi = muat_data(DIREKTORI_DATA)
    model_ml = muat_model(JALUR_MODEL)
    menu_obj = [MenuTersedia(**m) for m in muat_payload_menu()]
    preferensi = ekstrak_preferensi("saya lagi sedih dan ingin tidak pedas")
    hasil_rekom = rekomendasikan(
        menu_obj,
        preferensi.mood,
        preferensi.tingkat_pedas,
        preferensi.anggaran,
        konfigurasi,
        acak_tetap=True,
        model=model_ml,
    )
    kandidat = [p.kandidat for p in hasil_rekom.daftar_paket]

    teks = buat_balasan_chat_gemini(
        "saya lagi sedih dan ingin tidak pedas",
        kandidat,
        preferensi,
        konfigurasi.kebijakan_mood[preferensi.mood],
        transport=httpx.MockTransport(
            lambda req: httpx.Response(
                200,
                json={
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": (
                                            "Untuk kamu yang lagi sedih dan ingin tidak pedas, "
                                            "coba Ayam Bacem dan Sop Bening seharga Rp17.000."
                                        )
                                    }
                                ]
                            }
                        }
                    ]
                },
            )
        ),
    )
    assert teks is not None
    assert "sedih" in teks.lower()

    # Pastikan prompt chat memuat contoh few-shot terstruktur.
    prompt = bangun_prompt_chat(
        "saya lagi sedih dan ingin tidak pedas",
        kandidat,
        preferensi,
        konfigurasi.kebijakan_mood[preferensi.mood],
    )
    assert "few-shot" in prompt.lower()
    assert "Asisten:" in prompt


@pytest.mark.parametrize(
    "pertanyaan_off_topic",
    [
        "Siapa presiden Indonesia saat ini?",
        "Tolong buatkan kode Python untuk sorting angka",
        "Berapa hasil dari 25 dikali 48 ditambah 100?",
        "Apa ibu kota negara Jepang?",
        "Bagaimana ramalan cuaca Jakarta besok?",
        "Berapa harga Bitcoin hari ini?",
        "Siapa pemenang Piala Dunia terakhir?",
        "Tolong buatkan puisi tentang senja di pantai",
        "Terjemahkan kalimat ini ke bahasa Inggris: saya pergi ke sekolah",
        "Obat apa yang ampuh untuk menyembuhkan demam tinggi?",
        "Jelaskan hukum Newton kedua dalam fisika",
        "Rekomendasi film horor terbaru yang seru dong",
    ],
)
def test_chat_menolak_pertanyaan_di_luar_konteks(
    monkeypatch: pytest.MonkeyPatch,
    pertanyaan_off_topic: str,
) -> None:
    monkeypatch.delenv("AI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    klien = TestClient(app)

    respons = klien.post(
        "/chat",
        json={
            "pesan": pertanyaan_off_topic,
            "menu_tersedia": muat_payload_menu(),
        },
    )
    assert respons.status_code == 200
    isi = respons.json()
    assert isi["rekomendasi"] == []
    assert isi["balasan"] == BALASAN_LUAR_KONTEKS
