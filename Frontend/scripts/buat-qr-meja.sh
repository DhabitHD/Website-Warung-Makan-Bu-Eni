#!/usr/bin/env bash
# Membuat QR meja untuk simulasi pemesanan.
#
#   ./scripts/buat-qr-meja.sh                                  # localhost, meja A01–A10
#   ./scripts/buat-qr-meja.sh https://warung.example.com       # URL demo, meja A01–A10
#   ./scripts/buat-qr-meja.sh https://warung.example.com A01 A05
#
# Hasil: public/qr-meja/<meja>.svg + public/qr-meja/index.html (lembar cetak).
# Membutuhkan `qrencode` (paket qrencode di Linux/macOS).
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="$DIR/../public/qr-meja"

if ! command -v qrencode >/dev/null 2>&1; then
  echo "qrencode tidak ditemukan. Pasang dulu: sudo apt install qrencode" >&2
  exit 1
fi

BASE="${1:-http://localhost:5173}"
shift || true
if [ "$#" -eq 0 ]; then
  set -- A01 A02 A03 A04 A05 A06 A07 A08 A09 A10
fi

mkdir -p "$OUT"

for MEJA in "$@"; do
  URL="${BASE%/}/menu?table=${MEJA}"
  qrencode -t SVG -m 2 -s 8 -o "$OUT/${MEJA}.svg" "$URL"
  echo "${MEJA} -> ${URL}"
done

{
  cat <<'HTML'
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>QR Meja — Warung Makan Bu Eni</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; color: #1f2937; }
    h1 { font-size: 1.25rem; margin-bottom: .25rem; }
    p { margin-top: 0; color: #6b7280; font-size: .875rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1.5rem; margin-top: 1.5rem; }
    figure { margin: 0; padding: 1rem; border: 1px solid #e5e7eb; border-radius: .75rem; text-align: center; break-inside: avoid; }
    img { width: 100%; max-width: 220px; height: auto; }
    figcaption { font-weight: 600; margin-top: .5rem; }
    code { font-size: .7rem; color: #6b7280; word-break: break-all; }
    @media print { body { margin: 0; } figure { border-color: #d1d5db; } }
  </style>
</head>
<body>
  <h1>QR Meja — Warung Makan Bu Eni</h1>
  <p>Cetak halaman ini, lalu tempel satu QR di setiap meja. Hasil pindai membuka katalog dengan nomor meja terisi otomatis.</p>
  <div class="grid">
HTML
  for MEJA in "$@"; do
    URL="${BASE%/}/menu?table=${MEJA}"
    printf '    <figure>\n      <img src="%s.svg" alt="QR meja %s">\n      <figcaption>Meja %s</figcaption>\n      <code>%s</code>\n    </figure>\n' "$MEJA" "$MEJA" "$MEJA" "$URL"
  done
  cat <<'HTML'
  </div>
</body>
</html>
HTML
} > "$OUT/index.html"

echo "Lembar cetak: $OUT/index.html"
