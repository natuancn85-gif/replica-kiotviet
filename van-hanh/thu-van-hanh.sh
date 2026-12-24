#!/usr/bin/env bash
# Thử thật các lệnh sao lưu trên một máy PostgreSQL tạm: sao lưu, thử phục hồi, làm hỏng một byte, phục hồi thật, phục hồi tới từng phút, lịch.
# Chạy trên GitHub mỗi lần đổi mã. Trên máy mình: van-hanh/thu-van-hanh.sh (không chạy bằng root, cần PostgreSQL 16, age, Node).
set -euo pipefail
cd "$(dirname "$0")/.."
GOC="$PWD"
LAM="$(mktemp -d)"
MAY="$(find /usr/lib/postgresql -maxdepth 2 -name bin | sort | tail -1)"
export PATH="$MAY:$PATH" TZ=Asia/Ho_Chi_Minh
export THU_MUC="$LAM/sao-luu" NGOAI="$LAM/ngoai" WAL="$LAM/wal" TMPDIR="$LAM/tam" PGHOST="$LAM/o" PGPORT=5488 PGDATABASE=so_quay PGUSER=chu_may
mkdir -p "$THU_MUC" "$NGOAI" "$WAL" "$TMPDIR" "$PGHOST"
trap 'pg_ctl -D "$LAM/dl" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$LAM"' EXIT
buoc() { printf '\n== %s\n' "$*"; }
sai() { echo "KHÔNG ĐẠT: $*"; exit 1; }
sql() { psql -qAtX -v ON_ERROR_STOP=1 -c "$1"; }
# Sang đoạn nhật ký mới rồi đợi đúng đoạn vừa đóng chép xong. Thấy có tệp bất kỳ thì chưa đủ: đó có thể là đoạn cũ, đoạn mới còn đang chép.
dong_doan() {
  local doan
  doan="$(sql "select pg_walfile_name(pg_switch_wal())")"
  for _ in $(seq 60); do [[ -f "$WAL/$doan" ]] && return; sleep 0.5; done
  sai "đoạn nhật ký $doan không được chép ra"
}

buoc "Dựng máy cơ sở dữ liệu tạm, nạp dữ liệu mẫu bằng chính app"
initdb -D "$LAM/dl" -U chu_may --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
cat >>"$LAM/dl/postgresql.conf" <<CONF
listen_addresses = '127.0.0.1'
port = $PGPORT
unix_socket_directories = '$PGHOST'
archive_mode = on
archive_timeout = 300
archive_command = 'cp "%p" "$WAL/%f.tam" && mv "$WAL/%f.tam" "$WAL/%f"'
CONF
pg_ctl -D "$LAM/dl" -w -l "$LAM/nhat-ky" start >/dev/null
createdb so_quay
DATABASE_URL="postgres://chu_may@127.0.0.1:$PGPORT/so_quay" npx tsx server/du-lieu-mau.ts
HD="$(sql "select count(*) from chung_tu")"
((HD > 0)) || sai "dữ liệu mẫu rỗng"
age-keygen -o "$LAM/khoa.txt" 2>/dev/null
KHOA_CONG="$(age-keygen -y "$LAM/khoa.txt")"
export KHOA_CONG KHOA_RIENG="$LAM/khoa.txt"

buoc "3.10 Không có khóa thì không chịu sao lưu"
if KHOA_CONG='' van-hanh/sao-luu.sh thu 2>/dev/null; then sai "sao lưu không mã hóa vẫn chạy"; fi

buoc "3.17 Sao lưu rồi thử phục hồi, khớp từng dòng"
BAN="$(van-hanh/sao-luu.sh 08:00)"
[[ -f "$NGOAI/ban-sao/$(basename "$BAN")" ]] || sai "không có bản ngoài máy"
van-hanh/thu-phuc-hoi.sh "$BAN"

