#!/usr/bin/env bash
# Nâng cấp sổ mà không mất dữ liệu: sổ thật được cất nguyên, bản mới chỉ đổi trên một bản chép, so từng dòng xong mới dùng bản chép đó.
# Từ "giu" tới "chot" hoặc "tra", cơ sở dữ liệu mang tên thật không tồn tại, nên app nào lỡ mở lên cũng không ghi được đơn nào vào sổ sắp bỏ.
# van-hanh/cap-nhat.sh gọi lệnh này, bình thường không phải tự gõ.
#   kiem-du-lieu.sh giu          cất sổ thật thành <tên>_ban_giu, chép ra <tên>_dang_nang để nâng cấp
#   kiem-du-lieu.sh so [cột...]  so hai bản; "bang.cot" là cột bản mới khai là cố ý đổi. Mất hay sai thì thoát với mã 3
#   kiem-du-lieu.sh chot         lấy bản đã nâng cấp làm sổ thật
#   kiem-du-lieu.sh tra          lấy bản đã cất làm sổ thật; bản nâng cấp hỏng đổi tên để người hỗ trợ xem
#   kiem-du-lieu.sh bo           xóa bản đã cất, khi sổ thật đã có
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
CSDL="${PGDATABASE:?Thiếu PGDATABASE}"
GIU="${CSDL}_ban_giu"
MOI="${CSDL}_dang_nang"
export PGDATABASE=postgres
hoi() { psql -qAtX -v ON_ERROR_STOP=1 -d "$@"; }
co() { [[ "$(hoi postgres -c "select count(*) from pg_database where datname = '$1'")" == 1 ]]; }
du_hai() { if ! co "$GIU" || ! co "$MOI"; then hong "Không có đủ bản đã cất và bản đã nâng cấp để $1"; fi; }
xoa() { hoi postgres -c "drop database if exists \"$1\" with (force)" 2>/dev/null; }

giu() {
  local dau=$SECONDS
  co "$CSDL" || hong "Không thấy sổ $CSDL. Lần cập nhật trước còn dở, chạy van-hanh/cap-nhat.sh"
  xoa "$GIU"
  xoa "$MOI"
  # Đổi tên chỉ được khi không ai đang mở sổ. Đúng lúc đang sao lưu thì đợi.
  until hoi postgres -c "alter database \"$CSDL\" rename to \"$GIU\"" 2>"$TAM/loi"; do
    grep -q 'being accessed' "$TAM/loi" || { cat "$TAM/loi" >&2; hong "Không cất được sổ trước khi cập nhật"; }
    ((SECONDS - dau < ${CHO_SO:-90})) || hong "Đợi $((SECONDS - dau)) giây mà sổ vẫn có chương trình khác đang mở"
    sleep 1
  done
  # Chép thẳng tệp của sổ: nhanh và đúng từng byte.
  hoi postgres -c "create database \"$MOI\" template \"$GIU\" strategy file_copy" || hong "Không chép được sổ, có thể ổ đĩa sắp đầy"
}
# Đổi tên trong một giao dịch: mất điện lúc nào cũng chỉ có hoặc như trước, hoặc xong hẳn.
doi_ten() {
  hoi postgres -1 <<SQL
select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('$GIU', '$MOI') \g /dev/null
$1
SQL
}
chot() {
  du_hai "dùng"
  doi_ten "alter database \"$MOI\" rename to \"$CSDL\";"
}
tra() {
  local hu
  if co "$CSDL"; then echo "Sổ đang ở đúng chỗ, không phải trả"; return 0; fi
  co "$GIU" || hong "Không thấy bản sổ đã cất"
  hu="${CSDL}_hong_$(date "+%Y%m%d_%H%M%S")_$$"
  if co "$MOI"; then
    # Chỉ giữ sổ hỏng của lần gần nhất, để ổ đĩa không đầy dần.
    hoi postgres -c "select format('drop database %I;', datname) from pg_database where datname like '${CSDL}\_hong\_%'" >"$TAM/hong-cu.sql"
    hoi postgres -f "$TAM/hong-cu.sql"
    doi_ten "alter database \"$MOI\" rename to \"$hu\"; alter database \"$GIU\" rename to \"$CSDL\";"
    echo "Đã trả sổ về đúng như trước khi cập nhật. Sổ bị hỏng còn giữ ở cơ sở dữ liệu tên $hu"
  else
    doi_ten "alter database \"$GIU\" rename to \"$CSDL\";"
    echo "Đã trả sổ về đúng như trước khi cập nhật."
  fi
  ghi "tra_so | tot"
}
bo() { co "$CSDL" || hong "Chưa có sổ thật nên không xóa bản đã cất"; xoa "$GIU"; }

