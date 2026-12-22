#!/usr/bin/env bash
# Phục hồi thật từ một bản sao lưu. Dữ liệu đang có không bị xóa mà đổi tên thành <tên>_truoc_<giờ>.
# Phải tắt app trước (docker compose stop app). Cách dùng: KHOA_RIENG=... phuc-hoi.sh <tệp .age> DONG-Y
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
can_khoa_rieng
TEP="${1:?Thiếu tên tệp sao lưu}"
[[ "${2:-}" == DONG-Y ]] || hong "Lệnh này thay dữ liệu đang chạy bằng bản sao lưu. Chắc chắn thì thêm chữ DONG-Y ở cuối."
CSDL="${PGDATABASE:?Thiếu PGDATABASE}"
export PGDATABASE=postgres
tam
age -d -i "$KHOA_RIENG" -o "$TAM/goi.tar" "$TEP" || hong "Bản sao lưu bị hỏng hoặc không đúng khóa"
tar -C "$TAM" -xf "$TAM/goi.tar"
MOI="${CSDL}_moi_$$"
createdb "$MOI"
pg_restore --no-owner --exit-on-error -d "$MOI" "$TAM/du-lieu.dump" || { dropdb "$MOI"; hong "Không nạp được, dữ liệu đang chạy vẫn nguyên"; }
dem_dong "$MOI" >"$TAM/dem-lai.txt"
diff "$TAM/dem.txt" "$TAM/dem-lai.txt" >&2 || { dropdb "$MOI"; hong "Bản phục hồi thiếu dòng, dữ liệu đang chạy vẫn nguyên"; }
# Bản vừa nạp chưa có số liệu thống kê, để vậy thì báo cáo chạy rất chậm trong những phút đầu.
psql -qX -d "$MOI" -c analyze
CU="${CSDL}_truoc_$(date '+%Y%m%d_%H%M%S')"
psql -qX -v ON_ERROR_STOP=1 -v csdl="$CSDL" -v cu="$CU" -v moi="$MOI" <<'SQL'
select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = :'csdl' \g /dev/null
alter database :"csdl" rename to :"cu";
alter database :"moi" rename to :"csdl";
SQL
ghi "phuc_hoi | $(basename "$TEP") | tot | du lieu truoc do: $CU"
echo "Đã phục hồi. Dữ liệu trước đó còn giữ ở cơ sở dữ liệu tên $CU"