buoc "3.10 Bản sao lưu không đọc được nếu thiếu khóa, không lộ chữ nào"
[[ "$(head -c 21 "$BAN")" == age-encryption.org/v1 ]] || sai "bản sao lưu không phải tệp mã hóa"
if grep -aq 'chung_tu\|PGDMP\|argon2' "$BAN"; then sai "bản sao lưu lộ chữ bên trong"; fi
age-keygen -o "$LAM/khoa-la.txt" 2>/dev/null
if KHOA_RIENG="$LAM/khoa-la.txt" van-hanh/thu-phuc-hoi.sh "$BAN" 2>/dev/null; then sai "khóa lạ mở được bản sao lưu"; fi

buoc "3.17 Làm hỏng một byte ở giữa thì lệnh báo lỗi"
cp "$BAN" "$LAM/hong.age"
VT=$(($(stat -c %s "$BAN") / 2))
B="$(od -An -tu1 -j "$VT" -N 1 "$BAN" | tr -d ' ')"
# shellcheck disable=SC2059 # chuỗi định dạng chính là byte cần ghi
printf "\\x$(printf %02x $((B ^ 1)))" | dd of="$LAM/hong.age" bs=1 seek="$VT" conv=notrunc status=none
cmp -s "$BAN" "$LAM/hong.age" && sai "chưa làm hỏng được tệp thử"
if van-hanh/thu-phuc-hoi.sh "$LAM/hong.age" 2>"$LAM/loi"; then sai "bản hỏng vẫn báo tốt"; fi
grep -q 'bị hỏng' "$LAM/loi" || sai "không nói rõ là bản hỏng"
[[ -z "$(find "$TMPDIR" -name 'so-quay.*')" ]] || sai "còn sót tệp chưa mã hóa ở thư mục tạm"
[[ "$(psql -qAtX -d postgres -c "select count(*) from pg_database where datname like 'thu_phuc_hoi%'")" == 0 ]] || sai "còn sót cơ sở dữ liệu tạm"

