#!/usr/bin/env bash
# Thử thật việc cài và cập nhật: cài từ đầu bằng cai-dat.sh, cập nhật lên một bản cố ý hỏng, xem có tự quay về không. Chạy trên GitHub mỗi lần đổi mã.
set -euo pipefail
cd "$(dirname "$0")/.."
LAM="$(mktemp -d)"
export TEN_BO="thu-cap-nhat" CONG_HTTP=18080 CONG_HTTPS=18443 CONG_DUONG_HAM=13300 TEN_MIEN=localhost
git clone -q . "$LAM/ma"
cd "$LAM/ma"
git config user.email thu@example.com && git config user.name Thu
trap 'docker compose logs --tail 40 >&2 || true; docker compose down -v --remove-orphans >/dev/null 2>&1 || true; cd / && rm -rf "$LAM" 2>/dev/null || true' EXIT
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

[[ "$(docker compose port app 3000)" == 127.0.0.1:13300 ]] || sai "cổng dành cho Cloudflare Tunnel mở ra ngoài máy"
# Giả làm Cloudflare Tunnel: tên miền thật, khách ở ngoài tự khai thêm một địa chỉ giả ở đầu danh sách.
[[ "$(curl -s -D /tmp/qua-ham -o /dev/null -w '%{http_code}' -H 'Host: tiem.example.vn' -H 'x-forwarded-proto: https' -H 'x-forwarded-for: 9.9.9.9, 203.0.113.7' -H 'x-ung-dung: 1' -H 'content-type: application/json' -d "{\"ten_dang_nhap\":\"chu\",\"mat_khau\":\"$MK\"}" http://127.0.0.1:13300/api/dang-nhap)" == 200 ]] || sai "không đăng nhập được qua đường hầm"
[[ "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: tiem.example.vn' -H 'x-forwarded-proto: http' http://127.0.0.1:13300/)" == "301 https://tiem.example.vn/" ]] || sai "mở bằng http qua đường hầm mà không được đưa sang https"
if grep -qvi '; secure' <<<"$(grep -i '^set-cookie' /tmp/qua-ham)"; then sai "cookie qua đường hầm thiếu Secure"; fi
[[ "$(docker compose exec -T csdl psql -qAtX -U so_quay -d so_quay -c "select count(*) from thiet_bi_nguoi where ip = '203.0.113.7' and o_may is null and ma_xin is not null" </dev/null)" == 1 ]] || sai "máy thứ hai không bị giữ lại chờ mã, hoặc không ghi đúng địa chỉ mạng của khách qua đường hầm"

buoc "Lệnh cứu trên máy chủ: chủ xem được mã của máy đang chờ"
grep -qE 'MÃ: [0-9]{6}' <<<"$(van-hanh/duyet-may.sh </dev/null)" || sai "duyet-may.sh không hiện mã"

buoc "6.7 Không chạy bằng quyền cao nhất, ổ chỉ đọc, có kiểm sức khỏe"
[[ "$(docker compose exec -T app id -u)" != 0 && "$(docker compose exec -T csdl id -u)" != 0 && "$(docker compose exec -T saoluu id -u)" != 0 ]] || sai "chạy bằng root"
if docker compose exec -T app sh -c 'echo x >/app/x' 2>/dev/null; then sai "ghi được vào ổ của app"; fi
[[ "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q app)")" == healthy ]] || sai "không có kiểm sức khỏe"

buoc "3.17 Sao lưu và thử phục hồi ngay trong máy chủ"
docker compose exec -T saoluu /van-hanh/sao-luu.sh thu
docker compose run --rm -T --user root -v "$PWD/khoa-phuc-hoi.txt:/khoa.txt:ro" -e KHOA_RIENG=/khoa.txt --entrypoint /van-hanh/thu-phuc-hoi.sh saoluu

buoc "6.4 Làm theo đúng lệnh trong sổ tay sự cố: phục hồi thật, rồi diễn tập"
BAN="$(basename "$(find sao-luu -maxdepth 1 -name 'so-quay-*.age' | sort | tail -1)")"
sau() { docker compose exec -T csdl psql -qAtX -U so_quay -d so_quay -c "$1" </dev/null; }
sau "insert into chi_nhanh (ten) values ('Lập sau khi sao lưu')"
docker compose stop app
eval "$(grep -o 'docker compose run .*phuc-hoi.sh saoluu /sao-luu/TEN-TEP.age DONG-Y' docs/so-tay-su-co.md | sed "s/TEN-TEP.age/$BAN/;s/run --rm/run --rm -T/")"
docker compose up -d --wait --wait-timeout 180 app
[[ "$(sau "select count(*) from chi_nhanh where ten = 'Lập sau khi sao lưu'")" == 0 && "$(vao)" == 200 ]] || sai "phục hồi theo sổ tay không đúng"
eval "$(grep -o 'docker compose run .*/thu-phuc-hoi.sh saoluu' docs/so-tay-su-co.md | sed 's/run --rm/run --rm -T/')"

sua() { git checkout -q --detach && eval "$1" && git commit -qam "$2" && git rev-parse HEAD; }
GOC="$(git rev-parse HEAD)"

buoc "6.12 Bản mới chạy lên là tắt: lệnh cập nhật tự quay về bản cũ"
HONG="$(sua "{ echo 'process.exit(7);'; cat server/index.ts; } >.tam && cat .tam >server/index.ts && rm .tam" 'ban hong')"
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
TOT="$(sua "sed -i.bak 's/\"version\": \"[^\"]*\"/\"version\": \"9.9.9\"/' package.json && rm package.json.bak" 'ban tot')"
git checkout -q --detach "$GOC"
git branch -f ban-moi "$TOT" && git remote set-url origin "$PWD"
echo '{ "total_count": 0, "workflow_runs": [] }' >/tmp/chua-xanh.json
echo '{ "total_count": 1, "workflow_runs": [] }' >/tmp/da-xanh.json
if NHANH=ban-moi KIEM_URL=file:///tmp/chua-xanh.json van-hanh/cap-nhat.sh; then sai "7.7 bản chưa qua bộ kiểm mà vẫn cài"; fi
[[ "$(git rev-parse HEAD)" == "$GOC" && "$(ban)" == "$CU" ]] || sai "từ chối cập nhật mà app bị đổi"
NHANH=ban-moi KIEM_URL=file:///tmp/da-xanh.json van-hanh/cap-nhat.sh
[[ "$(vao)" == 200 && "$(ban)" == 9.9.9 ]] || sai "không lên được bản tốt"
grep -q HONG nhat-ky-cap-nhat.txt || sai "không ghi lần hỏng"

trap - EXIT
docker compose down -v --remove-orphans >/dev/null 2>&1
echo
echo "ĐẠT: cài, cập nhật, quay về đều đúng."