# Mọi cột của mọi bảng, dạng bang.cot.
cot() {
  hoi "$1" -c "select c.relname || '.' || a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped" | LC_ALL=C sort
}
# Mỗi dòng của mỗi bảng thành "tên bảng, dấu của nội dung". Câu lệnh luôn dựng theo cột của bản giữ, nên cột bản mới thêm vào không bị coi là khác.
dau_dong() { hoi "$1" -f "$TAM/dau.sql" | LC_ALL=C sort; }
bo_dem() { hoi "$1" -c "select sequencename || ' ' || coalesce(last_value, 0) from pg_sequences where schemaname = 'public'"; }
# Mỗi dòng: khóa, số, tên, cách nhau bằng dấu tab. Những con số chủ cửa hàng nhìn hằng ngày. Bản mới thêm dòng vào sổ mà làm lệch tiền thì so từng dòng không thấy, chỗ này thấy.
con_so() {
  hoi "$1" <<'SQL'
with q as (select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0) as ton from phieu_quy)
select x.stt || E'\t' || translate(trim(to_char(x.so, 'FM999,999,999,999,999,990.9999'), '.'), ',.', '.,') || E'\t' || x.ten from (values
  (1, 'Số hóa đơn', (select count(*) from chung_tu where loai = 'HD')::numeric),
  (2, 'Tổng tiền hóa đơn', (select coalesce(sum(tong), 0) from chung_tu where loai = 'HD' and trang_thai not in ('tam', 'huy'))),
  (3, 'Số chứng từ các loại', (select count(*) from chung_tu)),
  (4, 'Số khách hàng', (select count(*) from doi_tac where loai = 'khach')),
  (5, 'Khách đang nợ', (select coalesce(sum(no), 0) from doi_tac where loai = 'khach')),
  (6, 'Đang nợ nhà cung cấp', (select coalesce(sum(no), 0) from doi_tac where loai = 'ncc')),
  (7, 'Số mặt hàng', (select count(*) from hang_hoa)),
  (8, 'Giá trị hàng tồn', (select coalesce(sum(gia_tri), 0) from ton_kho)),
  (9, 'Tiền trong các quỹ', (select ton from q)),
  (10, 'Số người dùng', (select count(*) from nguoi_dung))
) x (stt, ten, so)
union all
select c.id || E'\t' || coalesce(sum(k.so_luong), 0)::float8 || E'\tTồn kho ' || regexp_replace(c.ten, '\s+', ' ', 'g') from chi_nhanh c left join ton_kho k on k.chi_nhanh_id = c.id group by c.id, c.ten
SQL
}

