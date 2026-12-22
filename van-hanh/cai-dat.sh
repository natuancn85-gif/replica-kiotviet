#!/usr/bin/env bash
# Cài máy chủ Sổ Quầy lần đầu bằng Docker. Chạy lại bao nhiêu lần cũng được: tệp .env và dữ liệu đã có thì giữ nguyên.
# Cách dùng: van-hanh/cai-dat.sh        (đứng ở thư mục có tệp compose.yaml)
set -euo pipefail
# Docker Desktop trên Mac không phải lúc nào cũng có sẵn trong PATH (cửa sổ không mở từ Terminal, lịch tự chạy).
command -v docker >/dev/null 2>&1 || export PATH="$PATH:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"
cd "$(dirname "$0")/.."
noi() { printf '\n%s\n' "$*"; }
hong() { printf '\nLỖI: %s\n' "$*" >&2; exit 1; }
ngau() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

docker info >/dev/null 2>&1 || hong "Docker chưa chạy. Mở ứng dụng Docker Desktop, đợi biểu tượng cá voi đứng yên rồi chạy lại lệnh này."
docker compose version >/dev/null 2>&1 || hong "Máy chưa có Docker Compose. Cập nhật Docker Desktop lên bản mới."

if [[ ! -f .env ]]; then
  noi "Bước 1 trên 4. Tạo cấu hình với mật khẩu và khóa ngẫu nhiên"
  docker build -q -t so-quay-csdl:16 van-hanh >/dev/null
  if [[ ! -f khoa-phuc-hoi.txt ]]; then
    (umask 077 && docker run --rm --entrypoint age-keygen so-quay-csdl:16 >khoa-phuc-hoi.txt 2>/dev/null)
  fi
  KHOA="$(sed -n 's/^# public key: //p' khoa-phuc-hoi.txt)"
  [[ "$KHOA" == age1* ]] || hong "Không tạo được khóa sao lưu"
  (
    umask 077
    cat >.env <<ENV
MAT_KHAU_CSDL=$(ngau 24)
KHOA_MA_HOA=$(ngau 32)
KHOA_SAO_LUU=$KHOA
TEN_MIEN=${TEN_MIEN:-localhost}
HTTPS_KIEU=${HTTPS_KIEU:-internal}
THU_MUC_NGOAI=${THU_MUC_NGOAI:-./sao-luu-ngoai}
CANH_BAO_URL=${CANH_BAO_URL:-}
TEN_BO=${TEN_BO:-so-quay}
CONG_HTTP=${CONG_HTTP:-80}
CONG_HTTPS=${CONG_HTTPS:-443}
CONG_DUONG_HAM=${CONG_DUONG_HAM:-3300}
ENV
  )
else
  noi "Bước 1 trên 4. Đã có tệp .env, giữ nguyên"
fi

noi "Bước 2 trên 4. Dựng gói cài, lần đầu mất vài phút"
docker compose build --quiet csdl app cong
mkdir -p sao-luu
NGOAI="$(sed -n 's/^THU_MUC_NGOAI=//p' .env)"
mkdir -p "${NGOAI:-./sao-luu-ngoai}"
# Hộp sao lưu chạy bằng người dùng thường nên cần được ghi vào hai thư mục này.
docker compose run --rm --no-deps -T --user root --entrypoint chown saoluu postgres:postgres /sao-luu /ngoai >/dev/null </dev/null

noi "Bước 3 trên 4. Bật máy chủ"
docker compose up -d --wait --wait-timeout 240 csdl app
docker compose up -d
if [[ -z "$(docker compose exec -T csdl psql -qAtX -U so_quay -d so_quay -c 'select 1 from nguoi_dung limit 1' </dev/null)" ]]; then
  noi "Bước 4 trên 4. Đặt mật khẩu cho tài khoản chủ cửa hàng, tên đăng nhập là: chu"
  if [[ -t 0 ]]; then docker compose exec app node --import tsx server/tao-chu.ts chu "Chủ cửa hàng"
  else docker compose exec -T app node --import tsx server/tao-chu.ts chu "Chủ cửa hàng"; fi
else
  noi "Bước 4 trên 4. Đã có tài khoản, bỏ qua"
fi
MIEN="$(sed -n 's/^TEN_MIEN=//p' .env)"
CONG="$(sed -n 's/^CONG_HTTPS=//p' .env)"
[[ "${CONG:-443}" == 443 ]] || MIEN="$MIEN:$CONG"
noi "XONG. Mở trình duyệt vào https://$MIEN"
if [[ -f khoa-phuc-hoi.txt ]]; then
  noi "VIỆC PHẢI LÀM NGAY: chép tệp khoa-phuc-hoi.txt ra USB và cất nơi an toàn, rồi xóa tệp đó khỏi máy này. Mất tệp này thì không mở được bản sao lưu nào."
fi
