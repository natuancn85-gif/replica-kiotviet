#!/usr/bin/env bash
# Bản nền cho phục hồi tới từng phút: chụp cả máy PostgreSQL, mã hóa, cất hai nơi. Lịch chạy mỗi tuần một lần.
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
KQ=hong
trap 'don; [[ $KQ == tot ]] || ghi "sao_luu_nen | HONG"' EXIT
can_khoa_cong
mkdir -p "$THU_MUC/nen"
tam
pg_basebackup -D "$TAM/nen" -Ft -X none --checkpoint=fast >&2
TEN="nen-$(date '+%Y%m%d-%H%M%S').age"
tar -C "$TAM/nen" -cf - . | age -r "$KHOA_CONG" -o "$TAM/$TEN"
mv "$TAM/$TEN" "$THU_MUC/nen/$TEN"
if day_ngoai "$THU_MUC/nen/$TEN" nen; then RA=co; else RA=KHONG; fi
find "$THU_MUC/nen" -maxdepth 1 -name 'nen-*.age' -mtime "+$GIU_NEN" -delete
find "$THU_MUC/wal" -maxdepth 1 -name '*.age' -mtime "+$((GIU_NEN + 1))" -delete 2>/dev/null || true
KQ=tot
ghi "sao_luu_nen | tot | $TEN | ngoai: $RA"
echo "$THU_MUC/nen/$TEN"