buoc "Kiểm mất dữ liệu khi cập nhật: bản mới chỉ thêm thì đạt; mất hay sửa một dòng, một cột, một đồng là báo"
kdl() { van-hanh/kiem-du-lieu.sh "$@"; }
# Mỗi lần thử: giữ sổ, làm điều một bản mới có thể làm, xem lệnh so nói gì, rồi trả sổ về như cũ.
thu_doi() { # $1: 0 là phải đạt, 3 là phải báo mất; $2: câu phải có trong kết quả; $3: lệnh SQL; $4: cột khai cố ý đổi
  local ma=0
  kdl giu
  PGDATABASE=so_quay_dang_nang sql "$3" >/dev/null
  kdl so ${4:+"$4"} >"$LAM/kq" 2>&1 || ma=$?
  if [[ $ma != "$1" ]] || ! grep -q "$2" "$LAM/kq"; then cat "$LAM/kq"; sai "kiểm mất dữ liệu trả mã $ma, cần $1 và câu '$2', khi: $3"; fi
  kdl tra >/dev/null
}
sql "update chi_nhanh set ten = 'Kho | phụ' where ten = 'Chi nhánh Ngoại thành'" # tên lạ không được làm báo nhầm
TRUOC="$(sql "select count(*) from the_kho") $(sql "select sum(no) from doi_tac")"
thu_doi 0 'KHÔNG MẤT DỮ LIỆU' "select 1"
# Phần lẻ viết sau dấu phẩy: viết sau dấu chấm thì nhìn như lớn gấp nghìn lần.
thu_doi 0 'Giá trị hàng tồn: [0-9.]*,[0-9]*, không đổi' "select 1"
thu_doi 0 'thêm 1 dòng mới' "alter table hang_hoa add column cot_moi text not null default 'x'; create table bang_moi (a int); insert into bang_moi values (1); insert into nhom_hang (ten) values ('Nhóm mới')"
thu_doi 3 'Bảng nhom_hang: 1 dòng' "alter table hang_hoa disable trigger all; update hang_hoa set nhom_id = null; delete from nhom_hang where id = (select min(id::text)::uuid from nhom_hang)"
thu_doi 3 'Bảng hang_hoa: 1 dòng' "alter table hang_hoa disable trigger all; update hang_hoa set ten = ten || ' ' where id = (select min(id::text)::uuid from hang_hoa)"
thu_doi 3 'Khách đang nợ: LỆCH' "alter table doi_tac disable trigger all; update doi_tac set no = no + 1 where id = (select min(id::text)::uuid from doi_tac where loai = 'khach')"
thu_doi 3 'MẤT cột hang_hoa.mo_ta' "alter table hang_hoa drop column mo_ta cascade"
thu_doi 3 'MẤT cả bảng the_kho' "drop table the_kho cascade"
# Khai cố ý đổi thì cho qua đúng cột đó, nhưng tiền và số dòng vẫn phải khớp.
thu_doi 0 'cố ý đổi' "alter table hang_hoa disable trigger all; update hang_hoa set mo_ta = 'đã viết lại'" hang_hoa.mo_ta
thu_doi 3 'Bảng hang_hoa' "alter table hang_hoa disable trigger all; update hang_hoa set mo_ta = 'x', ten = 'x'" hang_hoa.mo_ta
thu_doi 3 'Khách đang nợ: LỆCH' "alter table doi_tac disable trigger all; update doi_tac set no = no + 1 where loai = 'khach'" doi_tac.no
[[ "$(sql "select count(*) from the_kho") $(sql "select sum(no) from doi_tac")" == "$TRUOC" ]] || sai "trả sổ về mà không như trước"
csdl() { psql -qAtX -d postgres -c "select string_agg(regexp_replace(datname, '_hong_.*', '_hong'), ' ' order by datname) from pg_database where datname like 'so_quay%'"; }
[[ "$(csdl)" == 'so_quay so_quay_hong' ]] || sai "phải còn đúng sổ thật và một sổ hỏng gần nhất, đang có: $(csdl)"
# Bộ đếm số thứ tự lùi lại thì dòng sau này trùng số.
thu_doi 3 'Bộ đếm số thứ tự' "select setval(pg_get_serial_sequence('nhat_ky', 'stt'), 1)"
# Đang có người mở sổ thì đợi, quá hạn thì báo chứ không chép thiếu.
psql -qAtX -c "select pg_sleep(12)" >/dev/null &
sleep 1
if CHO_SO=2 kdl giu 2>"$LAM/loi"; then sai "có người đang mở sổ mà vẫn chép"; fi
grep -q 'đang mở' "$LAM/loi" || sai "không nói rõ vì sao chưa chép được sổ"
wait
[[ "$(csdl)" == 'so_quay so_quay_hong' ]] || sai "chưa cất được sổ mà đã đổi tên"
kdl giu
# Giữa lúc nâng cấp thì không app nào mở được sổ để ghi, và không bỏ được bản đã cất.
if sql "select 1" 2>/dev/null; then sai "đang nâng cấp mà app vẫn mở được sổ"; fi
if kdl bo 2>/dev/null || kdl giu 2>/dev/null; then sai "đang nâng cấp dở mà đụng được vào bản đã cất"; fi
kdl so
kdl chot
grep -q 'không phải trả' <<<"$(kdl tra)" || sai "sổ mới đã dùng mà lệnh trả vẫn đổi"
kdl bo
[[ "$(csdl)" == 'so_quay so_quay_hong' ]] || sai "còn sót bản đã cất: $(csdl)"
if kdl so 2>/dev/null || kdl chot 2>/dev/null; then sai "không có bản đã cất mà vẫn báo đạt"; fi
psql -qAtX -d postgres -c "select format('drop database %I;', datname) from pg_database where datname like 'so_quay_hong_%'" | psql -qX -d postgres

