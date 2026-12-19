from __future__ import annotations

import csv
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

DIREKTORI_DATA = Path(__file__).resolve().parent.parent / "data"

KOLOM_ATRIBUT = ("menu_id", "nama_menu", "level_pedas", "manis", "berkuah", "gorengan")
KOLOM_KEBIJAKAN = ("mood", "label", "bobot_kuah", "bobot_manis", "bobot_gorengan")


@dataclass(frozen=True)
class AtributMenu:
    menu_id: str
    nama_menu: str
    level_pedas: int
    manis: int
    berkuah: int
    gorengan: int


@dataclass(frozen=True)
class KebijakanMood:
    mood: str
    label: str
    bobot_kuah: float
    bobot_manis: float
    bobot_gorengan: float


@dataclass(frozen=True)
class Pengaturan:
    bobot_mood: float
    bobot_pedas: float
    pilihan_pedas: tuple[int, ...]
    anggaran_grid: tuple[int, ...]


@dataclass(frozen=True)
class KonfigurasiData:
    atribut_menu: dict[str, AtributMenu]
    kebijakan_mood: dict[str, KebijakanMood]
    pengaturan: Pengaturan


def _baca_csv(jalur: Path, kolom_wajib: tuple[str, ...]) -> list[dict[str, str]]:
    if not jalur.is_file():
        raise FileNotFoundError(f"Berkas data tidak ditemukan: {jalur}")
    # Semua CSV dataset v4 memakai BOM dan CRLF sehingga wajib dibuka dengan utf-8-sig.
    with jalur.open("r", encoding="utf-8-sig", newline="") as berkas:
        pembaca = csv.DictReader(berkas)
        if pembaca.fieldnames is None:
            raise ValueError(f"Berkas CSV kosong: {jalur}")
        kolom_kurang = [k for k in kolom_wajib if k not in pembaca.fieldnames]
        if kolom_kurang:
            raise ValueError(f"Kolom wajib hilang di {jalur.name}: {', '.join(kolom_kurang)}")
        return list(pembaca)


def _urai_int_atribut(nilai: str | None, nama_kolom: str, menu_id: str) -> int:
    if nilai is None or nilai.strip() == "":
        raise ValueError(f"Atribut {nama_kolom} untuk {menu_id} kosong.")
    try:
        hasil = int(nilai)
    except ValueError as galat:
        raise ValueError(f"Atribut {nama_kolom} untuk {menu_id} harus bilangan bulat.") from galat
    return hasil


def _urai_float_nonnegatif(nilai: str | None, nama_kolom: str, mood: str) -> float:
    if nilai is None or nilai.strip() == "":
        raise ValueError(f"Bobot {nama_kolom} untuk mood {mood} kosong.")
    try:
        hasil = float(nilai)
    except ValueError as galat:
        raise ValueError(f"Bobot {nama_kolom} untuk mood {mood} harus angka.") from galat
    if not math.isfinite(hasil) or hasil < 0:
        raise ValueError(f"Bobot {nama_kolom} untuk mood {mood} harus angka nonnegatif.")
    return hasil


def _angka_nyata(nilai: Any) -> bool:
    return isinstance(nilai, (int, float)) and not isinstance(nilai, bool)


def _bilangan_bulat_nyata(nilai: Any) -> bool:
    return isinstance(nilai, int) and not isinstance(nilai, bool)


def _muat_atribut_menu(jalur: Path) -> dict[str, AtributMenu]:
    baris_csv = _baca_csv(jalur, KOLOM_ATRIBUT)
    if not baris_csv:
        raise ValueError("Data atribut_menu.csv tidak boleh kosong.")

    atribut: dict[str, AtributMenu] = {}
    for baris in baris_csv:
        menu_id = (baris.get("menu_id") or "").strip()
        if not menu_id:
            raise ValueError("Terdapat menu_id kosong di atribut_menu.csv.")
        if menu_id in atribut:
            raise ValueError(f"Menu ID duplikat di atribut_menu.csv: {menu_id}")

        level_pedas = _urai_int_atribut(baris.get("level_pedas"), "level_pedas", menu_id)
        if level_pedas not in (0, 1, 2):
            raise ValueError(f"Atribut level_pedas tidak valid untuk {menu_id}: {level_pedas}")

        nilai_biner: dict[str, int] = {}
        for kolom in ("manis", "berkuah", "gorengan"):
            nilai = _urai_int_atribut(baris.get(kolom), kolom, menu_id)
            if nilai not in (0, 1):
                raise ValueError(f"Atribut {kolom} tidak valid untuk {menu_id}: {nilai}")
            nilai_biner[kolom] = nilai

        atribut[menu_id] = AtributMenu(
            menu_id=menu_id,
            nama_menu=(baris.get("nama_menu") or "").strip(),
            level_pedas=level_pedas,
            manis=nilai_biner["manis"],
            berkuah=nilai_biner["berkuah"],
            gorengan=nilai_biner["gorengan"],
        )

    return atribut


