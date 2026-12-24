// Dữ liệu mẫu để chạy thử. Mọi tên, số điện thoại đều bịa.
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MOI_QUYEN } from '../shared/quyen.ts';
import { boDau } from '../shared/tinh.ts';
import { khoiTao } from './app.ts';
import { docUrl } from './cau-hinh.ts';
import { banHang, nhapHang, zBan, zNhap } from './chung-tu.ts';
import { type Db, moDb } from './db.ts';
import { taoMatKhau } from './mat-khau.ts';
import type { NguCanh } from './ngu-canh.ts';
import { taoHang, zHang } from './routes/hang-hoa.ts';

export const MAT_KHAU_MAU = 'chaythu123';

const HANG: [string, string, string, number, number, number, string, [string, number, number][]?][] = [
  // tên, nhóm, đơn vị, giá bán, giá nhập, tồn đầu, mã vạch, đơn vị phụ
  ['Phân Urê 46%', 'Phân bón', 'kg', 12500, 9000, 500, '8930000000017', [['Bao 50kg', 50, 600000]]],
  ['Phân NPK 16-16-8', 'Phân bón', 'kg', 16000, 12200, 800, '8930000000024', [['Bao 50kg', 50, 780000]]],
  ['Phân DAP 18-46', 'Phân bón', 'kg', 24000, 19500, 300, '8930000000031', [['Bao 50kg', 50, 1150000]]],
  ['Phân Kali đỏ', 'Phân bón', 'kg', 15000, 11800, 400, '8930000000048', [['Bao 50kg', 50, 730000]]],
  ['Phân hữu cơ vi sinh', 'Phân bón', 'bao', 145000, 110000, 60, '8930000000055'],
  ['Thuốc trừ sâu sinh học 100ml', 'Thuốc bảo vệ thực vật', 'chai', 35000, 26000, 120, '8930000000062', [['Thùng 40 chai', 40, 1320000]]],
  ['Thuốc trừ nấm 500g', 'Thuốc bảo vệ thực vật', 'gói', 98000, 76000, 80, '8930000000079'],
  ['Thuốc trừ cỏ 900ml', 'Thuốc bảo vệ thực vật', 'chai', 115000, 91000, 45, '8930000000086'],
  ['Hạt giống lúa OM18', 'Hạt giống', 'kg', 28000, 21000, 250, '8930000000093', [['Bao 40kg', 40, 1080000]]],
  ['Hạt giống ngô nếp', 'Hạt giống', 'gói', 42000, 31000, 90, '8930000000109'],
  ['Hạt giống rau muống', 'Hạt giống', 'gói', 12000, 7500, 200, '8930000000116'],
  ['Hạt giống cà chua', 'Hạt giống', 'gói', 25000, 17000, 8, '8930000000123'],
  ['Bình phun thuốc 16 lít', 'Dụng cụ', 'cái', 385000, 295000, 15, '8930000000130'],
  ['Ống tưới 20m', 'Dụng cụ', 'cuộn', 165000, 120000, 25, '8930000000147'],
  ['Găng tay cao su', 'Dụng cụ', 'đôi', 18000, 11000, 150, '8930000000154'],
  ['Cuốc cán gỗ', 'Dụng cụ', 'cái', 95000, 68000, 3, '8930000000161'],
  ['Thức ăn gà 25kg', 'Thức ăn chăn nuôi', 'bao', 298000, 258000, 70, '8930000000178'],
  ['Thức ăn cá 25kg', 'Thức ăn chăn nuôi', 'bao', 345000, 301000, 55, '8930000000185'],
];

