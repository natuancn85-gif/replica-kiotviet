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

buoc "Chế độ thử: vào bằng 123456 không hỏi mã nhưng chỉ trong mạng nhà; còn 123456 thì không tắt được; tắt thì như cũ"
# Giả làm Cloudflare: địa chỉ web của tiệm trỏ về cổng đường hầm, khách mang địa chỉ mạng ghi trong tệp mang-nha.
WEB=https://tiem.example.vn
mkdir -p "$LAM/gia"
echo 198.51.100.7 >"$LAM/mang-nha"
cat >"$LAM/gia/curl" <<GIA
#!/usr/bin/env bash
nha="\$(cat "$LAM/mang-nha")"
web="$WEB"
case " \$* " in
  *" -6 "*) exit 7 ;;
  *cdn-cgi/trace*) printf 'ip=%s\nwarp=off\n' "\$nha" ;;
  *"$WEB"*) exec "$(command -v curl)" "\${@/\$web/http://127.0.0.1:13300}" -H "X-Forwarded-For: \$nha" ;;
  *127.0.0.1:13300*) if [[ -s "$LAM/tre" ]]; then sed -i.bak 1d "$LAM/tre"; exit 28; fi; exec "$(command -v curl)" "\$@" ;;
  *) exec "$(command -v curl)" "\$@" ;;
