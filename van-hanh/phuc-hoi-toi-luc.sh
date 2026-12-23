#!/usr/bin/env bash
# Phục hồi tới một thời điểm: dựng một máy PostgreSQL riêng từ bản nền và nhật ký ghi, dừng đúng giờ đã chọn, rồi xuất ra một bản sao lưu thường.
# Không đụng dữ liệu đang chạy. Sau đó dùng phuc-hoi.sh với tệp vừa xuất nếu muốn thay.
# Cách dùng: KHOA_CONG=... KHOA_RIENG=... phuc-hoi-toi-luc.sh "2026-12-22 15:04:00"
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
can_khoa_rieng
can_khoa_cong
LUC="${1:?Thiếu thời điểm, ví dụ \"2026-12-22 15:04:00\" theo giờ Việt Nam}"
SO="$(date -d "$LUC" '+%Y%m%d-%H%M%S')" || hong "Thời điểm không đọc được: $LUC"
CSDL="${PGDATABASE:?Thiếu PGDATABASE}"
MAY="$(pg_config --bindir 2>/dev/null || true)"
[[ -x "$MAY/pg_ctl" ]] || MAY="$(find /usr/lib/postgresql -maxdepth 2 -name bin | sort | tail -1)"
NEN=""
for f in "$THU_MUC"/nen/nen-*.age; do
  T="$(basename "$f" .age)"
  [[ -e "$f" && "${T#nen-}" < "$SO" ]] && NEN="$f"
done
[[ -n "$NEN" ]] || hong "Không có bản nền nào trước $LUC"
tam
trap '"$MAY/pg_ctl" -D "$TAM/dl" -m immediate stop >/dev/null 2>&1 || true; don' EXIT
mkdir -m 700 "$TAM/dl" "$TAM/o"
age -d -i "$KHOA_RIENG" "$NEN" | tar -C "$TAM" -xf -
tar -C "$TAM/dl" -xf "$TAM/base.tar"
# PostgreSQL gọi lay-wal.sh để mở từng đoạn khi cần, nên không phải bung hàng nghìn đoạn ra ổ cùng lúc.
KHOA_RIENG="$(realpath "$KHOA_RIENG")"
KHO_WAL="$(realpath "$THU_MUC")/wal"
export KHOA_RIENG KHO_WAL
khong_toi() { tail -20 "$TAM/nhat-ky" >&2; hong "Không phục hồi được tới $LUC. Có đoạn nhật ký ghi bị thiếu hoặc bị hỏng"; }
cat >"$TAM/dl/postgresql.auto.conf" <<CONF
restore_command = '"$(cd "$(dirname "$0")" && pwd)/lay-wal.sh" "%f" "%p"'
recovery_target_time = '$LUC Asia/Ho_Chi_Minh'
recovery_target_action = 'promote'
archive_mode = off
CONF
printf 'local all all trust\n' >"$TAM/dl/pg_hba.conf"
touch "$TAM/dl/recovery.signal"
[[ -f "$TAM/dl/postgresql.conf" ]] || : >"$TAM/dl/postgresql.conf"
"$MAY/pg_ctl" -D "$TAM/dl" -w -t 600 -l "$TAM/nhat-ky" -o "-c hba_file='$TAM/dl/pg_hba.conf' -c ident_file='' -c listen_addresses='' -c unix_socket_directories='$TAM/o' -c port=5499 -c ssl=off" start >/dev/null || khong_toi
export PGHOST="$TAM/o" PGPORT=5499
unset PGPASSWORD
# Chỉ xuất bản sao khi máy tạm đã đọc hết nhật ký, nếu không bản đó thiếu phần mới nhất. Gặp đoạn hỏng giữa chừng thì máy tạm tự tắt: báo ngay.
# Đọc bảy ngày nhật ký mất khoảng bốn phút trên máy rảnh, máy bận thì lâu hơn nhiều, nên để hạn dài.
HAN=$((SECONDS + ${DOI_DOC:-21600}))
until [[ "$(psql -qAtX -d "$CSDL" -c 'select pg_is_in_recovery()' 2>/dev/null)" == f ]]; do
  "$MAY/pg_ctl" -D "$TAM/dl" status >/dev/null || khong_toi
  ((SECONDS < HAN)) || hong "Quá ${DOI_DOC:-21600} giây mà chưa đọc hết nhật ký ghi tới $LUC, nên không xuất bản nào. Chạy lại với DOI_DOC lớn hơn (tính bằng giây)"
  sleep 0.5
done
GIU_NGOAI="$NGOAI"
NGOAI=/khong-chep THU_MUC="$THU_MUC/toi-luc" NHAT_KY="$NHAT_KY" "$(dirname "$0")/sao-luu.sh" "toi luc $LUC" 2>/dev/null
NGOAI="$GIU_NGOAI"