buoc "3.13 Phục hồi tới từng phút: bán thêm, nhớ giờ, rồi phá dữ liệu"
van-hanh/sao-luu-nen.sh >/dev/null
# Lệnh cập nhật chép cả sổ ra bản giữ rồi bỏ đi: phải không làm hỏng việc dựng lại tới từng phút.
van-hanh/kiem-du-lieu.sh giu && van-hanh/kiem-du-lieu.sh chot && van-hanh/kiem-du-lieu.sh bo
sql "insert into nhom_hang (ten) values ('Trước lúc hỏng')"
sleep 2
LUC="$(date '+%Y-%m-%d %H:%M:%S')"
sleep 2
sql "delete from nhom_hang where ten = 'Trước lúc hỏng'; insert into nhom_hang (ten) values ('Sau lúc hỏng')"
dong_doan
# Đoạn đầu cất theo kiểu cũ chưa nén: máy cập nhật từ bản trước vẫn phải phục hồi được.
CU="$(find "$WAL" -type f -name '[0-9A-F]*' ! -name '*.*' | sort | head -1)"
mkdir -p "$THU_MUC/wal"
age -r "$KHOA_CONG" -o "$THU_MUC/wal/$(basename "$CU").age" "$CU" && rm "$CU"
sql "insert into nhom_hang (ten) values ('Sau nữa')"
sleep 2
LUC2="$(date '+%Y-%m-%d %H:%M:%S')"
sleep 2
sql "insert into nhom_hang (ten) values ('Sau cùng')"
dong_doan # tách riêng: gộp một lệnh thì lần ghi này rơi sang đoạn sau, chưa cất
van-hanh/day-wal.sh
NHE="$(find "$THU_MUC/wal" -name '*.gz.age' -printf '%s\n' | sort -n | head -1)"
((NHE < 1048576)) || sai "đoạn nhật ký gần trống mà nén xong vẫn nặng $NHE byte"
[[ -n "$(ls "$NGOAI/wal")" ]] || sai "nhật ký ghi chưa ra ngoài máy"
[[ -z "$(ls "$WAL")" ]] || sai "nhật ký ghi còn kẹt trong máy"
DAU=$SECONDS
TOI="$(van-hanh/phuc-hoi-toi-luc.sh "$LUC")"
echo "Dựng lại tới $LUC mất $((SECONDS - DAU)) giây"
van-hanh/thu-phuc-hoi.sh "$TOI"
[[ -z "$(find "$TMPDIR" -name 'so-quay.*')" ]] || sai "còn sót máy tạm sau khi phục hồi tới từng phút"

buoc "3.13 Đoạn nhật ký cần tới bị hỏng một byte: báo lỗi ngay, không ra bản thiếu"
cp -R "$THU_MUC" "$LAM/kho-hong"
rm -rf "$LAM/kho-hong/toi-luc"
HONG="$(find "$LAM/kho-hong/wal" -name '*.gz.age' ! -name '*.backup.*' | sort | tail -1)"
printf 'X' | dd of="$HONG" bs=1 seek=$(($(stat -c %s "$HONG") / 2)) conv=notrunc status=none
cmp -s "$HONG" "$THU_MUC/wal/$(basename "$HONG")" && sai "chưa làm hỏng được đoạn thử"
DAU2=$SECONDS
if THU_MUC="$LAM/kho-hong" van-hanh/phuc-hoi-toi-luc.sh "$LUC2" 2>"$LAM/loi"; then sai "đoạn hỏng mà vẫn báo phục hồi được"; fi
grep -q 'bị thiếu hoặc bị hỏng' "$LAM/loi" || sai "không nói rõ đoạn nhật ký bị hỏng"
((SECONDS - DAU2 < 60)) || sai "đợi quá lâu mới báo lỗi"
[[ -z "$(find "$LAM/kho-hong/toi-luc" -name '*.age' 2>/dev/null)" ]] || sai "đoạn hỏng mà vẫn ra tệp"
rm -rf "$LAM/kho-hong"

