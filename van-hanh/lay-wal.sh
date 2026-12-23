#!/usr/bin/env bash
# PostgreSQL gọi lệnh này lúc phục hồi tới từng phút: mở đúng một đoạn nhật ký ghi. $1 là tên đoạn, $2 là nơi cần đặt.
# Không có đoạn đó thì trả mã lỗi, PostgreSQL hiểu là đã hết nhật ký. Đoạn cất trước bản 1.5.3 chưa nén, tên không có .gz.
set -euo pipefail
f="$KHO_WAL/$1"
if [[ -f "$f.gz.age" ]]; then
  age -d -i "$KHOA_RIENG" "$f.gz.age" | gzip -dc >"$2"
elif [[ -f "$f.age" ]]; then
  age -d -i "$KHOA_RIENG" -o "$2" "$f.age"
else
  exit 1
fi
