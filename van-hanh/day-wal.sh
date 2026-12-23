#!/usr/bin/env bash
# Nén, mã hóa và chép các đoạn nhật ký ghi PostgreSQL vừa đẩy ra. Lịch gọi mỗi phút.
# Mỗi đoạn luôn đủ 16 MB dù lúc vắng khách chỉ có vài dòng, phần còn lại là số 0. Không nén thì đầy ổ sau vài tuần.
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
can_khoa_cong
mkdir -p "$THU_MUC/wal"
shopt -s nullglob
for f in "$WAL"/[0-9A-F]*; do
  TEN="$(basename "$f")"
  [[ "$TEN" == *.tam ]] && continue
  gzip -c "$f" | age -r "$KHOA_CONG" -o "$THU_MUC/wal/$TEN.tam"
  mv "$THU_MUC/wal/$TEN.tam" "$THU_MUC/wal/$TEN.gz.age"
  # Còn chưa ra được ngoài thì giữ bản trong hộp thư đi, phút sau thử lại.
  if day_ngoai "$THU_MUC/wal/$TEN.gz.age" wal || [[ "${CHO_PHEP_KHONG_NGOAI:-0}" == 1 ]]; then rm -f "$f"; fi
done
