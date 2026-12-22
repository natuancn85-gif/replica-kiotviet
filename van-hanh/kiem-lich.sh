#!/usr/bin/env bash
# Kiểm nhật ký 7 ngày liền trước hôm nay: đủ mọi lần theo lịch, không lần nào hỏng, bản nào cũng đã ra ngoài máy.
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
GIO="${GIO_SAO_LUU:-08:00 10:00 12:00 15:30 20:00}"
THIEU=0
for i in $(seq "${SO_NGAY:-7}" -1 1); do
  N="$(date -d "$i day ago" +%Y-%m-%d)"
  for g in $GIO; do
    if grep -q "^${N}T.* | sao_luu | $g | tot | .* | ngoai: co$" "$NHAT_KY"; then continue; fi
    echo "Thiếu: $N lúc $g"
    THIEU=$((THIEU + 1))
  done
done
((THIEU == 0)) || hong "$THIEU lần chưa đạt"
echo "Đủ mọi lần sao lưu trong ${SO_NGAY:-7} ngày, bản nào cũng có ở ngoài máy."
