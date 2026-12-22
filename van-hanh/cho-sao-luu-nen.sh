#!/usr/bin/env bash
# Chạy một lần lúc tạo cơ sở dữ liệu: cho hộp sao lưu (mạng trong, có mật khẩu) chụp bản nền.
set -euo pipefail
echo "host replication all all scram-sha-256" >>"$PGDATA/pg_hba.conf"
