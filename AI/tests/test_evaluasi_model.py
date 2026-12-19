from __future__ import annotations

import sys
from pathlib import Path

import joblib
import numpy as np
import pytest

ROOT = Path(__file__).resolve().parent.parent
for jalur in (ROOT, ROOT / "scripts"):
    if str(jalur) not in sys.path:
        sys.path.insert(0, str(jalur))

import evaluasi_model as ev  # noqa: E402
from app.model_ml import JALUR_MODEL  # noqa: E402


@pytest.fixture(scope="module")
def hasil_evaluasi():
    return ev.evaluasi()


def test_dataset_v4_terbentuk_ulang_dengan_ukuran_yang_didokumentasikan(hasil_evaluasi):
    _, info = hasil_evaluasi
    assert info["jumlah_baris"] == {"train": 3560, "val": 760, "test": 845}
    assert sum(info["jumlah_combo"].values()) == 77


def test_pembagian_per_combo_tidak_saling_bocor(hasil_evaluasi):
    _, info = hasil_evaluasi
    combo = {k: set(v["combo_id"]) for k, v in info["bagian"].items()}
    assert not combo["train"] & combo["val"]
    assert not combo["train"] & combo["test"]
    assert not combo["val"] & combo["test"]


def test_urutan_model_menurut_mae_validation(hasil_evaluasi):
    hasil, _ = hasil_evaluasi
    mae = [h.mae_val for h in hasil]
    assert mae == sorted(mae, reverse=True)
    assert len({h.nama for h in hasil}) == len(hasil) >= 2


def test_model_terpilih_dipilih_dari_mae_validation_dan_ndcg_tertinggi(hasil_evaluasi):
    hasil, _ = hasil_evaluasi
    terbaik = ev.pilih_terbaik(hasil)
    assert terbaik.nama == "RandomForestRegressor (max_depth=None)"
    assert terbaik.ndcg_test == pytest.approx(1.0)
    assert all(terbaik.ndcg_test >= h.ndcg_test for h in hasil)


def test_model_bawaan_repo_sama_dengan_hasil_pelatihan_ulang(hasil_evaluasi):
    hasil, info = hasil_evaluasi
    terbaik = ev.pilih_terbaik(hasil)
    bawaan = joblib.load(JALUR_MODEL)["model"].predict(info["x"]["test"])
    ulang = info["model"][terbaik.nama].predict(info["x"]["test"])
    assert float(np.max(np.abs(bawaan - ulang))) < 1e-6
