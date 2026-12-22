#!/usr/bin/env bash
# Phần dùng chung của các lệnh sao lưu, phục hồi. Các lệnh này chạy trong hộp "saoluu" (hoặc máy có sẵn PostgreSQL 16 và age).
set -euo pipefail
export TZ=Asia/Ho_Chi_Minh
THU_MUC="${THU_MUC:-/sao-luu}"     # bản sao nằm trên máy chủ
NGOAI="${NGOAI:-/ngoai}"           # ổ ngoài, thư mục mạng hoặc thư mục đồng bộ đám mây
WAL="${WAL:-/wal}"                 # nhật ký ghi liên tục PostgreSQL đẩy ra
NHAT_KY="${NHAT_KY:-$THU_MUC/nhat-ky.txt}"
GIU_NGAY="${GIU_NGAY:-30}"         # giữ bản sao lưu thường bao nhiêu ngày
GIU_NEN="${GIU_NEN:-15}"           # giữ bản nền và nhật ký ghi bao nhiêu ngày
LUU=(moi)                          # đường dẫn cần dọn khi thoát

noi() { printf '%s\n' "$*" >&2; }
ghi() { printf '%s | %s\n' "$(date '+%Y-%m-%dT%H:%M:%S')" "$*" >>"$NHAT_KY"; }
hong() { noi "LỖI: $*"; exit 1; }
bam() { sha256sum "$1" | cut -d' ' -f1; }
# Chỗ làm tạm, tự xóa khi thoát kể cả khi lỗi, để không sót dữ liệu chưa mã hóa trên ổ.
tam() {
  local t
  t="$(mktemp -d "${TMPDIR:-/tmp}/so-quay.XXXXXX")"
  LUU+=("$t")
  # shellcheck disable=SC2034 # các lệnh nạp tệp này đều dùng TAM
  TAM="$t"
}
don() { local x; for x in "${LUU[@]:1}"; do rm -rf "$x"; done; }
trap don EXIT
can_khoa_cong() { [[ "${KHOA_CONG:-}" == age1* ]] || hong "Thiếu KHOA_CONG (chuỗi bắt đầu bằng age1). Bản sao lưu không được phép ghi ra khi chưa mã hóa."; }
can_khoa_rieng() { [[ -r "${KHOA_RIENG:-}" ]] || hong "Không đọc được tệp khóa phục hồi. Đặt KHOA_RIENG=đường dẫn tới tệp khoa-phuc-hoi.txt"; }

# Chép ra ngoài rồi đọc lại so băm: ổ ngoài đầy hay đứt giữa chừng là biết ngay.
day_ngoai() {
  local tep="$1" con="$2"
  [[ -d "$NGOAI" && -w "$NGOAI" ]] || return 1
  mkdir -p "$NGOAI/$con"
  cp "$tep" "$NGOAI/$con/.dang-chep" && [[ "$(bam "$tep")" == "$(bam "$NGOAI/$con/.dang-chep")" ]] && mv "$NGOAI/$con/.dang-chep" "$NGOAI/$con/$(basename "$tep")"
}
dem_dong() {
  # Số dòng của từng bảng, theo đúng thứ tự tên. $1 là tên cơ sở dữ liệu, $2 là mã ảnh chụp (có thể trống).
  local dau="begin isolation level repeatable read;"
  [[ -n "${2:-}" ]] && dau="$dau set transaction snapshot '$2';"
  psql -qAtX -v ON_ERROR_STOP=1 -d "$1" <<SQL
$dau
select format('select %L || '' '' || count(*) || '' '' || coalesce(md5(string_agg(md5(t::text), '''' order by md5(t::text))), ''-'') from %I.%I t;', table_name, table_schema, table_name)
  from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name \gexec
commit;
SQL
}
