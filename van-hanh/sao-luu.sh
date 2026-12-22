#!/usr/bin/env bash
# Sao lưu một lần: xuất toàn bộ cơ sở dữ liệu, mã hóa bằng khóa công khai, cất trên máy và chép ra ngoài.
# Cách dùng: sao-luu.sh [tên lần chạy, ví dụ 08:00]
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
LAN="${1:-tay}"
KQ=hong
trap 'don; [[ $KQ == tot ]] || ghi "sao_luu | $LAN | HONG"' EXIT
can_khoa_cong
CSDL="${PGDATABASE:?Thiếu PGDATABASE}"
mkdir -p "$THU_MUC"
tam
# Giữ một ảnh chụp để số dòng đếm được đúng là số dòng trong bản xuất, dù quầy vẫn đang bán.
coproc GIU { psql -qAtX -d "$CSDL"; }
printf 'begin isolation level repeatable read; select pg_export_snapshot();\n' >&"${GIU[1]}"
read -r ANH <&"${GIU[0]}"
[[ -n "$ANH" ]] || hong "Không chụp được cơ sở dữ liệu"
pg_dump -Fc --snapshot="$ANH" -d "$CSDL" -f "$TAM/du-lieu.dump"
dem_dong "$CSDL" "$ANH" >"$TAM/dem.txt"
printf 'commit;\n\\q\n' >&"${GIU[1]}"
wait "$GIU_PID" 2>/dev/null || true
[[ -s "$TAM/dem.txt" ]] || hong "Không đếm được bảng nào"
TEN="so-quay-$(date '+%Y%m%d-%H%M%S').age"
tar -C "$TAM" -cf - du-lieu.dump dem.txt | age -r "$KHOA_CONG" -o "$TAM/$TEN"
mv "$TAM/$TEN" "$THU_MUC/$TEN"
CO="$(du -h "$THU_MUC/$TEN" | cut -f1)"
if day_ngoai "$THU_MUC/$TEN" ban-sao; then RA=co; else RA=KHONG; noi "CẢNH BÁO: chưa chép được ra ngoài máy ($NGOAI)"; fi
find "$THU_MUC" -maxdepth 1 -name 'so-quay-*.age' -mtime "+$GIU_NGAY" -delete
[[ $RA == co ]] && find "$NGOAI/ban-sao" -maxdepth 1 -name 'so-quay-*.age' -mtime "+$((GIU_NGAY * 3))" -delete
KQ=tot
ghi "sao_luu | $LAN | tot | $TEN | $CO | ngoai: $RA"
echo "$THU_MUC/$TEN"
