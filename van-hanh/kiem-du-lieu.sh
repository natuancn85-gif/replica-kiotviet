#!/usr/bin/env bash
# Kiểm mất dữ liệu quanh một lần cập nhật: giữ nguyên một bản sổ trước khi đổi, rồi so từng dòng, từng con số với sổ sau khi đổi.
# Chỉ đúng khi app đang tắt, vì lúc đó không ai ghi thêm. van-hanh/cap-nhat.sh gọi lệnh này, bình thường không phải tự gõ.
#   kiem-du-lieu.sh giu          chép sổ đang có thành bản giữ
#   kiem-du-lieu.sh so [cột...]  so bản giữ với sổ đang có; "bang.cot" là cột bản mới khai là cố ý đổi. Mất hay sai thì thoát với mã 3
#   kiem-du-lieu.sh tra          đưa bản giữ về làm sổ chính, sổ đang có đổi tên để người hỗ trợ xem
#   kiem-du-lieu.sh bo           xóa bản giữ khi không cần nữa
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
CSDL="${PGDATABASE:?Thiếu PGDATABASE}"
GIU="${CSDL}_ban_giu"
export PGDATABASE=postgres
hoi() { psql -qAtX -v ON_ERROR_STOP=1 -d "$@"; }
co_giu() { [[ "$(hoi postgres -c "select 1 from pg_database where datname = '$GIU'")" == 1 ]]; }

giu() {
  local dau=$SECONDS
  hoi postgres -c "drop database if exists \"$GIU\"" 2>/dev/null || hong "Bản giữ của lần trước đang có người mở nên chưa bỏ được"
  # Chép thẳng tệp của sổ nên nhanh và đúng từng byte, nhưng phải không ai đang mở sổ. Đúng lúc đang sao lưu thì đợi.
  until hoi postgres -c "create database \"$GIU\" template \"$CSDL\" strategy file_copy" 2>"$TAM/loi"; do
    grep -q 'being accessed' "$TAM/loi" || { cat "$TAM/loi" >&2; hong "Không giữ được bản sổ trước khi cập nhật"; }
    ((SECONDS - dau < ${CHO_SO:-90})) || hong "Đợi $((SECONDS - dau)) giây mà sổ vẫn có chương trình khác đang mở"
    sleep 1
  done
}

# Mọi cột của mọi bảng, dạng bang.cot.
cot() {
  hoi "$1" -c "select c.relname || '.' || a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped" | LC_ALL=C sort
}
# Mỗi dòng của mỗi bảng thành "tên bảng, dấu của nội dung". Câu lệnh luôn dựng theo cột của bản giữ, nên cột bản mới thêm vào không bị coi là khác.
dau_dong() { hoi "$1" -f "$TAM/dau.sql" | LC_ALL=C sort; }
# Mỗi dòng: khóa, số, tên, cách nhau bằng dấu tab. Những con số chủ cửa hàng nhìn hằng ngày. Bản mới thêm dòng vào sổ mà làm lệch tiền thì so từng dòng không thấy, chỗ này thấy.
con_so() {
  hoi "$1" <<'SQL'
with q as (select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0) as ton from phieu_quy)
select x.stt || E'\t' || replace(trim(to_char(x.so, 'FM999,999,999,999,999,990.999'), '.'), ',', '.') || E'\t' || x.ten from (values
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
  co_giu || hong "Không có bản giữ để so"
  cot "$GIU" >"$TAM/cot-cu"
  cot "$CSDL" >"$TAM/cot-moi"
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
  dau_dong "$CSDL" >"$TAM/dong-moi"
  while read -r n b; do
    loi=1
    echo "  Bảng $b: $n dòng cũ bị mất hoặc bị sửa (trước có $(grep -c "^$b " "$TAM/dong-cu") dòng, sau có $(grep -c "^$b " "$TAM/dong-moi" || true) dòng)"
  done < <(LC_ALL=C comm -23 "$TAM/dong-cu" "$TAM/dong-moi" | cut -d' ' -f1 | uniq -c)
  con_so "$GIU" >"$TAM/so-cu"
  con_so "$CSDL" >"$TAM/so-moi" || { : >"$TAM/so-moi"; }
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

tra() {
  local hu
  co_giu || hong "Không có bản giữ để trả lại"
  hu="${CSDL}_hong_$(date "+%Y%m%d_%H%M%S")_$$"
  hoi postgres -1 -v csdl="$CSDL" -v giu="$GIU" -v hu="$hu" <<'SQL'
select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in (:'csdl', :'giu') \g /dev/null
alter database :"csdl" rename to :"hu";
alter database :"giu" rename to :"csdl";
SQL
  ghi "tra_ban_giu | tot | so bi hong con giu o: $hu"
  echo "Đã trả sổ về đúng như trước khi cập nhật. Sổ bị hỏng còn giữ ở cơ sở dữ liệu tên $hu"
}

tam
case "${1:-}" in
  giu) giu ;;
  so) shift; so "$@" ;;
  tra) tra ;;
  bo) hoi postgres -c "drop database if exists \"$GIU\"" 2>/dev/null ;;
  *) hong "Cách dùng: kiem-du-lieu.sh giu | so | tra | bo" ;;
esac
