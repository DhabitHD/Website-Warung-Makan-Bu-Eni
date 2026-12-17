from __future__ import annotations

from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, StrictInt, create_model


class MenuTersedia(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1)
    nama: str = Field(..., min_length=1)
    kategori: Literal["lauk", "sayur"]
    harga: StrictInt = Field(..., ge=0)


class PermintaanRekomendasi(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mood: str = Field(..., min_length=1)
    tingkat_pedas: StrictInt = Field(..., ge=0, le=2)
    anggaran: StrictInt = Field(
        ...,
        gt=0,
        validation_alias=AliasChoices("anggaran", "anggaran_rp"),
    )
    menu_tersedia: list[MenuTersedia]
    jumlah_paket: StrictInt = Field(default=3, ge=1, le=5)


def buat_skema_permintaan(daftar_mood: tuple[str, ...]) -> type[PermintaanRekomendasi]:
    if not daftar_mood:
        raise ValueError("Daftar mood untuk skema permintaan tidak boleh kosong.")
    tipe_mood = Literal.__getitem__(daftar_mood)
    return create_model(
        "PermintaanRekomendasi",
        __base__=PermintaanRekomendasi,
        mood=(tipe_mood, ...),
    )


class ItemRekomendasi(BaseModel):
    menu_id: str
    jumlah: int


class PaketRekomendasi(BaseModel):
    items: list[ItemRekomendasi]
    sumber_model: Literal["fine-tune", "llm", "aturan"] = "fine-tune"
    alasan: str


class ResponsRekomendasi(BaseModel):
    items: list[ItemRekomendasi]
    sumber_model: Literal["fine-tune", "llm", "aturan"] = "fine-tune"
    alasan: str
    rekomendasi: list[PaketRekomendasi] = Field(default_factory=list)


class ResponsKesehatan(BaseModel):
    status: Literal["ok"] = "ok"


class PermintaanChat(BaseModel):
    model_config = ConfigDict(extra="ignore")

    pesan: str = Field(..., min_length=1, max_length=500)
    menu_tersedia: list[MenuTersedia]
    jumlah_paket: StrictInt = Field(default=3, ge=1, le=5)


class PreferensiTerdeteksi(BaseModel):
    mood: str
    tingkat_pedas: int
    anggaran: int


class ResponsChat(BaseModel):
    balasan: str
    sumber_model: Literal["fine-tune", "llm", "aturan"] = "fine-tune"
    preferensi: PreferensiTerdeteksi
    rekomendasi: list[PaketRekomendasi] = Field(default_factory=list)
