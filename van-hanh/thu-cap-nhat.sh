#!/usr/bin/env bash
# Thử thật việc cài và cập nhật: cài từ đầu bằng cai-dat.sh, cập nhật lên một bản cố ý hỏng, xem có tự quay về không. Chạy trên GitHub mỗi lần đổi mã.
set -euo pipefail
cd "$(dirname "$0")/.."
LAM="$(mktemp -d)"
export TEN_BO="thu-cap-nhat" CONG_HTTP=18080 CONG_HTTPS=18443 TEN_MIEN=localhost
git clone -q . "$LAM/ma"
cd "$LAM/ma"
git config user.email thu@example.com && git config user.name Thu
trap 'docker compose logs --tail 40 >&2 || true; docker compose down -v --remove-orphans >/dev/null 2>&1 || true' EXIT
buoc() { printf '\n== %s\n' "$*"; }
sai() { echo "KHÔNG ĐẠT: $*"; exit 1; }
goi() { curl -sk --max-time 20 "$@"; }
API=https://localhost:18443/api
MK="mk-$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')"
vao() { goi -o /dev/null -w '%{http_code}' -H 'x-ung-dung: 1' -H 'content-type: application/json' -d "{\"ten_dang_nhap\":\"chu\",\"mat_khau\":\"$MK\"}" "$API/dang-nhap"; }
ban() { goi "$API/may-nay" >/dev/null && docker compose exec -T app node -p "require('/app/package.json').version"; }

buoc "Cài từ đầu bằng đúng lệnh giao cho chủ cửa hàng"
echo "$MK" | van-hanh/cai-dat.sh
[[ "$(goi -o /dev/null -w '%{http_code}' "$API/san-sang")" == 200 ]] || sai "app không lên"
[[ "$(vao)" == 200 ]] || sai "không đăng nhập được bằng tài khoản vừa tạo"
CU="$(ban)"

buoc "1.15 Chỉ có HTTPS ra ngoài, cơ sở dữ liệu không mở cổng nào và không ra được internet"
[[ -z "$(docker compose ps csdl --format '{{range .Publishers}}{{if .PublishedPort}}{{.PublishedPort}}{{end}}{{end}}')" ]] || sai "cơ sở dữ liệu mở cổng ra ngoài"
[[ "$(docker network inspect "${TEN_BO}_trong" -f '{{.Internal}}')" == true ]] || sai "mạng trong ra được internet"
[[ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:18080/)" == 308 ]] || sai "http không bị chuyển sang https"
grep -qi '^strict-transport-security' <<<"$(goi -D - -o /dev/null "$API/song")" || sai "thiếu HSTS"

buoc "6.7 Không chạy bằng quyền cao nhất, ổ chỉ đọc, có kiểm sức khỏe"
[[ "$(docker compose exec -T app id -u)" != 0 && "$(docker compose exec -T csdl id -u)" != 0 && "$(docker compose exec -T saoluu id -u)" != 0 ]] || sai "chạy bằng root"
if docker compose exec -T app sh -c 'echo x >/app/x' 2>/dev/null; then sai "ghi được vào ổ của app"; fi
[[ "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q app)")" == healthy ]] || sai "không có kiểm sức khỏe"

buoc "3.17 Sao lưu và thử phục hồi ngay trong máy chủ"
docker compose exec -T saoluu /van-hanh/sao-luu.sh thu
docker compose run --rm -T --user root -v "$PWD/khoa-phuc-hoi.txt:/khoa.txt:ro" -e KHOA_RIENG=/khoa.txt --entrypoint /van-hanh/thu-phuc-hoi.sh saoluu

sua() { git checkout -q --detach && eval "$1" && git commit -qam "$2" && git rev-parse HEAD; }
GOC="$(git rev-parse HEAD)"

buoc "6.12 Bản mới chạy lên là tắt: lệnh cập nhật tự quay về bản cũ"
HONG="$(sua "sed -i '1i process.exit(7);' server/index.ts" 'ban hong')"
git checkout -q --detach "$GOC"
if van-hanh/cap-nhat.sh "$HONG"; then sai "bản hỏng mà lệnh báo thành công"; fi
[[ "$(git rev-parse HEAD)" == "$GOC" ]] || sai "mã không quay về bản cũ"
[[ "$(vao)" == 200 && "$(ban)" == "$CU" ]] || sai "sau khi quay về, app không dùng được"

buoc "6.12 Bản mới không dựng được: app không bị gián đoạn"
HONG="$(sua "echo '}}}' >>web/src/main.tsx" 'ban khong dung duoc')"
git checkout -q --detach "$GOC"
if van-hanh/cap-nhat.sh "$HONG"; then sai "bản không dựng được mà báo thành công"; fi
[[ "$(vao)" == 200 && "$(ban)" == "$CU" ]] || sai "app bị ảnh hưởng"

buoc "6.2 Bản tốt thì lên được, dữ liệu còn nguyên"
TOT="$(sua "sed -i 's/\"version\": \"[^\"]*\"/\"version\": \"9.9.9\"/' package.json" 'ban tot')"
git checkout -q --detach "$GOC"
van-hanh/cap-nhat.sh "$TOT"
[[ "$(vao)" == 200 && "$(ban)" == 9.9.9 ]] || sai "không lên được bản tốt"
grep -q HONG nhat-ky-cap-nhat.txt || sai "không ghi lần hỏng"

trap - EXIT
docker compose down -v --remove-orphans >/dev/null 2>&1
echo
echo "ĐẠT: cài, cập nhật, quay về đều đúng."
