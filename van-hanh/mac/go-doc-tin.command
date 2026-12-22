#!/bin/bash
# Gỡ chương trình đọc tin ngân hàng khỏi máy Mac. Tin nhắn và dữ liệu trong Sổ Quầy giữ nguyên.
set -euo pipefail
MA=vn.soquay.doctin
launchctl bootout "gui/$UID/$MA" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/$MA.plist"
rm -rf "$HOME/Applications/Doc Tin Ngan Hang.app"
rm -f "$HOME/Library/Application Support/SoQuay/goi.conf" "$HOME/Library/Application Support/SoQuay/trang-thai.json"
rmdir "$HOME/Library/Application Support/SoQuay" 2>/dev/null || true
echo "Đã gỡ. Bạn mở Cài đặt hệ thống, Quyền riêng tư và bảo mật, Toàn quyền truy cập ổ đĩa, bỏ dòng Doc Tin Ngan Hang ra khỏi danh sách."