export async function napDuLieuMau(db: Db) {
  const mk = await taoMatKhau(MAT_KHAU_MAU);
  const [cn1, cn2] = await db.q<{ id: string; ten: string }>(
    `insert into chi_nhanh (ten, dia_chi, sdt, tao_luc) values ('Chi nhánh Trung tâm','Số 1 đường Mẫu','0900000001', now() - interval '2 minutes'), ('Chi nhánh Ngoại thành','Số 2 đường Mẫu','0900000002', now()) returning id, ten`,
  );
  const nguoi = await db.q<{ id: string; ten: string; ten_dang_nhap: string }>(
    `insert into nguoi_dung (ten_dang_nhap, ten, vai_tro, mat_khau) values ('chu','Chủ cửa hàng','chu',$1), ('quanly','Quản lý mẫu','quan_ly',$1), ('thungan','Thu ngân mẫu','thu_ngan',$1), ('thukho','Thủ kho mẫu','kho',$1), ('ketoan','Kế toán mẫu','ke_toan',$1) returning id, ten, ten_dang_nhap`,
    [mk],
  );
  for (const n of nguoi) {
    await db.q('insert into nguoi_dung_chi_nhanh values ($1,$2)', [n.id, cn1!.id]);
    if (n.ten_dang_nhap !== 'chu')
      await db.q(`insert into nhan_vien (ma, ten, nguoi_dung_id, chi_nhanh_id, chuc_danh, muc_luong) values ($1,$2,$3,$4,$5,$6)`, [
        `NV${n.ten_dang_nhap}`,
        n.ten,
        n.id,
        cn1!.id,
        { quanly: 'Quản lý', thungan: 'Thu ngân', thukho: 'Thủ kho', ketoan: 'Kế toán' }[n.ten_dang_nhap],
        n.ten_dang_nhap === 'quanly' ? 350000 : 250000,
      ]);
    if (n.ten_dang_nhap === 'quanly') await db.q('insert into nguoi_dung_chi_nhanh values ($1,$2)', [n.id, cn2!.id]);
  }
  await db.q('insert into nhan_vien_chi_nhanh select id, chi_nhanh_id from nhan_vien');
  await db.q(
    `insert into ca_truc (ten, bat_dau, ket_thuc, cong) values ('Sáng','07:00','11:30',0.5), ('Chiều','13:00','17:30',0.5), ('Cả ngày','07:30','17:30',1)`,
  );
  await db.q(
    `insert into thiet_lap values ('ten_cua_hang','"Cửa hàng chạy thử"'), ('dia_chi','"Số 1 đường Mẫu"'), ('sdt','"0900000001"') on conflict do nothing`,
  );
  const [bg] = await db.q(`insert into bang_gia (ten) values ('Giá sỉ') returning id`);
  const c: NguCanh = {
    db,
    cn: cn1!.id,
    nd: { id: nguoi[0]!.id, ten: 'Chủ cửa hàng', tenDangNhap: 'chu', vaiTro: 'chu', quyen: new Set(MOI_QUYEN), chiNhanh: [] },
  };
  const nhom = new Map<string, string>();
  for (const ten of new Set(HANG.map((h) => h[1])))
    nhom.set(ten, (await db.q<{ id: string }>('insert into nhom_hang (ten) values ($1) returning id', [ten]))[0]!.id);
  for (const [ten, n, dv, gia, nhap, ton, vach, phu] of HANG) {
    const id = await db.tx((t) =>
      taoHang(
        t,
        c,
        zHang.parse({
          ma: '',
          ten,
          loai: 'hang',
          nhom_id: nhom.get(n),
          thuong_hieu: '',
          vi_tri: '',
          mo_ta: '',
          ton_min: 10,
          ton_max: 0,
          don_vi: dv,
          gia_ban: gia,
          ma_vach: vach,
          ton_dau: ton,
          gia_von_dau: nhap,
          don_vi_phu: (phu ?? []).map(([t2, q, g]) => ({ ten: t2, quy_doi: q, gia_ban: g, ma_vach: null })),
        }),
      ),
    );
    if (n === 'Phân bón')
      await db.q('insert into bang_gia_dong select $1, id, round(gia_ban * 0.95 / 500) * 500 from don_vi_tinh where hang_hoa_id = $2', [bg!.id, id]);
  }
  await db.tx((t) =>
    taoHang(
      t,
      c,
      zHang.parse({
        ma: 'GIAOHANG',
        ten: 'Công giao hàng',
        loai: 'dich_vu',
        thuong_hieu: '',
        vi_tri: '',
        mo_ta: '',
        ton_min: 0,
        ton_max: 0,
        don_vi: 'lần',
        gia_ban: 30000,
        ma_vach: null,
        ton_dau: 0,
        gia_von_dau: 0,
        don_vi_phu: [],
      }),
    ),
  );

  const them = async (loai: string, ma: string, ten: string, sdt: string) =>
    (
      await db.q<{ id: string }>('insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, sdt) values ($1,$2,$3,$4,$5,$6) returning id', [
        loai,
        cn1!.id,
        ma,
        ten,
        boDau(`${ten} ${ma} ${sdt}`),
        sdt,
      ])
    )[0]!.id;
  const k1 = await them('khach', 'KHM01', 'Khách mẫu Bình', '0912000001');
  await them('khach', 'KHM02', 'Khách mẫu Lan', '0912000002');
  await them('khach', 'KHM03', 'Hợp tác xã mẫu', '0912000003');
  const n1 = await them('ncc', 'NCCM01', 'Công ty phân bón mẫu', '0913000001');
  await them('ncc', 'NCCM02', 'Đại lý hạt giống mẫu', '0913000002');

  const dv = await db.q<{ id: string; gia_ban: number; la_goc: boolean; ten: string }>(
    'select d.id, d.gia_ban, d.la_goc, h.ten from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id',
  );
  const lay = (ten: string, goc = true) => dv.find((d) => d.ten.startsWith(ten) && d.la_goc === goc)!;
  await nhapHang(
    c,
    zNhap.parse({
      khoa_lap: randomUUID(),
      hoan_thanh: true,
      ncc_id: n1,
      chi_phi: 50000,
      da_tra: 1000000,
      cho_quy_am: true,
      dong: [{ don_vi_id: lay('Phân Urê', false).id, so_luong: 4, don_gia: 460000 }],
    }),
  );
  // Một hàng theo lô, một máy theo serial có bảo hành, một combo, một hàng tự sản xuất.
  const them1 = (o: Record<string, unknown>) => db.tx((t) => taoHang(t, c, zHang.parse({ don_vi: 'cái', gia_ban: 0, ...o })));
  const dvCua = async (id: string) => (await db.q<{ id: string }>('select id from don_vi_tinh where hang_hoa_id = $1 and la_goc', [id]))[0]!.id;
  const ngay = (n: number) => new Date(Date.now() + (n * 24 + 7) * 3600_000).toISOString().slice(0, 10);
  const lo = await them1({ ma: 'LO001', ten: 'Thuốc trừ bệnh theo lô 500ml', don_vi: 'chai', gia_ban: 145000, theo_doi: 'lo' });
  const may = await them1({ ma: 'MAY001', ten: 'Máy phun thuốc 20 lít', gia_ban: 2350000, theo_doi: 'serial', bao_hanh: 12, bao_tri: 6 });
  await them1({
    ma: 'CB001',
    ten: 'Combo chăm rau',
    don_vi: 'bộ',
    loai: 'combo',
    gia_ban: 210000,
    thanh_phan: [
      { hang_hoa_id: lo, so_luong: 1 },
      {
        hang_hoa_id: await db.q('select hang_hoa_id as id from don_vi_tinh where id = $1', [lay('Hạt giống rau').id]).then((r) => r[0]!.id),
        so_luong: 2,
      },
    ],
  });
  await them1({
    ma: 'TRON01',
    ten: 'Phân trộn sẵn',
    don_vi: 'kg',
    gia_ban: 14000,
    san_xuat: true,
    thanh_phan: [
      { hang_hoa_id: await db.q('select hang_hoa_id as id from don_vi_tinh where id = $1', [lay('Phân Urê').id]).then((r) => r[0]!.id), so_luong: 1 },
    ],
  });
  await nhapHang(
    c,
    zNhap.parse({
      khoa_lap: randomUUID(),
      hoan_thanh: true,
      ncc_id: n1,
      da_tra: 0,
      dong: [
        {
          don_vi_id: await dvCua(lo),
          so_luong: 30,
          don_gia: 98000,
          lo: [
            { so_lo: 'L2601', han_dung: ngay(20), so_luong: 10 },
            { so_lo: 'L2609', han_dung: ngay(300), so_luong: 20 },
          ],
        },
        { don_vi_id: await dvCua(may), so_luong: 3, don_gia: 1800000, lo: ['SN1001', 'SN1002', 'SN1003'].map((so_lo) => ({ so_lo, so_luong: 1 })) },
      ],
    }),
  );
  await them('giao_hang', 'GHM01', 'Xe ôm mẫu', '0914000001');

  const ban = (dong: [string, number][], khach?: string, tra?: number) => {
    const d = dong.map(([t, sl]) => ({ don_vi_id: lay(t).id, so_luong: sl, don_gia: lay(t).gia_ban }));
    const tong = d.reduce((a, x) => a + x.don_gia * x.so_luong, 0);
    return banHang(
      c,
      zBan.parse({ khoa_lap: randomUUID(), khach_id: khach, dong: d, thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: tra ?? tong }] }),
    );
  };
  await ban([
    ['Phân Urê', 20],
    ['Găng tay', 2],
  ]);
  await ban([
    ['Thuốc trừ sâu', 3],
    ['Hạt giống rau', 5],
  ]);
  await ban([['Thức ăn gà', 2]], k1, 300000);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = await moDb({ url: docUrl(), thuMuc: 'du-lieu' });
  await khoiTao(db);
  if ((await db.q('select 1 from nguoi_dung limit 1')).length) console.log('Đã có dữ liệu, không nạp nữa');
  else {
    await napDuLieuMau(db);
    console.log(`Đã nạp dữ liệu mẫu. Đăng nhập: chu / ${MAT_KHAU_MAU}`);
  }
  await db.dong();
}
