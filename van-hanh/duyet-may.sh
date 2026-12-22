#!/usr/bin/env bash
# Chủ cửa hàng không đọc được mã trong app hay Zalo: chạy lệnh này ngay trên máy chủ để xem mã hoặc gỡ máy cũ.
set -euo pipefail
# Docker Desktop trên Mac không phải lúc nào cũng có sẵn trong PATH (cửa sổ không mở từ Terminal, lịch tự chạy).
command -v docker >/dev/null 2>&1 || export PATH="$PATH:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"
cd "$(dirname "$0")/.."
if [[ -t 0 ]]; then docker compose exec app node --import tsx server/duyet-may.ts
else docker compose exec -T app node --import tsx server/duyet-may.ts; fi