buoc "3.13 Máy tạm mở nhật ký chậm: đợi đọc hết rồi mới xuất; quá hạn thì báo lỗi, không ra bản thiếu"
DAU3=$SECONDS
cp -R van-hanh "$LAM/van-hanh-cham"
sed -i '2i sleep 3' "$LAM/van-hanh-cham/lay-wal.sh"
if DOI_DOC=1 "$LAM/van-hanh-cham/phuc-hoi-toi-luc.sh" "$LUC2" >"$LAM/ra" 2>"$LAM/loi"; then sai "chưa đọc hết nhật ký mà vẫn báo phục hồi được"; fi
grep -q 'chưa đọc hết nhật ký' "$LAM/loi" || sai "không nói rõ là chưa đọc hết nhật ký"
[[ ! -s "$LAM/ra" ]] || sai "chưa đọc hết nhật ký mà vẫn ra tệp"
CHAM="$("$LAM/van-hanh-cham/phuc-hoi-toi-luc.sh" "$LUC2")"
age -d -i "$KHOA_RIENG" "$CHAM" | tar -xOf - du-lieu.dump | pg_restore -a -t nhom_hang -f "$LAM/nhom.sql"
grep -q 'Sau nữa' "$LAM/nhom.sql" || sai "mở nhật ký chậm thì ra bản thiếu phần mới nhất"
if grep -q 'Sau cùng' "$LAM/nhom.sql"; then sai "bản dựng lại đi quá thời điểm đã chọn"; fi
rm -rf "$LAM/van-hanh-cham"
DAU=$((DAU + SECONDS - DAU3)) # bước cố ý làm chậm, không tính vào thời gian phục hồi

buoc "Phục hồi thật bằng bản vừa dựng, dữ liệu cũ được giữ lại"
if van-hanh/phuc-hoi.sh "$TOI" 2>/dev/null; then sai "phục hồi thật mà không bắt xác nhận"; fi
van-hanh/phuc-hoi.sh "$TOI" DONG-Y
[[ "$(sql "select string_agg(ten, ',') from nhom_hang where ten like '%lúc hỏng'")" == 'Trước lúc hỏng' ]] || sai "không về đúng thời điểm"
[[ "$(sql "select count(*) from chung_tu")" == "$HD" ]] || sai "thiếu chứng từ"
[[ "$(psql -qAtX -d postgres -c "select count(*) from pg_database where datname like 'so_quay_truoc_%'")" == 1 ]] || sai "dữ liệu trước đó không được giữ"

buoc "Phục hồi thật: máy đã duyệt theo dữ liệu đang chạy, máy đã gỡ không sống lại; không giữ được thì báo cách làm"
may() { sql "insert into thiet_bi (bam, ten) values ('$1', '$1'); insert into thiet_bi_nguoi (thiet_bi_id, nguoi_dung_id, o_may) select b.id, n.id, $3 from thiet_bi b, nguoi_dung n where b.bam = '$1' and n.ten_dang_nhap = '$2'"; }
may cua-chu chu 1
may da-go thungan 1
cho_may() { sql "alter table thiet_bi_nguoi drop constraint thiet_bi_nguoi_o_may_check, add constraint thiet_bi_nguoi_o_may_check check (o_may between 1 and $1)"; }
cho_may 2 # bản sao lưu từ trước 1.5.2
BAN="$(van-hanh/sao-luu.sh may)"
cho_may 7
sql "update thiet_bi set bam = 'cua-chu-moi', bam_cu = 'cua-chu' where bam = 'cua-chu'; delete from thiet_bi where bam = 'da-go'"
may chu-bay chu 7
# Người đang có 3 máy mà bản sao lưu ghi là thu ngân: phục hồi xong chỉ còn 2 máy dùng gần nhất.
for o in 1 2 3; do may "tn$o" thungan "$o"; done
sql "update thiet_bi set dung_luc = now() - interval '1 day' where bam = 'tn2'"
sleep 1
grep -q 'được giữ nguyên' <<<"$(van-hanh/phuc-hoi.sh "$BAN" DONG-Y)" || sai "không giữ được máy đã duyệt"
[[ "$(sql "select string_agg(bam || o_may, ',' order by bam) from thiet_bi b join thiet_bi_nguoi k on k.thiet_bi_id = b.id")" == 'chu-bay7,cua-chu-moi1,tn11,tn33' ]] || sai "danh sách máy sau phục hồi không đúng"
sql "delete from thiet_bi"
sleep 1
grep -q 'duyet-may.sh' <<<"$(van-hanh/phuc-hoi.sh "$BAN" DONG-Y)" || sai "không nhắc cách làm khi máy lấy theo bản sao lưu"
[[ "$(sql "select count(*) from thiet_bi_nguoi where o_may is not null")" == 2 ]] || sai "không giữ danh sách máy của bản sao lưu"

