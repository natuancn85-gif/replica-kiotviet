#!/usr/bin/env bash
# Cập nhật Sổ Quầy lên bản mới. Bản mới không chạy được thì tự quay về bản cũ, app vẫn bán hàng bình thường.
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
quay_ve() {
  noi "Bản mới không chạy được. Đang quay về bản cũ"
  docker compose logs --tail 20 app >&2 || true
  lay_cu
  git checkout -q --detach "$CU"
  docker compose up -d --no-build
  doi_san_sang || hong "Bản cũ cũng không lên lại. Làm theo sổ tay sự cố, mục App không vào được"
  hong "Đã quay về bản cũ, app đang chạy bình thường. Gửi các dòng chữ ở trên cho người hỗ trợ"
}
chay() {
  cd "$(dirname "$0")/.."
  [[ -f .env ]] || hong "Máy này chưa cài. Chạy van-hanh/cai-dat.sh trước"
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

  noi "Bước 1 trên 3. Sao lưu trước khi cập nhật"
  docker compose exec -T saoluu /van-hanh/sao-luu.sh truoc-cap-nhat || hong "Sao lưu không được nên không cập nhật"
  noi "Bước 2 trên 3. Dựng bản mới, app cũ vẫn đang chạy"
  giu_cu
  git checkout -q --detach "$moi"
  if ! docker compose build --quiet; then
    lay_cu
    git checkout -q --detach "$CU"
    hong "Không dựng được bản mới. App vẫn chạy bản cũ, không bị gián đoạn"
  fi
  noi "Bước 3 trên 3. Chuyển sang bản mới"
  docker compose up -d --no-build || quay_ve
  doi_san_sang || quay_ve
  ghi "tot | $CU -> $moi"
  noi "XONG. App đã chạy bản mới."
}
# Đọc hết tệp rồi mới chạy, vì chính tệp này cũng bị thay lúc cập nhật.
chay "$@"
exit
