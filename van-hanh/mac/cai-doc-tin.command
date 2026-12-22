#!/bin/bash
# Cài chương trình đọc tin ngân hàng trên máy Mac chạy Sổ Quầy. Mở bằng cách bấm đúp trong Finder. Chạy lại bao nhiêu lần cũng được.
set -euo pipefail
cd "$(dirname "$0")"
TEN="Doc Tin Ngan Hang"
MA=vn.soquay.doctin
UD="$HOME/Applications/$TEN.app"
KHO="$HOME/Library/Application Support/SoQuay"
VIEC="$HOME/Library/LaunchAgents/$MA.plist"

dung() {
  echo
  echo "DỪNG LẠI: $1"
  read -r -p "Bấm phím Enter để đóng." _ || true
  exit 1
}
[ "$(uname)" = Darwin ] || dung "Chương trình này chỉ chạy trên máy Mac."
[ -d "$HOME/Library/Messages" ] || dung "Tài khoản máy này chưa dùng ứng dụng Tin nhắn. Mở Tin nhắn, đăng nhập cùng Apple ID với iPhone rồi chạy lại."

CONG=3300
if [ -f ../../.env ]; then
  c=$(sed -n 's/^CONG_DUONG_HAM=\([0-9]*\).*/\1/p' ../../.env | tail -1)
  CONG=${c:-3300}
fi
echo "Bước 1 trên 4: xem Sổ Quầy có đang chạy không"
curl -fsS --max-time 10 "http://127.0.0.1:$CONG/api/song" >/dev/null || dung "Sổ Quầy chưa chạy ở cổng $CONG. Mở Docker Desktop, đợi 2 phút rồi chạy lại."

echo "Bước 2 trên 4: dán khóa kết nối vào hộp vừa hiện ra"
KHOA=$(osascript -e 'text returned of (display dialog "Dán khóa kết nối vào đây." & return & return & "Lấy khóa trong Sổ Quầy: Chuyển khoản, Cài đặt, bấm Tạo khóa kết nối." default answer "" with hidden answer buttons {"Thôi", "Tiếp tục"} default button 2 cancel button 1 with title "Đọc tin ngân hàng")') || dung "Bạn đã bấm Thôi."
KHOA=$(printf %s "$KHOA" | tr -d '[:space:]')
[[ $KHOA =~ ^[A-Za-z0-9_-]{43}$ ]] || dung "Khóa chưa đúng. Khóa gồm 43 chữ và số. Hãy tạo khóa mới trong app, bấm Chép khóa rồi chạy lại."

umask 077
mkdir -p "$KHO"
chmod 700 "$KHO"
cat >"$KHO/goi.conf" <<EOF
url = "http://127.0.0.1:$CONG/api/tien-ve/nhan"
header = "authorization: Bearer $KHOA"
header = "content-type: application/json"
header = "x-ung-dung: 1"
silent
noproxy = "*"
max-time = 20
EOF
KHOA=

echo "Bước 3 trên 4: cài chương trình"
launchctl bootout "gui/$UID/$MA" 2>/dev/null || true
umask 022
mkdir -p "$HOME/Applications" "$HOME/Library/LaunchAgents"
TAM=$(mktemp -d)
osacompile -l JavaScript -s -o "$TAM/$TEN.app" doc-tin.js
BANG="$TAM/$TEN.app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Delete :CFBundleIdentifier" "$BANG" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string $MA" "$BANG"
/usr/libexec/PlistBuddy -c "Delete :LSUIElement" "$BANG" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$BANG"
codesign --force --sign - "$TAM/$TEN.app"
rm -rf "$UD"
mv "$TAM/$TEN.app" "$UD"
rmdir "$TAM"
cat >"$VIEC" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$MA</string>
  <key>ProgramArguments</key><array><string>$UD/Contents/MacOS/applet</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
</dict></plist>
EOF
launchctl bootstrap "gui/$UID" "$VIEC"

echo "Bước 4 trên 4: cấp quyền đọc Tin nhắn"
cat <<EOF

  Hai cửa sổ vừa mở: Cài đặt hệ thống và Finder.
  1. Trong Cài đặt hệ thống, tìm mục Toàn quyền truy cập ổ đĩa (Full Disk Access).
  2. Kéo biểu tượng "$TEN" từ Finder thả vào danh sách đó.
     Nếu tên này có sẵn trong danh sách thì bấm chọn nó, bấm dấu trừ để bỏ ra, rồi kéo vào lại.
  3. Máy hỏi mật khẩu thì bạn tự gõ. Gạt công tắc cạnh tên sang bật.
  Làm xong cứ để cửa sổ này mở, tối đa 10 phút, nó tự báo kết quả.

EOF
open -R "$UD"
open "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles"

TT="$KHO/trang-thai.json"
for _ in $(seq 60); do
  sleep 10
  launchctl kickstart -k "gui/$UID/$MA" >/dev/null 2>&1 || true
  sleep 2
  if grep -q '"app":200' "$TT" 2>/dev/null && grep -q '"loi":""' "$TT"; then
    echo "XONG. Chương trình đã đọc được Tin nhắn và nối được với Sổ Quầy."
    echo "Đóng cửa sổ này được rồi."
    exit 0
  fi
  if grep -q '"app":401' "$TT" 2>/dev/null; then
    echo "Sổ Quầy chưa nhận khóa này. Vào Chuyển khoản, Cài đặt, chọn Tự đọc tin nhắn ngân hàng trên máy chủ rồi bấm Lưu cài đặt."
  else
    echo "Đang chờ bạn cấp quyền..."
  fi
done
dung "Chưa đọc được Tin nhắn. Làm lại bước 4, hoặc chạy lại tệp này."
