from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

JALUR_MODEL = Path(__file__).resolve().parent.parent / "model" / "model.joblib"
FITUR_WAJIB = (
    "mood",
    "preferensi_pedas",
    "pedas_kombinasi",
    "sayur_berkuah",
    "ada_manis",
    "ada_gorengan",
)


@dataclass(frozen=True)
class ModelRekomendasi:
    pipeline: Any
    fitur: tuple[str, ...]
    config_hash: str

    def prediksi_skor(self, baris_fitur: Sequence[dict[str, Any]]) -> list[float]:
        if not baris_fitur:
            return []
        tabel = pd.DataFrame(baris_fitur)[list(self.fitur)]
        prediksi = self.pipeline.predict(tabel)
        return [round(float(nilai), 6) for nilai in prediksi]


def muat_model(jalur: Path = JALUR_MODEL) -> ModelRekomendasi:
    if not jalur.is_file():
        raise FileNotFoundError(f"Berkas model ML tidak ditemukan: {jalur}")

    artefak = joblib.load(jalur)
    if not isinstance(artefak, dict):
        raise ValueError("Format artefak model.joblib tidak valid.")

    pipeline = artefak.get("model")
    fitur = artefak.get("features")
    config_hash = artefak.get("config_hash")

    if pipeline is None or not hasattr(pipeline, "predict"):
        raise ValueError("Artefak model.joblib tidak memiliki objek model yang dapat memprediksi.")
    if not isinstance(fitur, (list, tuple)) or tuple(fitur) != FITUR_WAJIB:
        raise ValueError(f"Urutan fitur model tidak sesuai: {fitur}")
    if not isinstance(config_hash, str) or not config_hash:
        raise ValueError("Artefak model.joblib tidak memiliki config_hash yang valid.")

    # Inferensi batch kecil (<100 baris) lebih cepat dan aman secara thread dengan n_jobs=1.
    langkah = getattr(pipeline, "named_steps", None)
    if isinstance(langkah, dict) and "regressor" in langkah:
        regressor = langkah["regressor"]
        if hasattr(regressor, "n_jobs"):
            regressor.n_jobs = 1

    return ModelRekomendasi(
        pipeline=pipeline,
        fitur=tuple(fitur),
        config_hash=config_hash,
    )
