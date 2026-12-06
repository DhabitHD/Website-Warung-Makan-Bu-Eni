#!/usr/bin/env bash
# Menguji API terhadap PostgreSQL 16 sungguhan di Docker (container bersih).
#   npm run uji:api   (dari folder Backend/)
set -euo pipefail

cd "$(dirname "$0")/.."
NAMA="warung-api-uji-$$"
PORT_DB=55460
TOKEN="uji-token-minimal-16-karakter"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker tidak ditemukan." >&2
  exit 2
fi

bersihkan() { docker rm -f "$NAMA" >/dev/null 2>&1 || true; }
trap bersihkan EXIT

# PG_NETWORK=host dipakai bila jaringan bridge Docker tidak tersedia. Dalam mode
# host, PostgreSQL memakai port 5432 di mesin (pastikan tidak ada PostgreSQL lain).
if [ "${PG_NETWORK:-bridge}" = "host" ]; then
  # Mode host memakai port mesin; ubah lewat PG_HOST_PORT bila 5432 terpakai
  # (mis. oleh database pengembangan).
  PORT_DB="${PG_HOST_PORT:-5432}"
  docker run -d --name "$NAMA" --network host -e POSTGRES_PASSWORD=uji -e POSTGRES_DB=warung \
    postgres:16-alpine -p "$PORT_DB" >/dev/null
else
  docker run -d --name "$NAMA" -e POSTGRES_PASSWORD=uji -e POSTGRES_DB=warung \
    -p "$PORT_DB:5432" postgres:16-alpine >/dev/null
fi

siap=0
for _ in $(seq 1 90); do
  if [ "$(docker logs "$NAMA" 2>&1 | grep -c 'ready to accept connections')" -ge 2 ]; then
    siap=1; break
  fi
  sleep 1
done
if [ "$siap" -ne 1 ]; then
  echo "PostgreSQL tidak siap." >&2; exit 1
fi

export DATABASE_URL="postgres://postgres:uji@localhost:$PORT_DB/warung"
export PEMILIK_TOKEN="$TOKEN"
export CORS_ORIGIN="http://localhost:5173"
export PEMILIK_USERNAME="pemilik-uji"
export PEMILIK_PASSWORD_HASH="$(node -e "console.log(require('bcryptjs').hashSync('sandi-uji', 4))")"
export JWT_RAHASIA="rahasia-uji-32-karakter-panjang-untuk-tanda-tangan"

npx tsx scripts/migrasi.ts --seed
node --import tsx --test test/api.test.ts test/unit.test.ts