buoc "Dọn bản nền và nhật ký ghi quá hạn ở cả hai nơi, bản còn hạn thì giữ"
for d in "$THU_MUC" "$NGOAI"; do
  touch -d '20 days ago' "$d/nen/nen-20200101-000000.age" "$d/wal/0000000100000000000000AA.gz.age" "$d/wal/0000000100000000000000AB.age"
  touch -d '10 days ago' "$d/nen/nen-20200102-000000.age" "$d/wal/0000000100000000000000AC.gz.age"
done
NGOAI=/khong-co van-hanh/sao-luu-nen.sh >/dev/null
[[ -e "$NGOAI/wal/0000000100000000000000AA.gz.age" ]] || sai "chưa chép được ra ngoài mà đã dọn bản ngoài"
van-hanh/sao-luu-nen.sh >/dev/null
for d in "$THU_MUC" "$NGOAI"; do
  [[ -z "$(find "$d/nen" "$d/wal" -mtime +16)" ]] || sai "còn bản quá hạn trong $d"
  [[ -e "$d/nen/nen-20200102-000000.age" && -e "$d/wal/0000000100000000000000AC.gz.age" ]] || sai "xóa nhầm bản còn hạn trong $d"
  rm "$d/nen/nen-20200102-000000.age" "$d/wal/0000000100000000000000AC.gz.age"
done

buoc "3.9 Thời gian phục hồi và lượng dữ liệu mất tối đa"
RTO=$((SECONDS - DAU))
echo "Phục hồi xong trong $RTO giây (mục tiêu dưới 3.600). Nhật ký ghi đẩy ra chậm nhất 5 phút cộng 1 phút chép (mục tiêu dưới 15 phút)."
((RTO < 3600)) || sai "phục hồi quá lâu"
[[ "$(sql "select setting from pg_settings where name = 'archive_timeout'")" == 300 ]] || sai "nhật ký ghi đẩy ra chậm hơn 5 phút"

buoc "3.19 Lịch chạy đúng 5 giờ, chạy bù khi máy ngủ, và ghi rõ lần sót"
rm -rf "$THU_MUC/.da-chay" "$THU_MUC/nhat-ky.txt"
for g in 07:59 08:00 08:01 10:00 12:00 15:29 15:30 20:00 20:01; do GIA_NGAY=2026-01-05 GIA_GIO=$g van-hanh/lich.sh mot-luot; done
[[ "$(grep -c '| sao_luu | .* | tot |' "$THU_MUC/nhat-ky.txt")" == 5 ]] || sai "một ngày phải có đúng 5 bản"
[[ "$(grep -o '| sao_luu | [0-9:]*' "$THU_MUC/nhat-ky.txt" | cut -d' ' -f4 | tr '\n' ' ')" == '08:00 10:00 12:00 15:30 20:00 ' ]] || sai "sai giờ"
GIA_NGAY=2026-01-06 GIA_GIO=13:00 van-hanh/lich.sh mot-luot
[[ "$(grep -c SOT "$THU_MUC/nhat-ky.txt")" == 2 ]] || sai "không ghi lần sót"

buoc "3.19 Lệnh kiểm nhật ký 7 ngày: đủ thì đạt, sót một lần thì báo"
: >"$THU_MUC/nhat-ky.txt"
for i in 7 6 5 4 3 2 1; do for g in 08:00 10:00 12:00 15:30 20:00; do
  echo "$(date -d "$i day ago" +%Y-%m-%d)T$g:05 | sao_luu | $g | tot | so-quay.age | 1M | ngoai: co" >>"$THU_MUC/nhat-ky.txt"
done; done
van-hanh/kiem-lich.sh
sed -i 15d "$THU_MUC/nhat-ky.txt"
if van-hanh/kiem-lich.sh >/dev/null 2>&1; then sai "sót một lần mà vẫn báo đủ"; fi

echo
echo "ĐẠT: mọi lệnh sao lưu, phục hồi chạy đúng. Thư mục mã: $GOC"