so() {
  local khai=" $* " c b n ten truoc sau loi=0 tong bang
  du_hai "so"
  cot "$GIU" >"$TAM/cot-cu"
  cot "$MOI" >"$TAM/cot-moi"
  [[ -s "$TAM/cot-cu" ]] || hong "Bản giữ không có bảng nào"
  echo "KIỂM MẤT DỮ LIỆU $(date '+%H:%M %d/%m/%Y')"
  LC_ALL=C comm -23 "$TAM/cot-cu" "$TAM/cot-moi" >"$TAM/cot-mat"
  while read -r b; do
    loi=1
    echo "  MẤT cả bảng $b"
  done < <(LC_ALL=C comm -23 <(cut -d. -f1 "$TAM/cot-cu" | uniq) <(cut -d. -f1 "$TAM/cot-moi" | uniq) | tee "$TAM/bang-mat")
  while read -r c; do
    grep -qx "${c%%.*}" "$TAM/bang-mat" && continue
    [[ "$khai" == *" $c "* ]] && continue
    loi=1
    echo "  MẤT cột $c"
  done <"$TAM/cot-mat"
  # Cột không so được từng dòng: cột đã mất (báo ở trên rồi) và cột bản mới khai là cố ý đổi.
  hoi "$GIU" -v "bo=$khai $(tr '\n' ' ' <"$TAM/cot-mat")" -v "mat=$(tr '\n' ' ' <"$TAM/bang-mat")" >"$TAM/dau.sql" <<'SQL'
select format('select %L || md5(row(%s)::text) from public.%I;', c.relname || ' ',
    string_agg(quote_ident(a.attname), ',' order by a.attnum) filter (where c.relname || '.' || a.attname <> all (string_to_array(:'bo', ' '))), c.relname)
  from pg_attribute a join pg_class c on c.oid = a.attrelid
 where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and c.relname <> all (string_to_array(:'mat', ' '))
 group by c.relname order by c.relname;
SQL
  dau_dong "$GIU" >"$TAM/dong-cu"
  dau_dong "$MOI" >"$TAM/dong-moi"
  while read -r n b; do
    loi=1
    echo "  Bảng $b: $n dòng cũ bị mất hoặc bị sửa (trước có $(grep -c "^$b " "$TAM/dong-cu") dòng, sau có $(grep -c "^$b " "$TAM/dong-moi" || true) dòng)"
  done < <(LC_ALL=C comm -23 "$TAM/dong-cu" "$TAM/dong-moi" | cut -d' ' -f1 | uniq -c)
  con_so "$GIU" >"$TAM/so-cu"
  con_so "$MOI" >"$TAM/so-moi" || { : >"$TAM/so-moi"; }
  # Bộ đếm số thứ tự lùi lại thì dòng ghi sau này trùng số với dòng cũ.
  bo_dem "$GIU" >"$TAM/dem-cu"
  bo_dem "$MOI" >"$TAM/dem-moi"
  while read -r b n; do
    c="$(awk -v b="$b" '$1 == b { print $2 }' "$TAM/dem-moi")"
    [[ -n "$c" ]] && ((c >= n)) && continue
    [[ -z "$c" ]] && grep -qx "${b%%.*}" "$TAM/bang-mat" && continue
    loi=1
    echo "  Bộ đếm số thứ tự $b bị lùi: trước $n, sau ${c:-không còn}"
  done <"$TAM/dem-cu"
  while IFS=$'\t' read -r c truoc ten; do
    sau="$(awk -F'\t' -v k="$c" '$1 == k { print $2 }' "$TAM/so-moi")"
    if [[ "$truoc" == "$sau" ]]; then echo "  $ten: $truoc, không đổi"
    else loi=1; echo "  $ten: LỆCH, trước $truoc, sau ${sau:-không đọc được}"; fi
  done <"$TAM/so-cu"
  tong="$(wc -l <"$TAM/dong-cu" | tr -d ' ')"
  bang="$(cut -d. -f1 "$TAM/cot-cu" | uniq | wc -l | tr -d ' ')"
  [[ -z "${khai// /}" ]] || echo "  Bản mới khai là cố ý đổi, nên không so từng dòng ở: $*"
  if ((loi)); then
    ghi "kiem_du_lieu | HONG"
    echo "KẾT QUẢ: CÓ DỮ LIỆU BỊ MẤT HOẶC BỊ SỬA"
    exit 3
  fi
  ghi "kiem_du_lieu | tot | $bang bang | $tong dong"
  echo "KẾT QUẢ: KHÔNG MẤT DỮ LIỆU. $tong dòng của $bang bảng còn nguyên, thêm $(($(wc -l <"$TAM/dong-moi") - tong)) dòng mới."
}

tam
case "${1:-}" in
  giu) giu ;;
  so) shift; so "$@" ;;
  chot) chot ;;
  tra) tra ;;
  bo) bo ;;
  *) hong "Cách dùng: kiem-du-lieu.sh giu | so | chot | tra | bo" ;;
esac
