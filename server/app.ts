import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { ZodError } from 'zod';
import { MOI_QUYEN, type Quyen } from '../shared/quyen.ts';
import type { CauHinh } from './cau-hinh.ts';
import { CONG_KHAI, chiHttps, DoLuong, doYeuCau, gioiHan } from './chan.ts';
import { chiMangNha, khoaLucMo } from './che-do-thu.ts';
import type { Db } from './db.ts';
import { chiTietLoi, ghiMay } from './ghi-may.ts';
import { Loi } from './loi.ts';
import type { Bien } from './ngu-canh.ts';
import { routeBangGia } from './routes/bang-gia.ts';
import { routeBaoCao } from './routes/bao-cao.ts';
import { routeBaoCaoHang } from './routes/bao-cao-hang.ts';
import { routeBaoCaoNguon } from './routes/bao-cao-nguon.ts';
import { routeBaoHanh } from './routes/bao-hanh.ts';
import { routeCa } from './routes/ca.ts';
import { ghiXuat } from './routes/chung.ts';
import { routeChungTu } from './routes/chung-tu.ts';
import { batDangNhap, routeDangNhap, routeToi } from './routes/dang-nhap.ts';
import { routeDanhBa } from './routes/danh-ba.ts';
import { routeDanhMucHang } from './routes/danh-muc-hang.ts';
import { routeDichVu } from './routes/dich-vu.ts';
import { routeDoiTac } from './routes/doi-tac.ts';
import { routeGiaoHang } from './routes/giao-hang.ts';
import { routeHangHoa } from './routes/hang-hoa.ts';
import { routeKhoanPhu } from './routes/khoan-phu.ts';
import { routeKhuyenMai } from './routes/khuyen-mai.ts';
import { routeLienQuan } from './routes/lien-quan.ts';
import { routeMauLuong } from './routes/mau-luong.ts';
import { routeMay } from './routes/may.ts';
import { routeNguoiDung } from './routes/nguoi-dung.ts';
import { routeNhanVien } from './routes/nhan-vien.ts';
import { routePhanTich } from './routes/phan-tich.ts';
import { routePhieuHang } from './routes/phieu-hang.ts';
import { routeQuay } from './routes/quay.ts';
import { routeSoQuy } from './routes/so-quy.ts';
import { routeThietLap } from './routes/thiet-lap.ts';
import { routeThue } from './routes/thue.ts';
import { routeNhanTien, routeTienVe } from './routes/tien-ve.ts';
import { routeVanHanh } from './routes/van-hanh.ts';
import { routeVoucher } from './routes/voucher.ts';
import { routeZalo } from './routes/zalo.ts';
import { routeTrangDiem } from './trang-diem.ts';
import { type GoiMang, zaloGia } from './zalo-goi.ts';

const TRUNG: Record<string, string> = {
  hang_hoa_ma_key: 'Mã hàng đã có',
  don_vi_tinh_ma_vach_key: 'Mã vạch đã có ở hàng khác',
  don_vi_tinh_hang_hoa_id_lower_idx: 'Đơn vị tính bị trùng tên',
  doi_tac_ma_key: 'Mã đã có',
  doi_tac_loai_chi_nhanh_id_sdt_idx: 'Số điện thoại đã có ở chi nhánh này',
  nhom_hang_ten_key: 'Tên nhóm đã có',
  bang_gia_ten_key: 'Tên bảng giá đã có',
  nguoi_dung_ten_dang_nhap_key: 'Tên đăng nhập đã có',
  chi_nhanh_ten_key: 'Tên chi nhánh đã có',
  tai_khoan_quy_ten_key: 'Tên tài khoản đã có',
  voucher_ma_key: 'Mã voucher đã có',
  khuyen_mai_ma_key: 'Mã chương trình đã có',
  dot_voucher_ma_key: 'Mã đợt voucher đã có',
  mau_in_loai_ten_key: 'Tên mẫu in đã có',
  vai_tro_ten_idx: 'Tên vai trò đã có',
  nhom_khach_ten_key: 'Tên nhóm khách đã có',
  nhom_ncc_ten_key: 'Tên nhóm nhà cung cấp đã có',
  nhom_dieu_kien_ten_key: 'Tên nhóm theo điều kiện đã có',
  doi_tac_cung_la_id_key: 'Nhà cung cấp này đã nối với khách khác',
  nhan_vien_ma_key: 'Mã nhân viên đã có',
  nhan_vien_nguoi_dung_id_key: 'Tài khoản đăng nhập này đã gắn với nhân viên khác',
  khoan_phu_loai_ten_key: 'Tên khoản đã có',
  bang_hoa_hong_ten_key: 'Tên bảng hoa hồng đã có',
  mau_luong_ten_key: 'Tên mẫu lương đã có',
  loai_thu_chi_chieu_ten_key: 'Tên loại thu chi đã có',
};

