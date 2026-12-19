"""Membandingkan beberapa model skor relevansi dengan metrik yang sama.

Skrip ini membangkitkan ulang dataset sintetis v4 dari katalog menu, atribut menu,
dan kebijakan mood di repo, memisahkannya per combo_id (tanpa kebocoran data),
lalu melatih dan mengevaluasi setiap model pada pembagian yang sama.

Jalankan dari folder AI/:

    python scripts/evaluasi_model.py

Hasil dicetak sebagai tabel Markdown dan disimpan ke docs/hasil-evaluasi-model.csv.
"""
from __future__ import annotations

import csv
import random
import sys
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.data import DIREKTORI_DATA, muat_data  # noqa: E402
from app.mesin import hitung_skor  # noqa: E402
from app.model_ml import FITUR_WAJIB, JALUR_MODEL  # noqa: E402

KATALOG = ROOT / "tests" / "fixtures" / "menu.csv"
KELUARAN = ROOT / "docs" / "hasil-evaluasi-model.csv"
SEED = 206
JUMLAH_COMBO_TRAIN, JUMLAH_COMBO_VAL = 53, 11
FITUR_NUMERIK = [f for f in FITUR_WAJIB if f != "mood"]
URUTAN_MOOD = ["biasa", "senang", "capek", "sedih", "stres"]


def baca_katalog() -> tuple[list[tuple[str, int]], list[tuple[str, int]]]:
    lauk, sayur = [], []
    with KATALOG.open("r", encoding="utf-8-sig", newline="") as berkas:
        for baris in csv.DictReader(berkas):
            item = (baris["menu_id"], int(baris["harga_rp"]))
            (lauk if baris["kategori"] == "lauk" else sayur).append(item)
    return lauk, sayur


def bangun_dataset() -> pd.DataFrame:
    """Satu baris per (kombinasi, mood, tingkat pedas, anggaran) yang lolos filter keras."""
    konfigurasi = muat_data(DIREKTORI_DATA)
    atribut, pengaturan = konfigurasi.atribut_menu, konfigurasi.pengaturan
    lauk, sayur = baca_katalog()
    baris = []
    for id_lauk, harga_lauk in lauk:
        for id_sayur, harga_sayur in sayur:
            a_l, a_s = atribut[id_lauk], atribut[id_sayur]
            total = harga_lauk + harga_sayur
            pedas_kombinasi = max(a_l.level_pedas, a_s.level_pedas)
            fitur = (a_s.berkuah, max(a_l.manis, a_s.manis), max(a_l.gorengan, a_s.gorengan))
            for anggaran in pengaturan.anggaran_grid:
                for pedas in pengaturan.pilihan_pedas:
                    if total > anggaran or pedas_kombinasi > pedas:
                        continue
                    for mood in URUTAN_MOOD:
                        skor = hitung_skor(*fitur, pedas_kombinasi, pedas,
                                           konfigurasi.kebijakan_mood[mood], pengaturan)
                        baris.append({
                            "combo_id": f"{id_lauk}-{id_sayur}",
                            "mood": mood,
                            "preferensi_pedas": pedas,
                            "anggaran": anggaran,
                            "pedas_kombinasi": pedas_kombinasi,
                            "sayur_berkuah": fitur[0],
                            "ada_manis": fitur[1],
                            "ada_gorengan": fitur[2],
                            "relevance_score": skor,
                        })
    return pd.DataFrame(baris)


def pisah_per_combo(data: pd.DataFrame) -> dict[str, pd.DataFrame]:
    """Train, validation, dan test memakai combo_id yang saling lepas."""
    combo = list(dict.fromkeys(data["combo_id"]))
    random.Random(SEED).shuffle(combo)
    train = set(combo[:JUMLAH_COMBO_TRAIN])
    val = set(combo[JUMLAH_COMBO_TRAIN:JUMLAH_COMBO_TRAIN + JUMLAH_COMBO_VAL])
    peta = data["combo_id"].map(lambda c: "train" if c in train else "val" if c in val else "test")
    return {nama: data[peta == nama].reset_index(drop=True) for nama in ("train", "val", "test")}


def pra_pengolah() -> ColumnTransformer:
    return ColumnTransformer([
        ("mood", OneHotEncoder(categories=[URUTAN_MOOD], sparse_output=False), ["mood"]),
        ("numeric", "passthrough", FITUR_NUMERIK),
    ])


def buat_model() -> dict[str, object]:
    def dengan(regresor: object) -> Pipeline:
        return Pipeline([("features", pra_pengolah()), ("regressor", regresor)])

    return {
        "Baseline konstan (rata-rata target train)": DummyRegressor(strategy="mean"),
        "Regresi linear": dengan(LinearRegression()),
        "RandomForestRegressor (max_depth=6)": dengan(
            RandomForestRegressor(n_estimators=120, max_depth=6, random_state=SEED, n_jobs=2)),
        "RandomForestRegressor (max_depth=None)": dengan(
            RandomForestRegressor(n_estimators=120, max_depth=None, random_state=SEED, n_jobs=2)),
    }


