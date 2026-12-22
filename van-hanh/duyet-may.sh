#!/usr/bin/env bash
# Chủ cửa hàng không đọc được mã trong app hay Zalo: chạy lệnh này ngay trên máy chủ để xem mã hoặc gỡ máy cũ.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -t 0 ]]; then docker compose exec app node --import tsx server/duyet-may.ts
else docker compose exec -T app node --import tsx server/duyet-may.ts; fi
