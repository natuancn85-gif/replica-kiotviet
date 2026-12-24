#!/usr/bin/env bash
# Chế độ thử: nhận mật khẩu 123456, không hỏi mã 6 số. Chạy trên máy chủ, máy chủ phải nối cùng mạng nhà.
# Cách dùng: van-hanh/che-do-thu.sh bat https://<địa chỉ web>   bật, chỉ mở trong mạng nhà. Đang mở cho cả internet thì khóa về mạng nhà và đuổi hết máy lạ
#            van-hanh/che-do-thu.sh mo https://<địa chỉ web>    bật, mở cho cả internet: ai gõ đúng 123456 cũng vào được
#            van-hanh/che-do-thu.sh mang                         mạng nhà đổi địa chỉ, lấy lại địa chỉ mới
#            van-hanh/che-do-thu.sh tat                          tắt, mọi thứ trở lại như cũ
#            van-hanh/che-do-thu.sh xem                          đang bật hay tắt
set -euo pipefail
# Docker Desktop trên Mac không phải lúc nào cũng có sẵn trong PATH (cửa sổ không mở từ Terminal, lịch tự chạy).
command -v docker >/dev/null 2>&1 || export PATH="$PATH:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"
cd "$(dirname "$0")/.."
noi() { printf '\n%s\n' "$*"; }
DANG_MO=0
hong() {
  printf '\nLỖI: %s\n' "$*" >&2
  if [[ $DANG_MO == 1 ]]; then echo "Web VẪN ĐANG MỞ cho cả internet." >&2; fi
  exit 1
}
doc_env() { sed -n "s/^$1=//p" .env | tail -1; }
# Ghi một ô vào .env, giữ nguyên các ô khác. Tệp có mật khẩu nên bản tạm cũng chỉ chủ máy đọc được.
dat_env() {
  (
    umask 077
    { grep -v "^$1=" .env || true; printf '%s=%s\n' "$1" "$2"; } >.env.tam
  )
  mv .env.tam .env
}
# Địa chỉ internet của nhà, hỏi qua chính địa chỉ web của app nên thấy đúng cái app sẽ thấy.
dia_chi() {
  local tra
  tra="$(curl "$1" -fsS --max-time 15 "$2/cdn-cgi/trace" 2>/dev/null)" || return 0
  grep -q '^warp=off$' <<<"$tra" || hong "Máy này đang đi qua VPN hoặc WARP nên không biết được địa chỉ mạng nhà. Tắt VPN rồi chạy lại."
  sed -n 's/^ip=//p' <<<"$tra"
}
lay_mang() {
  local bon sau
  bon="$(dia_chi -4 "$1")" || exit 1
  sau="$(dia_chi -6 "$1")" || exit 1
  # Có máy hỏi bằng IPv6 mà vẫn đi đường IPv4.
  [[ "$sau" == *:* ]] || sau=""
  [[ -n "$bon$sau" ]] || hong "Không hỏi được địa chỉ mạng nhà. Kiểm tra internet rồi chạy lại."
  printf '%s' "$bon${bon:+${sau:+,}}$sau"
}
chay_lai() {
  docker compose up -d --no-build --wait --wait-timeout 180 app || {
    # Docker báo hỏng mà app vẫn có thể đã lên và đang mở.
    if [[ "$(dang_chay)" == mo ]]; then DANG_MO=1; fi
    return 1
  }
  if [[ "$(doc_env CHE_DO_THU)" == mo ]]; then DANG_MO=1; else DANG_MO=0; fi
}
ma_tra() { curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$@" || true; }
CONG="$(doc_env CONG_DUONG_HAM)"
TRONG="http://127.0.0.1:${CONG:-3300}/api/may-nay"
LA=(-H 'X-Forwarded-For: 203.0.113.9')
# Hỏi lại vài lần tới khi app trả lời rõ là cho vào (200) hay chặn (403). App vừa lên có thể trễ một hai lần.
hoi_ky() {
  local ma=000
  for _ in 1 2 3 4 5 6; do
    ma="$(ma_tra "$@")"
    [[ "$ma" == 200 || "$ma" == 403 ]] && break
    sleep 2
  done
  printf '%s' "$ma"
}
tat_han() {
  dat_env CHE_DO_THU ""
  dat_env MANG_NHA ""
  chay_lai || hong "Đã ghi tắt chế độ thử nhưng app chưa lên lại. Làm theo sổ tay sự cố, mục App không vào được"
}
# Trên Mac để sẵn một tệp bấm đúp ở màn hình chính, cho lúc mạng nhà đổi địa chỉ mà chủ cửa hàng không vào được web.
NUT="$HOME/Desktop/Mo-Lai-Mang-Nha.command"
dat_nut() {
  [[ "$(uname)" == Darwin ]] || return 0
  if printf '#!/bin/bash\n%q mang\nread -r -p "Nhấn Enter để đóng cửa sổ này" _\n' "$PWD/van-hanh/che-do-thu.sh" >"$NUT" && chmod 755 "$NUT"; then return 0; fi
  noi "Chưa đặt được tệp Mo-Lai-Mang-Nha ở màn hình chính. Khi mạng nhà đổi địa chỉ thì chạy: van-hanh/che-do-thu.sh mang"
}
# Lần đầu bật mà hỏng thì tắt lại. Đang bật sẵn thì để nguyên, không vô cớ đăng xuất mọi người.
lui() {
  [[ "$DA_BAT" == 1 ]] && hong "$1 Chế độ thử vẫn đang bật. Đợi một phút rồi chạy lại. Vẫn vậy thì gửi các dòng chữ ở trên cho người hỗ trợ"
  tat_han
  hong "$1 Đã tắt chế độ thử, mọi thứ như cũ."
}
khoa_ho() { tat_han; hong "$1 Đã tắt chế độ thử."; }
# Người ở địa chỉ khác phải bị chặn, còn máy này phải vào được. Chỉ tắt khi app thật sự cho máy lạ vào;
# app chưa trả lời thì chưa biết gì, đi đường lui để không vô cớ mở web và đăng xuất mọi người.
kiem_khoa() {
  local ma
  for _ in 1 2 3 4 5 6; do
    [[ "$(ma_tra "$1/api/may-nay")" == 200 ]] && break
    sleep 2
  done
  for ma in "$(hoi_ky "$TRONG")" "$(hoi_ky "${LA[@]}" "$TRONG")"; do
    [[ "$ma" != 200 ]] || khoa_ho "Khóa mạng nhà không chặn được máy lạ."
    [[ "$ma" == 403 ]] || lui "App chưa trả lời nên chưa thử được khóa mạng nhà."
  done
  [[ "$(hoi_ky "$1/api/may-nay")" == 200 ]] || lui "Máy trong nhà không vào được $1."
  # Địa chỉ tự khai phải bị bỏ qua. App mà tin nó thì người lạ khai địa chỉ nhà là vào được.
  ma="$(hoi_ky "${LA[@]}" "$1/api/may-nay")"
  [[ "$ma" != 403 ]] || khoa_ho "App tin địa chỉ mạng do người gọi tự khai nên khóa mạng nhà không chắc."
  [[ "$ma" == 200 ]] || lui "Chưa thử hết được khóa mạng nhà."
}
doc_web() {
  WEB="${1%/}"
  [[ "$WEB" =~ ^https://[A-Za-z0-9.-]+$ ]] || hong "Cách dùng: van-hanh/che-do-thu.sh bat (hoặc mo) https://<địa chỉ web của cửa hàng>"
}
hoi_app() { docker compose exec -T app node --import tsx "server/$1.ts" </dev/null; }
bat() {
  local mang chung
  doc_web "$1"
  # Nhà mạng cho nhiều nhà chung một địa chỉ thì khóa theo địa chỉ không ngăn được các nhà đó.
  if command -v traceroute >/dev/null 2>&1; then
    chung="$(traceroute -n -q 1 -w 2 -m 4 1.1.1.1 2>/dev/null | grep -E ' 100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.' || true)"
    if [[ -n "$chung" && "${CHAP_NHAN_MANG_CHUNG:-0}" != 1 ]]; then
      # Đang mở cho cả internet thì khóa về địa chỉ dùng chung vẫn hẹp hơn nhiều; đang khóa sẵn mà từ chối thì chủ bị kẹt ở ngoài. Cả hai đều làm tiếp.
      [[ $DA_BAT == 1 ]] || hong "Nhà mạng đang cho nhiều nhà dùng chung một địa chỉ, nên khóa theo mạng nhà không đủ chắc. Chưa bật gì."
      noi "CẢNH BÁO: nhà mạng cho nhiều nhà dùng chung một địa chỉ. Khóa xong, vài nhà cùng nhà mạng vẫn có thể mở được web. Hãy đổi mật khẩu 123456 rồi chạy van-hanh/che-do-thu.sh tat sớm."
    fi
  fi
  mang="$(lay_mang "$WEB")" || exit 1
  dat_env DIA_CHI_WEB "$WEB"
  dat_env MANG_NHA "$mang"
  dat_env CHE_DO_THU 1
  chay_lai || lui "App không chạy được ở chế độ thử."
  kiem_khoa "$WEB"
  dat_nut
  noi "XONG. Chế độ thử đang bật: chỉ máy trong mạng nhà mở được $WEB, không hỏi mã 6 số."
}
mo() {
  local rc=0
  doc_web "$1"
  hoi_app truoc-khi-mo || rc=$?
  [[ "$rc" != 3 ]] || hong "App đang nối các dịch vụ thật ở trên. Ngắt chúng trong Thiết lập rồi chạy lại. Chưa đổi gì."
  [[ "$rc" == 0 ]] || hong "Không hỏi được app nên chưa đổi gì. Xem app có đang chạy không rồi chạy lại."
  noi "Sao lưu trước khi mở"
  docker compose exec -T saoluu /van-hanh/sao-luu.sh truoc-khi-mo </dev/null || hong "Sao lưu không được nên chưa mở."
  dat_env DIA_CHI_WEB "$WEB"
  dat_env MANG_NHA ""
  dat_env CHE_DO_THU mo
  chay_lai || lui "App không chạy được ở chế độ thử."
  [[ "$(hoi_ky "${LA[@]}" "$TRONG")" == 200 && "$(hoi_ky "$WEB/api/may-nay")" == 200 ]] || lui "Chưa vào được $WEB."
  rm -f "$NUT"
  noi "XONG. Chế độ thử đang MỞ CHO CẢ INTERNET: ai gõ đúng 123456 cũng vào được $WEB. Khóa lại ngay: van-hanh/che-do-thu.sh bat"
}
# Chế độ của app đang chạy: 1, mo, trống là tắt; app không chạy thì ra chữ hong.
dang_chay() { docker compose exec -T app printenv CHE_DO_THU </dev/null 2>/dev/null || printf hong; }
ten_che_do() {
  case "$1" in
    1) echo "đang BẬT, chỉ mở trong mạng nhà" ;;
    mo) echo "đang BẬT, mở cho cả internet" ;;
    *) echo "đang TẮT" ;;
  esac
}
lam() {
  [[ -f .env ]] || hong "Máy này chưa cài. Chạy van-hanh/cai-dat.sh trước"
  local dang web app rc=0
  dang="$(doc_env CHE_DO_THU)"
  web="$(doc_env DIA_CHI_WEB)"
  # Lần chạy trước có thể bị ngắt sau khi ghi .env mà app chưa đổi theo, nên phải hỏi cả app đang chạy.
  app="$(dang_chay)"
  DA_BAT=0
  if [[ "$app" == 1 || "$app" == mo || ("$app" == hong && -n "$dang") ]]; then DA_BAT=1; fi
  if [[ "$app" == mo ]]; then DANG_MO=1; fi
  case "${1:-}" in
    bat) bat "${2:-$web}" ;;
    mo) mo "${2:-$web}" ;;
    mang)
      case "$dang" in
        1) bat "$web" ;;
        mo) noi "Web đang mở cho cả internet nên mạng nhà đổi địa chỉ cũng không sao." ;;
        *) lam tat ;;
      esac
      ;;
    tat)
      if [[ -z "$dang$app" ]]; then noi "Chế độ thử đang tắt sẵn."; return 0; fi
      if [[ -n "$app" && ("$app" != hong || -n "$dang") ]]; then
        noi "Tài khoản còn để mật khẩu 123456:"
        hoi_app con-mat-khau-thu || rc=$?
        [[ "$rc" != 3 || "$app" != mo ]] || hong "Chưa tắt gì. Khóa web về mạng nhà trước: van-hanh/che-do-thu.sh bat. Rồi vào app đổi mật khẩu các tài khoản này và chạy lại lệnh tat."
        [[ "$rc" != 3 ]] || hong "Hãy vào app đổi mật khẩu các tài khoản này trước, rồi chạy lại. Chế độ thử vẫn đang bật, web vẫn chỉ mở trong mạng nhà."
        [[ "$rc" == 0 ]] || hong "Không hỏi được app nên chưa tắt gì. Đợi một phút rồi chạy: van-hanh/che-do-thu.sh ${dang/1/bat}, xong thử tắt lần nữa."
        echo "  Không còn tài khoản nào."
      fi
      tat_han
      [[ -z "$(dang_chay)" && "$(hoi_ky "${LA[@]}" "$TRONG")" == 200 ]] || hong "App chưa trở lại như cũ. Gửi các dòng chữ ở trên cho người hỗ trợ"
      rm -f "$NUT"
      noi "XONG. Đã tắt chế độ thử: mọi người đăng nhập lại, mã 6 số được hỏi như cũ, web mở được từ mọi nơi."
      ;;
    xem)
      if [[ "$app" == hong ]]; then noi "App không chạy nên chưa biết. Lần cuối chế độ thử $(ten_che_do "$dang")."
      else noi "Chế độ thử $(ten_che_do "$app")."; fi
      if [[ "$app" != hong && "$app" != "$dang" ]]; then noi "Lần đổi trước chưa xong. Chạy lại lệnh đó: bat, mo hoặc tat."; fi
      ;;
    *) hong "Cách dùng: van-hanh/che-do-thu.sh bat https://<địa chỉ web> | mo https://<địa chỉ web> | mang | tat | xem" ;;
  esac
}
lam "$@"
exit