def _muat_kebijakan_mood(jalur: Path) -> dict[str, KebijakanMood]:
    baris_csv = _baca_csv(jalur, KOLOM_KEBIJAKAN)
    if not baris_csv:
        raise ValueError("Data kebijakan_mood.csv tidak boleh kosong.")

    kebijakan: dict[str, KebijakanMood] = {}
    for baris in baris_csv:
        mood = (baris.get("mood") or "").strip()
        if not mood:
            raise ValueError("Terdapat nilai mood kosong di kebijakan_mood.csv.")
        if mood in kebijakan:
            raise ValueError(f"Mood duplikat di kebijakan_mood.csv: {mood}")

        kebijakan[mood] = KebijakanMood(
            mood=mood,
            label=(baris.get("label") or mood).strip(),
            bobot_kuah=_urai_float_nonnegatif(baris.get("bobot_kuah"), "bobot_kuah", mood),
            bobot_manis=_urai_float_nonnegatif(baris.get("bobot_manis"), "bobot_manis", mood),
            bobot_gorengan=_urai_float_nonnegatif(
                baris.get("bobot_gorengan"), "bobot_gorengan", mood
            ),
        )

    return kebijakan


def _muat_pengaturan(jalur: Path) -> Pengaturan:
    if not jalur.is_file():
        raise FileNotFoundError(f"Berkas pengaturan tidak ditemukan: {jalur}")
    try:
        mentah = json.loads(jalur.read_text(encoding="utf-8"))
    except json.JSONDecodeError as galat:
        raise ValueError(f"Format JSON settings.json tidak valid: {galat}") from galat

    if not isinstance(mentah, dict):
        raise ValueError("Isi settings.json harus berupa objek JSON.")

    pilihan_pedas = mentah.get("pilihan_pedas")
    if (
        not isinstance(pilihan_pedas, list)
        or not all(_bilangan_bulat_nyata(x) for x in pilihan_pedas)
        or pilihan_pedas != [0, 1, 2]
    ):
        raise ValueError("Skala pilihan_pedas di settings.json harus [0, 1, 2].")

    anggaran_grid = mentah.get("anggaran_grid")
    if (
        not isinstance(anggaran_grid, list)
        or not anggaran_grid
        or any(not _bilangan_bulat_nyata(x) or x <= 0 for x in anggaran_grid)
    ):
        raise ValueError("Grid anggaran di settings.json harus bilangan bulat positif.")
    if len(anggaran_grid) != len(set(anggaran_grid)):
        raise ValueError("Grid anggaran di settings.json mengandung nilai duplikat.")

    bobot_mood_mentah = mentah.get("bobot_mood")
    bobot_pedas_mentah = mentah.get("bobot_pedas")
    if not _angka_nyata(bobot_mood_mentah) or not _angka_nyata(bobot_pedas_mentah):
        raise ValueError("bobot_mood dan bobot_pedas di settings.json harus berupa angka.")

    bobot_mood = float(bobot_mood_mentah)
    bobot_pedas = float(bobot_pedas_mentah)
    if (
        not math.isfinite(bobot_mood)
        or not math.isfinite(bobot_pedas)
        or bobot_mood < 0
        or bobot_pedas < 0
        or abs((bobot_mood + bobot_pedas) - 100.0) > 1e-9
    ):
        raise ValueError("Jumlah bobot_mood dan bobot_pedas di settings.json harus 100.")

    return Pengaturan(
        bobot_mood=bobot_mood,
        bobot_pedas=bobot_pedas,
        pilihan_pedas=tuple(pilihan_pedas),
        anggaran_grid=tuple(anggaran_grid),
    )


def muat_data(direktori: Path = DIREKTORI_DATA) -> KonfigurasiData:
    atribut_menu = _muat_atribut_menu(direktori / "atribut_menu.csv")
    kebijakan_mood = _muat_kebijakan_mood(direktori / "kebijakan_mood.csv")
    pengaturan = _muat_pengaturan(direktori / "settings.json")
    return KonfigurasiData(
        atribut_menu=atribut_menu,
        kebijakan_mood=kebijakan_mood,
        pengaturan=pengaturan,
    )
