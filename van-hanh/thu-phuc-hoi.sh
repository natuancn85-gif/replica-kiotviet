#!/usr/bin/env bash
# Thử phục hồi một bản sao lưu vào cơ sở dữ liệu tạm rồi xóa đi. Không đụng dữ liệu đang chạy.
# Cách dùng: KHOA_RIENG=/khoa/khoa-phuc-hoi.txt thu-phuc-hoi.sh [tệp .age, bỏ trống là bản mới nhất]
# shellcheck source=van-hanh/chung.sh
. "$(dirname "$0")/chung.sh"
can_khoa_rieng
TEP="${1:-$(find "$THU_MUC" -maxdepth 1 -name 'so-quay-*.age' | sort | tail -1)}"
[[ -r "$TEP" ]] || hong "Không thấy bản sao lưu nào trong $THU_MUC"
THU="thu_phuc_hoi_$$"
KQ=hong
trap 'dropdb --if-exists "$THU" 2>/dev/null; don; [[ $KQ == tot ]] || ghi "thu_phuc_hoi | $(basename "$TEP") | HONG"' EXIT
DAU=$SECONDS
tam
# age kiểm từng khối khi giải mã: hỏng một byte là dừng ngay.
age -d -i "$KHOA_RIENG" -o "$TAM/goi.tar" "$TEP" || hong "Bản sao lưu bị hỏng hoặc không đúng khóa: $TEP"
tar -C "$TAM" -xf "$TAM/goi.tar"
createdb "$THU"
pg_restore --no-owner --exit-on-error -d "$THU" "$TAM/du-lieu.dump" || hong "Không nạp lại được bản sao lưu"
dem_dong "$THU" >"$TAM/dem-lai.txt"
diff "$TAM/dem.txt" "$TAM/dem-lai.txt" >&2 || hong "Phục hồi không đủ dòng hoặc sai nội dung"
KQ=tot
GIAY=$((SECONDS - DAU))
ghi "thu_phuc_hoi | $(basename "$TEP") | tot | $(wc -l <"$TAM/dem.txt" | tr -d ' ') bang | $GIAY giay"
echo "Phục hồi thử thành công: $(wc -l <"$TAM/dem.txt" | tr -d ' ') bảng khớp từng dòng, mất $GIAY giây."