def ndcg_di_3(data: pd.DataFrame, prediksi: np.ndarray) -> float:
    """Rata-rata NDCG@3 per permintaan (mood, tingkat pedas, anggaran).

    Kandidat diurutkan menurut skor prediksi. Skor yang sama dipecah menurut urutan baris,
    sehingga nilai baseline konstan hanya patokan kasar.
    """
    tabel = data[["mood", "preferensi_pedas", "anggaran", "relevance_score"]].copy()
    tabel["prediksi"] = prediksi
    nilai = []
    bobot = 1.0 / np.log2(np.arange(2, 5))
    for _, grup in tabel.groupby(["mood", "preferensi_pedas", "anggaran"], sort=False):
        k = min(3, len(grup))
        urut = np.argsort(-grup["prediksi"].to_numpy(), kind="stable")[:k]
        dcg = float(np.sum(grup["relevance_score"].to_numpy()[urut] * bobot[:k]))
        ideal = np.sort(grup["relevance_score"].to_numpy())[::-1][:k]
        idcg = float(np.sum(ideal * bobot[:k]))
        nilai.append(dcg / idcg if idcg > 0 else 1.0)
    return float(np.mean(nilai))


@dataclass(frozen=True)
class Hasil:
    nama: str
    mae_val: float
    mae_test: float
    ndcg_val: float
    ndcg_test: float


def evaluasi() -> tuple[list[Hasil], dict[str, object]]:
    data = bangun_dataset()
    bagian = pisah_per_combo(data)
    x = {k: v[list(FITUR_WAJIB)] for k, v in bagian.items()}
    y = {k: v["relevance_score"].to_numpy() for k, v in bagian.items()}
    hasil, terlatih = [], {}
    for nama, model in buat_model().items():
        model.fit(x["train"], y["train"])
        terlatih[nama] = model
        p_val, p_test = model.predict(x["val"]), model.predict(x["test"])
        hasil.append(Hasil(
            nama,
            float(mean_absolute_error(y["val"], p_val)),
            float(mean_absolute_error(y["test"], p_test)),
            ndcg_di_3(bagian["val"], p_val),
            ndcg_di_3(bagian["test"], p_test),
        ))
    info = {"jumlah_baris": {k: len(v) for k, v in bagian.items()},
            "jumlah_combo": {k: v["combo_id"].nunique() for k, v in bagian.items()},
            "model": terlatih, "bagian": bagian, "x": x, "y": y}
    return hasil, info


def pilih_terbaik(hasil: list[Hasil]) -> Hasil:
    """Pemilihan hanya memakai MAE validation. Data test tidak ikut menentukan pilihan."""
    return min(hasil, key=lambda h: h.mae_val)


SUPERSKRIP = str.maketrans("-0123456789", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹")


def format_angka(nilai: float) -> str:
    """Angka sangat kecil ditulis ilmiah (6,06×10⁻¹⁵), selebihnya dua desimal."""
    if nilai != 0 and abs(nilai) < 1e-3:
        mantisa, eksponen = f"{nilai:.2e}".split("e")
        return f"{mantisa.replace('.', ',')}×10{str(int(eksponen)).translate(SUPERSKRIP)}"
    return f"{nilai:.2f}".replace(".", ",")


def tabel_markdown(hasil: list[Hasil], terbaik: Hasil) -> str:
    baris = ["| Model / Konfigurasi | MAE Validation | MAE Test | NDCG@3 Validation | NDCG@3 Test |",
             "|---|---|---|---|---|"]
    for h in hasil:
        nama = f"**{h.nama} (terpilih)**" if h is terbaik else h.nama
        baris.append(f"| {nama} | {format_angka(h.mae_val)} | {format_angka(h.mae_test)} | "
                     f"{h.ndcg_val:.4f} | {h.ndcg_test:.4f} |".replace(".", ","))
    return "\n".join(baris)


def main() -> None:
    hasil, info = evaluasi()
    terbaik = pilih_terbaik(hasil)
    print("Baris   :", info["jumlah_baris"])
    print("Combo   :", info["jumlah_combo"])
    print()
    print(tabel_markdown(hasil, terbaik))
    artefak = joblib.load(JALUR_MODEL)["model"]
    p_kirim = artefak.predict(info["x"]["test"])
    p_ulang = info["model"][terbaik.nama].predict(info["x"]["test"])
    print()
    print(f"MAE test model.joblib bawaan repo : {mean_absolute_error(info['y']['test'], p_kirim):.3e}")
    print(f"Selisih maks prediksi vs model baru: {float(np.max(np.abs(p_kirim - p_ulang))):.3e}")
    KELUARAN.parent.mkdir(parents=True, exist_ok=True)
    with KELUARAN.open("w", encoding="utf-8", newline="") as berkas:
        penulis = csv.writer(berkas)
        penulis.writerow(["model", "mae_validation", "mae_test", "ndcg3_validation", "ndcg3_test", "terpilih"])
        for h in hasil:
            penulis.writerow([h.nama, f"{h.mae_val:.6e}", f"{h.mae_test:.6e}",
                              f"{h.ndcg_val:.6f}", f"{h.ndcg_test:.6f}", "ya" if h is terbaik else "tidak"])
    print(f"\nHasil disimpan ke {KELUARAN.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