export interface TuyChon {
  dist?: string;
  cauHinh: CauHinh;
  /** Đang tắt máy chủ: báo chưa sẵn sàng để máy trung gian thôi gửi yêu cầu mới. */
  dangTat?: () => boolean;
  do?: DoLuong;
  /** Đường gọi tới Zalo. Bỏ trống thì dùng Zalo giả, không có gì ra khỏi máy. */
  zalo?: GoiMang;
}

/** Lỗi của PostgreSQL do dữ liệu gửi lên sai kiểu, quá dài, quá lớn hoặc sai ràng buộc: là lỗi của người gửi, không phải của máy chủ. */
const laDuLieuXau = (ma = '') => ma.startsWith('22') || ma === '23514' || ma === '23502';

/** Địa chỉ thô có đoạn `.` hoặc `..`, kể cả viết bằng mã %2e hay dùng dấu gạch chéo ngược. */
export const coDiLui = (url: string) => /(^|[\\/])(\.|%2e){1,2}([\\/]|$)/i.test(url.split(/[?#]/)[0]!);

export function taoApp(db: Db, o: TuyChon) {
  const app = new Hono<Bien>();
  const dem = o.do ?? new DoLuong();
  app.use(
    doYeuCau(dem),
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      strictTransportSecurity: 'max-age=31536000; includeSubDomains',
      referrerPolicy: 'same-origin',
      permissionsPolicy: { camera: ['self'], microphone: [], geolocation: [], payment: [] },
    }),
    chiMangNha(o.cauHinh.mangNha),
    gioiHan({ phut: o.cauHinh.gioiHanPhut, tinProxy: o.cauHinh.tinProxy }),
    // Địa chỉ như /diem/../api/... bị rút gọn thành /api/... trước khi vào app. Nơi chỉ mở riêng một phần ra internet sẽ bị lách, nên từ chối luôn.
    async (c, next) => {
      const tho = (c.env as { incoming?: { url?: string } } | undefined)?.incoming?.url ?? '';
      if (coDiLui(tho)) throw new Loi(400, 'Địa chỉ không hợp lệ');
      await next();
    },
    chiHttps(o.cauHinh.tinProxy),
  );
  app.onError((e, c) => {
    if (e instanceof Loi) return c.json({ ...e.kem, loi: e.message }, e.trangThai);
    if (e instanceof ZodError) {
      const i = e.issues[0];
      const tuViet = /[À-ỹ]/.test(i?.message ?? '');
      return c.json({ loi: tuViet ? i?.message : `Dữ liệu chưa đúng ở ô ${i?.path.join('.') || 'gửi lên'}. Hãy xem lại rồi gửi lại` }, 400);
    }
    if (e instanceof SyntaxError) return c.json({ loi: 'Dữ liệu gửi lên không đọc được' }, 400);
    const pg = e as { code?: string; constraint?: string; message?: string };
    if (pg.code === '23505') return c.json({ loi: TRUNG[pg.constraint ?? ''] ?? 'Dữ liệu bị trùng' }, 409);
    // Cùng một mã lỗi cho hai chuyện ngược nhau: ghi kèm một mục vừa bị người khác xóa, và xóa một mục đang có nơi dùng.
    if (pg.code === '23503' && /^insert or update/.test(pg.message ?? ''))
      return c.json({ loi: 'Có mục vừa chọn không còn trong danh mục, người khác vừa xóa. Hãy tải lại trang rồi chọn lại' }, 409);
    if (pg.code === '23503' || pg.code === '23001') return c.json({ loi: 'Đã có dữ liệu liên quan nên không xóa được. Hãy chọn ngừng sử dụng' }, 409);
    if (pg.code === 'P0S01') return c.json({ loi: `Sổ đã khóa đến hết ngày ${pg.message}. Chủ cửa hàng mở khóa ở Thiết lập, mục Khóa sổ` }, 409);
    if (laDuLieuXau(pg.code)) {
      ghiMay('canh_bao', 'du_lieu_xau', { ma: c.get('maYeuCau'), ma_loi: pg.code, rang_buoc: pg.constraint });
      return c.json({ loi: 'Dữ liệu gửi lên không hợp lệ. Hãy xem lại các ô vừa nhập' }, 400);
    }
    const ma = c.get('maYeuCau');
    ghiMay('loi', 'loi_la', { ma, duong: `${c.req.method} ${c.req.path.replace(/^\/diem\/.*/, '/diem/:ma')}`, ...chiTietLoi(e) });
    return c.json({ loi: `Có lỗi ở máy chủ, thao tác chưa được ghi. Hãy thử lại. Nếu vẫn lỗi, gửi mã ${ma} cho người hỗ trợ`, ma }, 500);
  });

  // Chỉ nhận lệnh ghi từ chính trang của app. Đường dẫn chưa đăng nhập chỉ nhận gói rất nhỏ.
  const goiNho = bodyLimit({ maxSize: 8 * 1024, onError: () => Promise.reject(new Loi(400, 'Dữ liệu gửi lên quá lớn')) });
  const goiTo = bodyLimit({ maxSize: 4 * 1024 * 1024, onError: () => Promise.reject(new Loi(400, 'Dữ liệu gửi lên lớn hơn 4 MB')) });
  app.use(
    '/api/*',
    (c, next) => (CONG_KHAI[`${c.req.method} ${c.req.path}`] ? goiNho : goiTo)(c, next),
    async (c, next) => {
      if (c.req.method !== 'GET' && c.req.header('x-ung-dung') !== '1') throw new Loi(403, 'Yêu cầu không hợp lệ');
      // Đồng hồ máy bán hay chạy sai, nên màn hình lấy giờ ở đây để xét khung giờ khuyến mại, "Hôm nay" và ghi giờ bán lúc mất mạng.
      c.header('x-gio', String(Date.now()));
      await next();
      if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store');
    },
  );
  // Còn sống: tiến trình đang chạy. Sẵn sàng: nói chuyện được với cơ sở dữ liệu và chưa bị ra lệnh tắt.
  app.get('/api/song', (c) => c.json({ ok: true }));
  app.get('/api/san-sang', async (c) => {
    const duoc =
      !o.dangTat?.() &&
      (await db.q('select 1').then(
        () => true,
        () => false,
      ));
    return c.json({ ok: duoc }, duoc ? 200 : 503);
  });
  routeDangNhap(app, db, o.cauHinh);
  routeNhanTien(app, db, o.cauHinh);
  app.use('/api/*', batDangNhap(db, o.cauHinh), ghiXuat);
  khoaLucMo(app, o.cauHinh.cheDoThu);
  routeToi(app, o.cauHinh);
  routeMay(app, o.cauHinh);
  routeHangHoa(app);
  routeDanhMucHang(app);
  routeBangGia(app);
  routeChungTu(app);
  routePhieuHang(app);
  routeKhoanPhu(app);
  routeDoiTac(app);
  routeLienQuan(app);
  routeSoQuy(app);
  routeDichVu(app);
  routeDanhBa(app);
  routeBaoCao(app);
  routeBaoCaoHang(app);
  routeBaoCaoNguon(app);
  routeKhuyenMai(app);
  routeVoucher(app);
  routeNhanVien(app);
  routeMauLuong(app);
  routeGiaoHang(app);
  routeQuay(app);
  routeBaoHanh(app);
  routePhanTich(app);
  routeNguoiDung(app, o.cauHinh);
  routeThietLap(app);
  routeCa(app);
  routeThue(app);
  routeTienVe(app, o.cauHinh);
  routeVanHanh(app, dem);
  routeZalo(app, o.cauHinh, o.zalo ?? zaloGia);
  app.all('/api/*', () => {
    throw new Loi(404, 'Không có chức năng này');
  });

  routeTrangDiem(app, db, o.cauHinh.tinProxy);
  if (o.dist) {
    // Tên tệp trong assets đổi theo nội dung nên máy khách giữ mãi được. Tệp của bản cũ không còn thì báo 404:
    // trả trang chính thay cho nó thì trình duyệt và cổng HTTPS giữ nhầm, app mở ra trắng màn hình.
    app.use('/assets/*', serveStatic({ root: o.dist, onFound: (_, c) => c.header('cache-control', 'public, max-age=31536000, immutable') }));
    app.all('/assets/*', (c) => c.text('Tệp này không còn, hãy tải lại trang', 404, { 'cache-control': 'no-store' }));
    // Trang chính và sw.js luôn hỏi lại máy chủ, để vừa cập nhật là máy nào cũng nhận bản mới.
    app.use(async (c, next) => {
      await next();
      if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-cache');
    });
    app.use(serveStatic({ root: o.dist }));
    app.get('*', serveStatic({ root: o.dist, path: 'index.html' }));
  }
  return app;
}

const QUAN_LY = MOI_QUYEN.filter((q) => !['thiet_lap.sua', 'chung_tu.huy', 'luong.xem'].includes(q));
const VAI_TRO: [string, string, Quyen[]][] = [
  ['chu', 'Chủ cửa hàng', MOI_QUYEN],
  ['quan_ly', 'Quản lý', QUAN_LY],
  ['thu_ngan', 'Thu ngân', ['ban.tao', 'tra_hang.tao', 'hang.xem', 'khach.sua', 'khach.no', 'giao_hang.sua', 'bao_hanh.sua']],
  [
    'ke_toan',
    'Kế toán',
    [
      'hang.xem',
      'gia_von.xem',
      'ncc.sua',
      'khach.no',
      'no.dieu_chinh',
      'quy.xem',
      'quy.lap',
      'bao_cao.xem',
      'chung_tu.xem_het',
      'luong.xem',
      'du_lieu.xuat',
      'thue.sua',
    ],
  ],
  ['kho', 'Thủ kho', ['hang.xem', 'nhap.tao', 'kho.kiem', 'kho.chuyen', 'kho.xuat_huy', 'kho.san_xuat', 'giao_hang.sua', 'chung_tu.xem_het']],
];

/** Dữ liệu tối thiểu để app chạy được. Chạy lại nhiều lần không sao. */
export async function khoiTao(db: Db) {
  await db.tx(async (t) => {
    for (const [ma, ten, quyen] of VAI_TRO) {
      await t.q('insert into vai_tro (ma, ten, quyen) values ($1,$2,$3) on conflict (ma) do nothing', [ma, ten, quyen]);
    }
    await t.q(`update vai_tro set quyen = $1 where ma = 'chu'`, [MOI_QUYEN]);
    await t.q(
      `insert into tai_khoan_quy (loai, ten) values ('tien_mat','Tiền mặt'), ('ngan_hang','Tài khoản ngân hàng'), ('vi','Ví điện tử') on conflict do nothing`,
    );
  });
}
