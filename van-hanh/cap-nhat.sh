#!/usr/bin/env bash
# Cập nhật Sổ Quầy lên bản mới. Bản mới không chạy được, hoặc làm mất dù một dòng dữ liệu, thì tự quay về bản cũ.
# Cách dùng: van-hanh/cap-nhat.sh [bản muốn lên, bỏ trống là bản mới nhất trên GitHub]
set -euo pipefail
# Docker Desktop trên Mac không phải lúc nào cũng có sẵn trong PATH (cửa sổ không mở từ Terminal, lịch tự chạy).
command -v docker >/dev/null 2>&1 || export PATH="$PATH:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"

noi() { printf '\n%s\n' "$*"; }
ghi() { printf '%s | %s\n' "$(date '+%Y-%m-%dT%H:%M:%S')" "$*" >>nhat-ky-cap-nhat.txt; }
hong() { printf '\nLỖI: %s\n' "$*" >&2; ghi "HONG | $*"; exit 1; }
# Đợi app báo sẵn sàng. Hộp dừng hẳn hay chạy đi chạy lại thì khỏi đợi hết giờ.
doi_san_sang() {
  local i ma tt
  for i in $(seq "${CHO_GIAY:-180}"); do
    ma="$(docker compose ps -aq app)"
    tt="$(docker inspect -f '{{.State.Health.Status}} {{.RestartCount}}' "$ma" 2>/dev/null || echo 'mat 0')"
    [[ "${tt% *}" == healthy ]] && return 0
    ((${tt#* } >= 3)) && return 1
    sleep 1
  done
  echo "Đợi $i giây mà app chưa sẵn sàng" >&2
  return 1
}
# Bản lấy từ GitHub phải qua đủ bộ kiểm rồi mới được cài. Kho không phải GitHub thì đặt KIEM_URL, hoặc BO_QUA_KIEM=1 khi người hỗ trợ yêu cầu.
da_kiem() {
  local kho url
  [[ "${BO_QUA_KIEM:-0}" == 1 ]] && { ghi "bo qua kiem | $1"; return 0; }
  kho="$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##;s#\.git$##')"
  url="${KIEM_URL:-https://api.github.com/repos/$kho/actions/runs?head_sha=$1&status=success&per_page=1}"
  grep -qE '"total_count": *[1-9]' <<<"$(curl -fsS --max-time 30 "$url")"
}
# Ba gói của bộ: app, cơ sở dữ liệu, cổng HTTPS. Giữ lại bản đang chạy để quay về được.
GOI=(so-quay:moi so-quay-csdl:16 so-quay-cong:2)
giu_cu() { local g; for g in "${GOI[@]}"; do docker tag "$g" "${g%:*}:cu"; done; }
lay_cu() { local g; for g in "${GOI[@]}"; do docker tag "${g%:*}:cu" "$g"; done; }
# Kiểm mất dữ liệu bằng gói vừa dựng. Xem van-hanh/kiem-du-lieu.sh.
kiem() { docker compose run --rm -T --no-deps --entrypoint /van-hanh/kiem-du-lieu.sh saoluu "$@" </dev/null; }
# Còn tệp này là một lần cập nhật chưa xong. Trong tệp là bản đang chạy trước đó.
DANG=.dang-cap-nhat
KHOA=.khoa-cap-nhat
# Ghi ra tệp tạm, đẩy xuống đĩa rồi mới đổi tên: mất điện lúc nào cũng không có tệp rỗng.
danh_dau() { echo "$CU" >"$DANG.tam"; sync; mv "$DANG.tam" "$DANG"; sync; }
# Mỗi lúc chỉ một lệnh cập nhật chạy. Khóa của lần trước bị mất điện thì lệnh giữ khóa không còn chạy nữa.
giu_khoa() {
  local ai
  if ! mkdir "$KHOA" 2>/dev/null; then
    sleep 1
    ai="$(cat "$KHOA/ai" 2>/dev/null || true)"
    [[ -n "$ai" ]] && grep -q cap-nhat <<<"$(ps -p "$ai" -o command= 2>/dev/null)" && { echo "LỖI: Một cửa sổ khác đang cập nhật. Đợi cửa sổ đó xong" >&2; exit 1; }
  fi
  echo $$ >"$KHOA/ai"
  trap 'rm -rf "$KHOA"' EXIT
}
# Đưa bản cũ lên lại. Gọi lúc nào cũng được, gọi nhiều lần cũng được: sổ có phải trả lại không thì hỏi chính cơ sở dữ liệu, không dựa vào trí nhớ của lệnh.
ve_cu() {
  local co
  trap '' INT TERM HUP
  noi "$1. Đang quay về bản cũ"
  docker compose logs --tail 20 app >&2 || true
  # Giữa bước 3 sổ mang tên khác, nên app nào lỡ mở lên cũng không ghi được gì. Không thấy tên thật là phải trả sổ.
  docker compose up -d --no-build --no-recreate --wait --wait-timeout 180 csdl || hong "Cơ sở dữ liệu không lên. Khởi động lại Docker Desktop, đợi 1 phút rồi chạy lại lệnh này"
  co="$(docker compose exec -T csdl psql -qAtX -U so_quay -d postgres -c "select 'co ' || count(*) from pg_database where datname = 'so_quay'" </dev/null)" || hong "Không hỏi được cơ sở dữ liệu. Đợi 1 phút rồi chạy lại lệnh này"
  if [[ "$co" == 'co 0' ]]; then
    # App lỡ mở lúc không có sổ thì cứ chạy lên lại tắt: tắt hẳn để lát nữa đếm lại từ đầu số lần khởi động.
    docker compose stop app || true
    kiem tra || hong "Chưa trả được sổ về như trước nên app đang tắt. Sổ cũ vẫn còn nguyên. Chạy lại lệnh này, vẫn vậy thì gọi người hỗ trợ"
  fi
  lay_cu
  # Lúc bắt đầu cập nhật thư mục mã không có tệp nào bị sửa, nên ghi đè được cả phần đang chép dở.
  git checkout -qf --detach "$CU"
  docker compose up -d --no-build
  doi_san_sang || hong "Bản cũ cũng không lên lại. Làm theo sổ tay sự cố, mục App không vào được"
  rm -f "$DANG"
  trap - INT TERM HUP
}
quay_ve() {
  ve_cu "$1"
  hong "Đã quay về bản cũ, app đang chạy bình thường. Gửi các dòng chữ ở trên cho người hỗ trợ"
}
chay() {
  cd "$(dirname "$0")/.."
  [[ -f .env ]] || hong "Máy này chưa cài. Chạy van-hanh/cai-dat.sh trước"
  giu_khoa
  if [[ -e "$DANG" ]]; then
    rm -f .git/index.lock # mất điện đúng lúc đang đổi mã thì git để lại tệp này
    CU="$(git rev-parse -q --verify "$(cat "$DANG")^{commit}")" || hong "Tệp $DANG bị hỏng nên không biết bản đang chạy trước đó. Gọi người hỗ trợ"
    ve_cu "Lần cập nhật trước bị ngắt giữa chừng"
  fi
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || hong "Thư mục mã có tệp bị sửa tay nên không cập nhật. Chạy: git status để xem"
  CU="$(git rev-parse HEAD)"
  local moi="${1:-}"
  if [[ -z "$moi" ]]; then
    git fetch -q origin "${NHANH:-viet-lai-tu-dau-opus56}"
    moi=FETCH_HEAD
  fi
  moi="$(git rev-parse "$moi^{commit}")"
  if [[ "$moi" == "$CU" ]]; then noi "Đang ở bản mới nhất rồi"; return 0; fi
  [[ -n "${1:-}" ]] || da_kiem "$moi" || hong "Bản mới chưa qua đủ bộ kiểm tự động nên không cài. App vẫn chạy bản cũ. Thử lại sau một giờ"

  noi "Bước 1 trên 4. Sao lưu trước khi cập nhật"
  docker compose exec -T saoluu /van-hanh/sao-luu.sh truoc-cap-nhat || hong "Sao lưu không được nên không cập nhật"
  noi "Bước 2 trên 4. Dựng bản mới, app cũ vẫn đang chạy"
  giu_cu
  danh_dau
  trap 'quay_ve "Lệnh bị dừng giữa chừng"' INT TERM HUP
  git checkout -q --detach "$moi"
  # App mới mang nhãn riêng tới khi sổ đã nâng cấp và so xong: lỡ có ai mở app giữa chừng thì vẫn là app cũ, không tự nâng cấp sổ thật mà chưa kiểm.
  if ! BAN_APP=cho docker compose build --quiet; then
    lay_cu
    git checkout -q --detach "$CU"
    rm -f "$DANG"
    hong "Không dựng được bản mới. App vẫn chạy bản cũ, không bị gián đoạn"
  fi
  # Cột mà bản mới cố ý sửa số liệu cũ phải khai ở đầu tệp nâng cấp: "-- doi-du-lieu: bang.cot". Không khai mà đổi thì coi là hỏng.
  local khai
  khai="$(git diff --name-only --diff-filter=A "$CU" "$moi" -- server/migrations | while read -r f; do git show "$moi:$f" | sed -n 's/^-- doi-du-lieu: *//p'; done | tr '\n' ' ')"
  noi "Bước 3 trên 4. Tắt app một lát, nâng cấp sổ rồi so với sổ trước khi cập nhật"
  docker compose stop app || quay_ve "Không tắt được app"
  docker compose up -d --no-build --wait --wait-timeout 180 csdl || quay_ve "Cơ sở dữ liệu không lên lại"
  kiem giu || quay_ve "Không giữ được một bản sổ để so"
  BAN_APP=cho docker compose run --rm -T --no-deps app node --import tsx server/nang-cap.ts so_quay_dang_nang </dev/null || quay_ve "Bản mới không nâng cấp được sổ"
  (umask 077 && touch nhat-ky-kiem-du-lieu.txt)
  # shellcheck disable=SC2086 # mỗi cột là một tham số riêng
  kiem so $khai | tee -a nhat-ky-kiem-du-lieu.txt || quay_ve "Kiểm mất dữ liệu không đạt"
  docker compose stop app || quay_ve "Không tắt được app" # phòng ai đó vừa mở app ở bước này
  kiem chot || quay_ve "Không đưa được sổ đã nâng cấp vào dùng"
  noi "Bước 4 trên 4. Mở app bằng bản mới"
  docker tag so-quay:cho so-quay:moi || quay_ve "Không lấy được app mới"
  docker compose up -d --no-build || quay_ve "Bản mới không chạy được"
  doi_san_sang || quay_ve "Bản mới không chạy được"
  trap - INT TERM HUP
  rm -f "$DANG"
  kiem bo || true
  ghi "tot | $CU -> $moi | khong mat du lieu"
  noi "XONG. App đã chạy bản mới, dữ liệu còn đủ. Kết quả kiểm từng lần nằm trong tệp nhat-ky-kiem-du-lieu.txt"
}
# Đọc hết tệp rồi mới chạy, vì chính tệp này cũng bị thay lúc cập nhật.
chay "$@"
exit
