#!/usr/bin/env python3
"""Đọc bảng chấm (vong-N.txt), tính điểm theo bộ tiêu chí cấp 4 và in ra Markdown.

Mỗi dòng: mã | điểm (0, 1, 2, C = chờ chủ cửa hàng, - = không áp dụng) | bằng chứng | mức độ | hậu quả | cách sửa
Điểm C tính 0 ở tử số và 2 ở mẫu số: cách hiểu chặt nhất.
"""
import sys

PHAN = [("Bảo mật và đăng nhập", 20, 39), ("Nghiệp vụ bán hàng, tiền, kho", 35, 25), ("Dữ liệu và độ tin cậy", 15, 19), ("Kiến trúc và chất lượng mã", 8, 17), ("Giao diện và thao tác", 8, 13), ("Vận hành", 4, 12), ("Kiểm thử", 10, 13)]
LIET = {"1.1", "1.7", "1.8", "1.11", "1.12", "1.14", "2.1", "2.2", "2.3", "3.1", "3.2"}
diem = {}
for dong in open(sys.argv[1], encoding="utf-8"):
    o = [x.strip() for x in dong.rstrip("\n").split("|")]
    if len(o) >= 3 and o[0][:1].isdigit():
        assert o[0] not in diem, f"trùng {o[0]}"
        diem[o[0]] = o[1:] + [""] * (6 - len(o))
for i, (_, _, n) in enumerate(PHAN, 1):
    thieu = [f"{i}.{k}" for k in range(1, n + 1) if f"{i}.{k}" not in diem]
    if thieu:
        sys.exit(f"Chưa chấm: {', '.join(thieu)}")
tong, duoi = 0.0, []
print("| Phần | Tên | Trọng số | Điểm đạt / tối đa | Tỉ lệ | Điểm phần |\n|---|---|---|---|---|---|")
for i, (ten, ts, n) in enumerate(PHAN, 1):
    d = [diem[f"{i}.{k}"][0] for k in range(1, n + 1)]
    co = [x for x in d if x != "-"]
    dat, mx = sum(int(x) for x in co if x.isdigit()), 2 * len(co)
    tong += dat / mx * ts
    if dat / mx < 0.85:
        duoi.append(str(i))
    print(f"| {i} | {ten} | {ts} | {dat} / {mx} | {dat / mx:.1%} | {dat / mx * ts:.2f} |")
print(f"| | **Tổng** | 100 | | | **{tong:.2f}** |\n")
liet = [k for k in sorted(LIET, key=lambda x: [int(y) for y in x.split('.')]) if diem[k][0] != "2"]
khong = [k for k, v in diem.items() if v[0] == "0"]
p2 = [k for k, v in diem.items() if k.startswith("2.") and v[0] not in ("2", "-")]
print(f"- Tiêu chí liệt chưa đủ 2 điểm: {', '.join(liet) or 'không'}")
print(f"- Phần 2 chưa tối đa vì: {', '.join(p2) or 'không'}")
print(f"- Tiêu chí 0 điểm: {', '.join(khong) or 'không'}")
print(f"- Phần dưới 85%: {', '.join(duoi) or 'không'}")
print(f"- Chờ chủ cửa hàng: {', '.join(k for k, v in diem.items() if v[0] == 'C') or 'không'}\n")
print("## Từng tiêu chí\n\n| Mã | Điểm | Bằng chứng |\n|---|---|---|")
for k, v in diem.items():
    print(f"| {k}{' (LIỆT)' if k in LIET else ''} | {'chờ chủ' if v[0] == 'C' else v[0]} | {v[1]} |")
print("\n## Điểm chưa đạt\n\n| Mã | Mức độ | Hậu quả nếu để nguyên | Cách sửa |\n|---|---|---|---|")
for k, v in diem.items():
    if v[0] not in ("2", "-"):
        print(f"| {k} | {v[2]} | {v[3]} | {v[4]} |")
