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
# Danh sách máy đã duyệt lấy theo dữ liệu đang chạy, không theo bản sao lưu: dấu nhận máy đổi mới mỗi lần vào, lấy bản cũ thì mọi máy thành máy lạ mà chỗ vẫn đầy,
# còn máy đã gỡ sau giờ sao lưu lại vào được. Dữ liệu đang chạy hỏng, hoặc không có máy nào của chủ, thì giữ nguyên bản sao lưu.
giu_may() {
  psql -qX -v ON_ERROR_STOP=1 -d "$CSDL" <<SQL || return 1
\copy (select id, bam, bam_cu, ten, tao_luc, greatest(dung_luc, (select max(p.dung_luc) from phien p where p.thiet_bi_id = b.id)) from thiet_bi b) to '$TAM/may.csv' csv
\copy (select thiet_bi_id, nguoi_dung_id, o_may, duyet_luc, pin_sai from thiet_bi_nguoi where o_may is not null) to '$TAM/may-nguoi.csv' csv
SQL
  psql -qX -1 -v ON_ERROR_STOP=1 -d "$MOI" <<SQL
create temp table m1 as select id, bam, bam_cu, ten, tao_luc, dung_luc from thiet_bi limit 0;
create temp table m2 as select thiet_bi_id, nguoi_dung_id, o_may, duyet_luc, pin_sai from thiet_bi_nguoi limit 0;
\copy m1 from '$TAM/may.csv' csv
\copy m2 from '$TAM/may-nguoi.csv' csv
delete from thiet_bi;
-- Bản sao lưu từ trước 1.5.2 chỉ cho 2 chỗ, mà chủ nay có thể đang dùng 7 máy. App khởi động lại sẽ tự đặt đúng ràng buộc này.
alter table thiet_bi_nguoi drop constraint if exists thiet_bi_nguoi_o_may_check, add constraint thiet_bi_nguoi_o_may_check check (o_may between 1 and 7);
insert into thiet_bi (id, bam, bam_cu, ten, tao_luc, dung_luc) select * from m1;
insert into thiet_bi_nguoi (thiet_bi_id, nguoi_dung_id, o_may, duyet_luc, pin_sai) select m2.* from m2 join nguoi_dung n on n.id = m2.nguoi_dung_id where n.hoat_dong;
-- Vai trò lấy theo bản sao lưu: ai nay là chủ mà lúc đó chưa phải thì chỉ giữ 2 máy dùng gần nhất, như SO_MAY trong server/may.ts.
delete from thiet_bi_nguoi k using (
  select d.thiet_bi_id, d.nguoi_dung_id, n.vai_tro, row_number() over (partition by d.nguoi_dung_id order by b.dung_luc desc, b.id) as thu
    from thiet_bi_nguoi d join thiet_bi b on b.id = d.thiet_bi_id join nguoi_dung n on n.id = d.nguoi_dung_id
) x where x.thiet_bi_id = k.thiet_bi_id and x.nguoi_dung_id = k.nguoi_dung_id and x.vai_tro <> 'chu' and x.thu > 2;
do \$\$ begin
  if not exists (select 1 from thiet_bi_nguoi k join nguoi_dung n on n.id = k.nguoi_dung_id where n.vai_tro = 'chu' and k.o_may is not null) then
    raise exception 'không có máy nào của chủ';
  end if;
end \$\$;
SQL
}
if giu_may 2>"$TAM/loi-may"; then MAY_DA_DUYET="Máy đã duyệt được giữ nguyên. Mọi người đăng nhập lại bằng mật khẩu."
else MAY_DA_DUYET="Máy đã duyệt lấy theo bản sao lưu. Ai bị hỏi mã thì chạy van-hanh/duyet-may.sh trên máy chủ để xem mã và gỡ máy cũ."; fi
CU="${CSDL}_truoc_$(date '+%Y%m%d_%H%M%S')"
psql -qX -v ON_ERROR_STOP=1 -v csdl="$CSDL" -v cu="$CU" -v moi="$MOI" <<'SQL'
select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = :'csdl' \g /dev/null
alter database :"csdl" rename to :"cu";
alter database :"moi" rename to :"csdl";
SQL
ghi "phuc_hoi | $(basename "$TEP") | tot | du lieu truoc do: $CU"
echo "Đã phục hồi. Dữ liệu trước đó còn giữ ở cơ sở dữ liệu tên $CU"
echo "$MAY_DA_DUYET"
