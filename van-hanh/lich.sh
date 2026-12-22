#!/usr/bin/env bash
# Lịch sao lưu: 8:00, 10:00, 12:00, 15:30, 20:00 giờ Việt Nam. Chạy mãi trong hộp "saoluu".
# Xem đồng hồ mỗi nửa phút thay vì ngủ tới giờ, nên máy ngủ rồi thức dậy vẫn chạy bù lần gần nhất và ghi rõ lần bị sót.
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
GIO="${GIO_SAO_LUU:-08:00 10:00 12:00 15:30 20:00}"
DA="$THU_MUC/.da-chay"
mkdir -p "$DA"
O_DAY="$(cd "$(dirname "$0")" && pwd)"

mot_luot() {
  local ngay gio g chua=() cuoi
  ngay="${GIA_NGAY:-$(date +%Y-%m-%d)}"
  gio="${GIA_GIO:-$(date +%H:%M)}"
  for g in $GIO; do
    [[ "$g" > "$gio" ]] && continue
    [[ -e "$DA/$ngay-$g" ]] || chua+=("$g")
  done
  if ((${#chua[@]})); then
    cuoi="${chua[${#chua[@]} - 1]}"
    for g in "${chua[@]}"; do
      [[ "$g" == "$cuoi" ]] || { ghi "sao_luu | $g | SOT | may tat hoac ngu luc do"; touch "$DA/$ngay-$g"; }
    done
    if "$O_DAY/sao-luu.sh" "$cuoi" >/dev/null; then touch "$DA/$ngay-$cuoi"; else sleep "${CHO_LOI:-60}"; fi
  fi
  "$O_DAY/day-wal.sh" || ghi "day_wal | HONG"
  # Bản nền: chưa có bản nào trong 7 ngày thì chụp.
  [[ -n "$(find "$THU_MUC/nen" -name 'nen-*.age' -mtime -7 2>/dev/null | head -1)" ]] || "$O_DAY/sao-luu-nen.sh" >/dev/null || true
  find "$DA" -type f -mtime +10 -delete
}
if [[ "${1:-}" == mot-luot ]]; then mot_luot; exit; fi
ghi "lich | bat dau | $GIO"
while true; do mot_luot || true; sleep 30; done