esac
GIA
printf '#!/bin/sh\necho " 1  192.168.1.1  1 ms"\n' >"$LAM/gia/traceroute"
# App không lên lại được, còn các lệnh docker khác vẫn chạy: dùng khi có tệp docker-hong.
cat >"$LAM/gia/docker" <<GIA
#!/usr/bin/env bash
[[ -e "$LAM/docker-hong" && "\$*" == "compose up"* ]] && exit 1
exec "$(command -v docker)" "\$@"
GIA
chmod +x "$LAM"/gia/*
thu() { PATH="$LAM/gia:$PATH" van-hanh/che-do-thu.sh "$@"; }
tu() { curl -s -o /dev/null -w '%{http_code}' -H "x-forwarded-for: $1" -H 'x-forwarded-proto: https' "${@:3}" "http://127.0.0.1:13300$2"; }
thu bat "$WEB"
[[ "$(tu 198.51.100.7 /)" == 200 && "$(tu 203.0.113.7 /)" == 403 && "$(tu 203.0.113.7 /api/may-nay)" == 403 && "$(tu '198.51.100.7, 203.0.113.7' /)" == 403 ]] || sai "khóa mạng nhà không đúng"
[[ "$(goi -o /dev/null -w '%{http_code}' https://localhost:18443/)" == 403 ]] || sai "cổng HTTPS trong tiệm lách được khóa mạng nhà"
[[ "$(stat -c %a .env)" == 600 ]] || sai "tệp .env bị nới quyền đọc"
DOI=(-H 'x-ung-dung: 1' -H 'content-type: application/json')
curl -s -c "$LAM/banh" -o /dev/null -H 'x-forwarded-for: 198.51.100.7' "${DOI[@]}" -d "{\"ten_dang_nhap\":\"chu\",\"mat_khau\":\"$MK\"}" http://127.0.0.1:13300/api/dang-nhap
PHIEN="$(awk '$6 == "phien" { print $7 }' "$LAM/banh")"
[[ "$(tu 198.51.100.7 /api/doi-mat-khau "${DOI[@]}" -b "phien=$PHIEN" -d "{\"cu\":\"$MK\",\"moi\":\"123456\"}")" == 200 ]] || sai "không đổi được sang mật khẩu thử"
if thu tat; then sai "còn mật khẩu 123456 mà vẫn tắt được chế độ thử"; fi
[[ "$(tu 203.0.113.7 /)" == 403 ]] || sai "từ chối tắt mà lại mở khóa mạng"
echo 198.51.100.8 >"$LAM/mang-nha"
touch "$LAM/docker-hong"
if thu mang; then sai "app không lên lại mà vẫn báo đổi mạng nhà xong"; fi
rm "$LAM/docker-hong"
# Lần trước đã ghi địa chỉ mới vào .env nhưng app chưa theo; app lại trả lời trễ vài lần đầu.
printf 'x\nx\nx\n' >"$LAM/tre"
thu mang
[[ "$(tu 198.51.100.8 /)" == 200 && "$(tu 198.51.100.7 /)" == 403 ]] || sai "mạng nhà đổi địa chỉ mà khóa không đổi theo"
[[ "$(tu 198.51.100.8 /api/doi-mat-khau "${DOI[@]}" -b "phien=$PHIEN" -d "{\"cu\":\"123456\",\"moi\":\"$MK\"}")" == 200 ]] || sai "không đổi lại được mật khẩu dài"
# Mở cho cả internet rồi khóa lại: máy lạ vào được bằng 123456, khóa lại là bị đuổi, chủ không bị cướp tài khoản.
vao_la() { curl -s -c "$LAM/banh-la" -o /dev/null -w '%{http_code}' -H 'x-forwarded-for: 203.0.113.7' "${DOI[@]}" -d "{\"ten_dang_nhap\":\"chu\",\"mat_khau\":\"$1\"}" http://127.0.0.1:13300/api/dang-nhap; }
thu mo
[[ "$(thu xem)" == *"mở cho cả internet"* && "$(tu 203.0.113.7 /)" == 200 && "$(vao_la "$MK")" == 200 ]] || sai "không mở được cho cả internet"
LA_PHIEN="$(awk '$6 == "phien" { print $7 }' "$LAM/banh-la")"
[[ "$(tu 203.0.113.7 /api/toi -b "phien=$LA_PHIEN")" == 200 ]] || sai "máy ngoài mạng nhà không dùng được app"
[[ "$(tu 203.0.113.7 /api/doi-mat-khau "${DOI[@]}" -b "phien=$LA_PHIEN" -d "{\"cu\":\"$MK\",\"moi\":\"mat-khau-cua-nguoi-la\"}")" == 403 ]] || sai "người lạ đổi được mật khẩu của chủ"
thu bat
[[ "$(tu 203.0.113.7 /)" == 403 && "$(tu 198.51.100.8 /api/toi -b "phien=$LA_PHIEN")" == 401 ]] || sai "khóa về mạng nhà mà chưa đuổi hết máy lạ"
touch "$LAM/docker-hong"
if thu tat; then sai "app không lên lại mà vẫn báo tắt xong"; fi
rm "$LAM/docker-hong"
[[ "$(thu xem)" == *"đang BẬT"* ]] || sai "lệnh xem báo sai lúc tắt dở dang"
thu tat
[[ "$(thu xem)" == *"đang TẮT"* ]] || sai "lệnh xem báo sai sau khi tắt"
[[ "$(tu 203.0.113.7 /)" == 200 && "$(tu 198.51.100.8 /api/toi -b "phien=$PHIEN")" == 401 ]] || sai "tắt chế độ thử mà chưa trở lại như cũ"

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

buoc "Bản mới làm mất dữ liệu: lệnh cập nhật tự trả sổ về đúng như trước rồi mở lại bản cũ"
sau "insert into nhom_hang (ten) values ('Nhóm phải còn')"
con() { [[ "$(vao)" == 200 && "$(ban)" == "$CU" && "$(git rev-parse HEAD)" == "$GOC" && ! -e .dang-cap-nhat && "$(sau "select count(*) from nhom_hang where ten = 'Nhóm phải còn'")" == 1 && "$(sau "select count(*) from phien_ban_csdl where ten like '09%'")" == 0 ]]; }
HONG="$(sua "echo \"delete from nhom_hang where ten = 'Nhóm phải còn';\" >server/migrations/0900_mat.sql && git add server" 'ban lam mat du lieu')"
git checkout -q --detach "$GOC"
if van-hanh/cap-nhat.sh "$HONG"; then sai "bản làm mất dữ liệu mà lệnh báo thành công"; fi
con || sai "sổ không trở lại như trước khi cập nhật"
grep -q 'Bảng nhom_hang: 1 dòng cũ bị mất' nhat-ky-kiem-du-lieu.txt || sai "không ghi rõ bảng nào mất dòng"
[[ "$(sau "select count(*) from pg_database where datname like 'so_quay_hong_%'")" == 1 ]] || sai "không giữ lại sổ bị hỏng để xem"

buoc "Bản mới nâng cấp dở dang thì lỗi: phần đã đổi cũng được trả về"
HONG="$(sua "echo 'create table bang_do_dang (a int);' >server/migrations/0901_mot.sql && echo 'select khong_co_ham_nay();' >server/migrations/0902_hai.sql && git add server" 'ban nang cap do dang')"
git checkout -q --detach "$GOC"
if van-hanh/cap-nhat.sh "$HONG"; then sai "nâng cấp lỗi mà lệnh báo thành công"; fi
con && [[ -z "$(sau "select to_regclass('bang_do_dang')")" ]] || sai "nâng cấp dở dang mà sổ không trở lại như trước"

buoc "Mất điện giữa lúc nâng cấp: app mở lên cũng không ghi được vào sổ sắp bỏ, chạy lại lệnh là như cũ"
echo "$GOC" >.dang-cap-nhat
git checkout -q --detach "$HONG"
docker compose stop app
docker compose run --rm -T --no-deps --entrypoint /van-hanh/kiem-du-lieu.sh saoluu giu </dev/null
docker compose up -d --no-build app
sleep 5
[[ "$(goi -o /dev/null -w '%{http_code}' "$API/san-sang")" != 200 ]] || sai "đang nâng cấp dở mà app vẫn nhận đơn"
van-hanh/cap-nhat.sh "$GOC"
con || sai "bị ngắt giữa chừng mà app cũ không lên lại"

buoc "Mất điện khi vừa dựng xong bản mới: gõ lệnh mở app thì vẫn là app cũ, sổ thật chưa bị đụng tới"
HONG="$(sua "echo \"delete from nhom_hang where ten = 'Nhóm phải còn';\" >server/migrations/0903_mat.sql && git add server" 'ban lam mat du lieu, bi ngat')"
echo "$GOC" >.dang-cap-nhat
BAN_APP=cho docker compose build --quiet
docker compose up -d --no-build
docker compose up -d --no-build --wait --wait-timeout 180 app # đợi riêng app: hộp gac không có kiểm sức khỏe nên --wait cho cả bộ luôn báo lỗi
[[ "$(ban)" == "$CU" && "$(sau "select count(*) from nhom_hang where ten = 'Nhóm phải còn'")" == 1 ]] || sai "app mới lên và nâng cấp sổ thật mà chưa kiểm"
van-hanh/cap-nhat.sh "$GOC"
con || sai "bị ngắt lúc vừa dựng xong mà chạy lại không về như cũ"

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
grep -q 'KẾT QUẢ: KHÔNG MẤT DỮ LIỆU' nhat-ky-kiem-du-lieu.txt || sai "không ghi kết quả kiểm mất dữ liệu"
[[ "$(stat -c %a nhat-ky-kiem-du-lieu.txt)" == 600 ]] || sai "người khác trên máy đọc được số tiền trong kết quả kiểm"
[[ "$(sau "select count(*) from pg_database where datname like '%ban_giu'") $(sau "select count(*) from nhom_hang where ten = 'Nhóm phải còn'")" == '0 1' ]] || sai "còn sót bản giữ, hoặc mất dữ liệu"
grep -q HONG nhat-ky-cap-nhat.txt || sai "không ghi lần hỏng"

trap - EXIT
docker compose down -v --remove-orphans >/dev/null 2>&1
echo
echo "ĐẠT: cài, cập nhật, quay về đều đúng."
