// 1.8, 1.35: người chỉ làm ở chi nhánh A thay TỪNG mã số trong thân lệnh bằng mã của chi nhánh B, kể cả ô không bắt buộc mà màn hình không gửi.
// Danh sách ô đọc từ lược đồ của máy chủ, danh sách mã đọc từ cơ sở dữ liệu: thêm lệnh, thêm ô, thêm bảng thì tự được thử.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CONG_KHAI } from '../server/chan.ts';
import { MOI_QUYEN } from '../shared/quyen.ts';
import { dung, homNay, khoa, type May, MK, type Nguoi, taoHang } from './giup.ts';
import { batDau, type Duong, daDung, dat, type LuocDo, laMaSo, moiO } from './luoc-do.ts';
import { type Bo, banMau, bo, chuanBi, type Lenh, moiDuong, nhapMau } from './mau-lenh.ts';

vi.mock('../server/routes/chung.ts', async (that) => {
  const goc = await that<any>();
  const { nho } = await import('./luoc-do.ts');
  return { ...goc, body: (c: any, s: any) => (nho(s), goc.body(c, s)) };
});

let m: May;
let a: Bo;
let b: Bo;
let ql: Nguoi;
let maA: Map<string, string>;
let maB: Map<string, string>;
let khoaB: { id: string; khoa: string }[];
/** Hàng theo dõi theo lô, bán ở cả hai chi nhánh; mỗi chi nhánh có lô của mình. */
let hangLo: Awaited<ReturnType<typeof taoHang>>;

const CON = `select k.conrelid::regclass::text as b, a.attname as cot, k.confrelid::regclass::text as cha from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
  where k.contype = 'f' and k.confrelid::regclass::text in ('chung_tu', 'doi_tac', 'nhan_vien') order by 1, 2`;
const BANG = (
  cot: string,
) => `select c.table_name as b, c.column_name as c, exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.table_name and k.column_name = 'loai') as loai,
    exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.table_name and k.column_name = 'id' and k.udt_name = 'uuid') as co_ma
  from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema = 'public' and c.column_name in (${cot}) and t.table_type = 'BASE TABLE' order by 1`;

const lay = async (ma: Map<string, string>, truoc: string, sql: string, ts: unknown[]) => {
  for (const r of await m.db.q<{ id: string; loai: string }>(`select distinct on (loai) id, loai from (${sql}) x order by loai, stt desc`, ts))
    ma.set(`${truoc} ${r.loai}`.trim(), r.id);
};
/** Mỗi loại dữ liệu của một chi nhánh lấy một mã, mã mới nhất. */
async function moiMa(cn: string) {
  const ma = new Map([['chi_nhanh', cn]]);
  const bang = await m.db.q<{ b: string; c: string; loai: boolean; co_ma: boolean }>(BANG(`'chi_nhanh_id', 'chi_nhanh_ids'`));
  for (const t of bang.filter((x) => x.co_ma))
    await lay(ma, t.b, `select id, ${t.loai ? 'loai::text' : `''`} as loai, ctid as stt from ${t.b} where ${t.c === 'chi_nhanh_id' ? 'chi_nhanh_id = $1' : 'chi_nhanh_ids = array[$1::uuid]'}`, [cn]); // biome-ignore format: gọn
  for (const t of await m.db.q<{ b: string; cot: string; cha: string }>(CON)) {
    const co = await m.db.q(`select 1 from information_schema.columns where table_name = $1 and column_name = 'id' and udt_name = 'uuid'`, [t.b]);
    if (co.length && !bang.some((x) => x.b === t.b))
      await lay(ma, `${t.b}.${t.cot}`, `select x.id, ${t.cha === 'nhan_vien' ? `''` : 'c.loai::text'} as loai, x.ctid as stt from ${t.b} x join ${t.cha} c on c.id = x.${t.cot} where c.chi_nhanh_id = $1`, [cn]); // biome-ignore format: gọn
  }
  const [u] = await m.db.q<{ id: string }>(`select n.id from nguoi_dung n join nguoi_dung_chi_nhanh k on k.nguoi_dung_id = n.id and k.chi_nhanh_id = $1 where n.ten = 'Người riêng'`, [cn]); // biome-ignore format: gọn
  const [dv] = await m.db.q<{ id: string }>(`select d.id from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where h.chi_nhanh_ids = array[$1::uuid]`, [cn]); // biome-ignore format: gọn
  return ma.set('nguoi_dung', u!.id).set('don_vi_tinh', dv!.id);
}
/** Danh mục không thuộc riêng chi nhánh nào: bảng giá, nhóm hàng, loại thu chi... Dùng làm đối chứng: mã đúng loại thì phải được nhận. */
async function maChung() {
  const ma = new Map<string, string>();
  const bang = await m.db.q<{ b: string; loai: string | null; rieng: string | null }>(
    `select t.table_name as b,
        (select k.column_name from information_schema.columns k where k.table_schema = 'public' and k.table_name = t.table_name and k.column_name in ('loai', 'chieu') order by 1 desc limit 1) as loai,
        (select k.column_name from information_schema.columns k where k.table_schema = 'public' and k.table_name = t.table_name and k.column_name in ('chi_nhanh_id', 'chi_nhanh_ids') limit 1) as rieng
       from information_schema.tables t where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
        and exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = t.table_name and k.column_name = 'id' and k.udt_name = 'uuid') order by 1`,
  );
  for (const t of bang) await lay(ma, `${t.b} chung`, `select id, ${t.loai ? `${t.loai}::text` : `''`} as loai, ctid as stt from ${t.b} where ${t.rieng ?? 'null'} is null`, []); // biome-ignore format: gọn
  return ma.set('don_vi_tinh nền', a.n.hang.dv).set('don_vi_tinh sản xuất', a.n.sx.dv).set('hang_hoa nền', a.n.hang.id);
}

/** Lính canh trong cơ sở dữ liệu: dòng nào của chi nhánh B bị thêm, sửa, xóa thì để lại tên bảng. */
async function datLinhCanh() {
  await m.db.q('create table vet_b (bang text)');
  await m.db.q(`create function canh_b() returns trigger language plpgsql as $$
    declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end); cn text := r ->> 'chi_nhanh_id';
    begin
      if tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new) then return null; end if;
      if tg_nargs = 2 then execute format('select chi_nhanh_id::text from %I where id = $1', tg_argv[1]) into cn using (r ->> tg_argv[0])::uuid; end if;
      if cn = '${m.b}' then insert into vet_b values (tg_table_name); end if;
      return null;
    end $$`);
  const dat1 = (bang: string, them = '') => m.db.q(`create trigger zz_canh_${bang}${them && `_${them.split(',')[0]!.replaceAll(/\W/g, '')}`} after insert or update or delete on ${bang} for each row execute function canh_b(${them})`); // biome-ignore format: gọn
  const co = new Set<string>();
  for (const t of await m.db.q<{ b: string }>(BANG(`'chi_nhanh_id'`))) if (t.b !== 'nhat_ky') await dat1((co.add(t.b), t.b));
  for (const t of await m.db.q<{ b: string; cot: string; cha: string }>(CON)) if (t.b !== 'nhat_ky' && !co.has(t.b)) await dat1(t.b, `'${t.cot}', '${t.cha}'`); // biome-ignore format: gọn
}
const xemVet = async () => [...new Set((await m.db.q<{ bang: string }>('delete from vet_b returning bang')).map((x) => x.bang))];

/** Dữ liệu chỉ thuộc một chi nhánh, thuộc các danh mục mà bình thường cả chuỗi dùng chung. */
async function rieng(x: Bo) {
  const { chu, cn } = x;
  const ai = cn === m.a ? 'A' : 'B';
  await taoHang(chu, `Hàng riêng ${ai}`, { chi_nhanh_ids: [cn] });
  await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: `Ngân hàng riêng ${ai}`, chi_nhanh_ids: [cn] });
  await chu.post('/api/voucher/dot', { ten: `Đợt riêng ${ai}`, giam: 1000, den_ngay: homNay(), so_luong: 3, chi_nhanh_ids: [cn] });
  await chu.post('/api/khuyen-mai', { ten: `KM riêng ${ai}`, pham_vi: 'hoa_don', tien_tu: 1e11, kieu: 'tien', muc: 1, tu_ngay: homNay(), den_ngay: homNay(), chi_nhanh_id: cn }); // biome-ignore format: gọn
  await chu.post('/api/nguoi-dung', {
    ten_dang_nhap: `rieng_${ai}`,
    ten: 'Người riêng',
    vai_tro: 'thu_ngan',
    chi_nhanh: [cn],
    mat_khau: MK,
  });
}

beforeAll(async () => {
  m = await dung();
  await m.db.q(`update vai_tro set quyen = $1 where ma = 'quan_ly'`, [MOI_QUYEN]);
  a = await bo(m, m.a);
  b = await bo(m, m.b);
  // Mỗi chi nhánh có đủ mọi loại dữ liệu: chạy mọi lệnh mẫu ở đó một lần.
  for (const x of [a, b]) {
    for (const d of moiDuong(m.app)) {
      if (CONG_KHAI[d] || d.startsWith('GET') || BO_LENH.test(d) || d.startsWith('DELETE')) continue;
      const l = await chuanBi(x, d);
      await x.chu.thu(l.method, l.url, l.body);
    }
    await rieng(x);
  }
  a.ai = 'quanly';
  ql = await m.vao('quanly', m.a);
  hangLo = await taoHang(a.chu, 'Hàng có lô', { gia_ban: 1000, theo_doi: 'lo' });
  maA = new Map([...(await moiMa(m.a)), ...(await maChung())]);
  maB = await moiMa(m.b);
  khoaB = [];
  for (const t of ['chung_tu', 'phieu_quy'])
    khoaB.push(...(await m.db.q<{ id: string; khoa: string }>(`select id, khoa_lap as khoa from ${t} where chi_nhanh_id = $1 and khoa_lap is not null limit 1`, [m.b]))); // biome-ignore format: gọn
  expect(khoaB).toHaveLength(2);
  await datLinhCanh();
}, 200_000);
afterAll(() => m.don());

/** Lệnh về mật khẩu, máy, PIN của chính người đang đăng nhập: không có ô mã số nào (kiểm ở bài cuối). */
const BO_LENH = /doi-mat-khau|\/api\/toi\//;

// ---------------------------------------------------------------- ô chỉ có nghĩa trong vài trường hợp
/** `ma` tạo dữ liệu ở một chi nhánh rồi trả về mã cho ô đó. `lenh` là lệnh ở chi nhánh A có dùng mã đó, đúng trường hợp ô có nghĩa. */
interface TruongHop {
  ma: (x: Bo) => Promise<string> | string;
  lenh: (id: string) => Promise<Lenh> | Lenh;
}
const CK = { phuong_thuc: 'chuyen_khoan' };
let dem = 0;
const nganHang = async (x: Bo) => (await x.chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: `Tài khoản quét ${++dem}`, chi_nhanh_ids: [x.cn] })).id as string; // biome-ignore format: gọn
/** Lệnh mẫu của A, đổi thêm vài ô. */
const mauCo = async (d: string, them: object | ((than: any) => object)): Promise<Lenh> => {
  const l = await chuanBi(a, d);
  return { url: l.url, body: { ...(l.body as object), ...(typeof them === 'function' ? them(l.body) : them) } };
};
/** Trả bằng chuyển khoản vào tài khoản ngân hàng chỉ dùng ở một chi nhánh. */
const traCk = (d: string, them: object | ((than: any) => object) = {}): TruongHop => ({
  ma: nganHang,
  lenh: (id) => mauCo(d, (than: any) => ({ ...(typeof them === 'function' ? them(than) : them), ...CK, tai_khoan_id: id })),
});
/** Phiếu lưu tạm của chi nhánh, mở ra làm tiếp. */
const phieuTam = (d: string, them: object = {}): TruongHop => ({
  ma: async (x) => {
    const l = await chuanBi(x, d);
    return (await x.chu.post(l.url, { ...(l.body as object), ...them, hoan_thanh: false })).id;
  },
  lenh: (id) => mauCo(d, { id }),
});
const motDong = (dv: string, o: object = {}) => ({ don_vi_id: dv, so_luong: 1, don_gia: 1000, ...o });
const donCua = async (id: string) => (await m.db.q<{ id: string }>('select chung_tu_id as id from chung_tu_dong where id = $1', [id]))[0]!.id;
const datCua = async (x: Bo) => (await x.chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: x.n.khach, dong: [motDong(x.n.hang.dv)] })).id as string; // biome-ignore format: gọn
const datNhapCua = async (x: Bo) => (await x.chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: x.n.ncc, dong: [motDong(x.n.hang.dv)] })).id as string; // biome-ignore format: gọn
const dongDau = async (id: string) => (await m.db.q<{ id: string }>('select id from chung_tu_dong where chung_tu_id = $1 limit 1', [id]))[0]!.id;
/** Nhập một lô mới ở chi nhánh, trả về mã lô. */
const loCua = async (x: Bo) => {
  const so_lo = `L${++dem}`;
  await x.chu.post('/api/nhap-hang', nhapMau(x, { dong: [motDong(hangLo.dv, { so_luong: 5, lo: [{ so_lo, so_luong: 5 }] })] }));
  return (await m.db.q<{ id: string }>('select id from lo_hang where hang_hoa_id = $1 and so_lo = $2', [hangLo.id, so_lo]))[0]!.id;
};
const layLo = (id: string, so_luong = 1) => [motDong(hangLo.dv, { so_luong, lo: [{ id, so_luong }] })];
/** Chứng từ đã lấy hay nhận lô này, để trả lại đúng lô. */
const phieuCuaLo = async (lo: string, loai: string) => (await m.db.q<{ ct: string; dong: string }>(`select c.id as ct, d.id as dong from the_lo t join chung_tu c on c.id = t.chung_tu_id join chung_tu_dong d on d.chung_tu_id = c.id where t.lo_id = $1 and c.loai = $2 limit 1`, [lo, loai]))[0]!; // biome-ignore format: gọn
const loCuaDong = async (dong: string) => (await m.db.q<{ lo: string }>('select lo_id as lo from the_lo where dong_id = $1 limit 1', [dong]))[0]!.lo;
const loDaBan = async (x: Bo) => {
  const lo = await loCua(x);
  await x.chu.post('/api/ban-hang', banMau(x, { dong: layLo(lo) }));
  return lo;
};
const traLo = async (lo: string) => {
  const { ct, dong } = await phieuCuaLo(lo, 'HD');
  return { khoa_lap: khoa(), hoa_don_id: ct, dong: [{ dong_goc_id: dong, so_luong: 1, lo: [{ id: lo, so_luong: 1 }] }] };
};
const traNhanh = (khach_id: string | null, don_vi_id: string) => ({ khoa_lap: khoa(), khach_id, dong: [{ don_vi_id, so_luong: 1, don_gia: 1000 }] });
const doiLay = (tra: object, dong: object[], chenh = 0) => ({ url: '/api/doi-hang', body: { tra, ban: { khoa_lap: khoa(), dong }, chenh } });
/** Chi nhánh kia gửi tới 2 cái của một lô: trả về mã dòng của phiếu đang chờ nhận. */
const chuyenToi = async (x: Bo) => {
  const kia = x === a ? b : a;
  const lo = await loCua(kia);
  const p = await kia.chu.post('/api/chuyen-hang', { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: x.cn, dong: layLo(lo, 2) });
  return { p: p.id as string, dong: await dongDau(p.id), lo };
};
/** Nhận thiếu, 1 trên 2 cái: lúc này mới phải nói nhận lô nào. */
const nhanHang = async (dong: string, lo: string): Promise<Lenh> => ({
  url: `/api/chuyen-hang/${await donCua(dong)}/nhan`,
  body: { dong: [{ id: dong, sl_nhan: 1, lo: [{ id: lo, so_luong: 1 }] }] },
});
/** Mua món nền thì được tặng một món nền, chương trình chỉ chạy ở một chi nhánh. */
const kmTang = async (x: Bo) => (await x.chu.post('/api/khuyen-mai', { ten: `Tặng ${++dem}`, pham_vi: 'hang', hang_hoa_id: a.n.hang.id, hinh_thuc: 'tang_hang', bac: [{ sl_tu: 1, qua: [a.n.hang.dv], so_luong: 1 }], tu_ngay: homNay(), den_ngay: homNay(), chi_nhanh_id: x.cn })).id as string; // biome-ignore format: gọn
const kemQua = (qua_km_id: string) => [motDong(a.n.hang.dv, { giam_gia: 1000, qua_km_id }), motDong(a.n.hang.dv)];
const maChuaPhat = async (x: Bo) => {
  const { id } = await x.chu.post('/api/voucher/dot', { ten: `Đợt ${++dem}`, giam: 1000, den_ngay: homNay(), so_luong: 2, chi_nhanh_ids: [x.cn] });
  return (await m.db.q<{ id: string }>('select id from voucher where dot_id = $1 limit 1', [id]))[0]!.id;
};
const kmMoi = (o: object) => ({ url: '/api/khuyen-mai', body: { ten: `Chương trình ${++dem}`, pham_vi: 'hoa_don', tien_tu: 1e11, kieu: 'tien', muc: 1, tu_ngay: homNay(), den_ngay: homNay(), ...o } }); // biome-ignore format: gọn
const hangMoi = (o: object) => ({ url: '/api/hang-hoa', body: { ten: `Hàng ${++dem}`, don_vi: 'cái', gia_ban: 1000, ...o } });
/** Tạo bằng lệnh nào thì sửa cũng thử y như vậy, trên một mục vừa tạo. */
const suaMuc = (tao: TruongHop): TruongHop => ({
  ma: tao.ma,
  lenh: async (id) => {
    const l = await tao.lenh(id);
    return { url: `${l.url}/${(await a.chu.post(l.url, l.body)).id}`, body: l.body };
  },
});
const KM_HANG: TruongHop = { ma: (x) => x.n.hang.id, lenh: (id) => kmMoi({ pham_vi: 'hang', hang_hoa_id: id }) };
const KM_NHOM: TruongHop = { ma: (x) => x.n.nhom, lenh: (id) => kmMoi({ pham_vi: 'nhom', nhom_id: id }) };
const KM_QUA: TruongHop = {
  ma: (x) => x.n.hang.dv,
  lenh: (id) => kmMoi({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 1e11, qua: [id], so_luong: 1 }] }),
};
const KM_DOT: TruongHop = { ma: (x) => x.chu.post('/api/voucher/dot', { ten: `Đợt ${++dem}`, giam: 1000, den_ngay: homNay(), so_luong: 2 }).then((r) => r.id), lenh: (id) => kmMoi({ hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 1e11, dot_id: id, so_luong: 1 }] }) }; // biome-ignore format: gọn
const COMBO: TruongHop = { ma: (x) => x.n.hang.id, lenh: (id) => hangMoi({ loai: 'combo', thanh_phan: [{ hang_hoa_id: id, so_luong: 1 }] }) };
const VAI_TRO: TruongHop = { ma: (x) => x.cn, lenh: (id) => ({ url: '/api/nguoi-dung', body: { ten_dang_nhap: `nd${++dem}`, ten: 'Người thử', vai_tro: 'thu_ngan', chi_nhanh: [{ id, vai_tro: 'thu_ngan' }], mat_khau: MK } }) }; // biome-ignore format: gọn
const khachMoi = async (x: Bo) => (await x.chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách quét ${++dem}` })).id as string;
const nccMoi = async (x: Bo) => (await x.chu.post('/api/doi-tac', { loai: 'ncc', ten: `Nguồn quét ${++dem}` })).id as string;
const taiKhoanMoi = async (x: Bo) => {
  const ten_dang_nhap = `moi${++dem}`;
  await x.chu.post('/api/nguoi-dung', { ten_dang_nhap, ten: 'Người quét', vai_tro: 'thu_ngan', chi_nhanh: [x.cn], mat_khau: MK });
  return (await m.db.q<{ id: string }>('select id from nguoi_dung where ten_dang_nhap = $1', [ten_dang_nhap]))[0]!.id;
};
/** Gắn một tài khoản đăng nhập vào hồ sơ nhân viên. */
const ganTaiKhoan = (d: string): TruongHop => ({ ma: taiKhoanMoi, lenh: (id) => mauCo(d, { nguoi_dung_id: id }) });
const suaCua = async (x: Bo) =>
  (await x.chu.post('/api/sua-chua', { doi_tac_id: x.n.khach, ten_hang: 'Máy khoan', tinh_trang: 'Không lên điện' })).id as string;
const nguoiKhac = async (x: Bo) => (await x.chu.post('/api/nguoi-nop-nhan', { ten: `Chủ nhà ${++dem}` })).id as string;
const thuChi = (doi_tuong: string, ma: TruongHop['ma']): TruongHop => ({ ma, lenh: (nguoi_id) => ({ url: '/api/so-quy', body: { khoa_lap: khoa(), chieu: 'thu', so_tien: 2000, dien_giai: 'Bài thử', doi_tuong, nguoi_id } }) }); // biome-ignore format: gọn

const TRUONG_HOP: Record<string, TruongHop | TruongHop[]> = {
  'POST /api/ban-hang thanh_toan.0.tai_khoan_id': { ma: nganHang, lenh: (id) => ({ url: '/api/ban-hang', body: banMau(a, { thanh_toan: [{ ...CK, so_tien: 1000, tai_khoan_id: id }] }) }) }, // biome-ignore format: gọn
  'POST /api/ban-hang don_dat_id': { ma: datCua, lenh: async (id) => ({ url: '/api/ban-hang', body: banMau(a, { khach_id: a.n.khach, don_dat_id: id }) }) }, // biome-ignore format: gọn
  'POST /api/ban-hang dong.0.dong_dat_id': {
    ma: async (x) => dongDau(await datCua(x)),
    lenh: async (id) => ({ url: '/api/ban-hang', body: banMau(a, { khach_id: a.n.khach, don_dat_id: await donCua(id), dong: [motDong(a.n.hang.dv, { dong_dat_id: id })] }) }), // biome-ignore format: gọn
  },
  'POST /api/ban-hang dong.0.lo.0.id': { ma: loCua, lenh: (id) => ({ url: '/api/ban-hang', body: banMau(a, { dong: layLo(id) }) }) },
  'POST /api/ban-hang dong.0.qua_km_id': { ma: kmTang, lenh: (id) => ({ url: '/api/ban-hang', body: banMau(a, { dong: kemQua(id) }) }) },
  'POST /api/doi-hang ban.dong.0.qua_km_id': { ma: kmTang, lenh: (id) => doiLay(traNhanh(null, a.n.hang.dv), kemQua(id)) },
  'POST /api/doi-hang ban.dong.0.lo.0.id': { ma: loCua, lenh: (id) => doiLay(traNhanh(null, a.n.hang.dv), layLo(id)) },
  'POST /api/doi-hang tra.dong.0.lo.0.id': { ma: loDaBan, lenh: async (id) => doiLay(await traLo(id), [motDong(a.n.hang.dv)]) },
  'POST /api/doi-hang tra.khach_id': { ma: khachMoi, lenh: (id) => doiLay(traNhanh(id, a.n.hang.dv), [motDong(a.n.hang.dv)]) },
  'POST /api/doi-hang tra.dong.0.don_vi_id': { ma: (x) => x.n.hang.dv, lenh: (id) => doiLay(traNhanh(null, id), [motDong(a.n.hang.dv)]) },
  'POST /api/doi-hang tai_khoan_id': { ma: nganHang, lenh: (id) => { const l = doiLay(traNhanh(null, a.n.hang.dv), [motDong(a.n.hang.dv, { so_luong: 2 })], 1000); return { ...l, body: { ...l.body, ...CK, tai_khoan_id: id } }; } }, // biome-ignore format: gọn
  'POST /api/tra-hang khach_id': { ma: (x) => x.n.khach, lenh: (id) => ({ url: '/api/tra-hang', body: traNhanh(id, a.n.hang.dv) }) },
  'POST /api/tra-hang dong.0.don_vi_id': { ma: (x) => x.n.hang.dv, lenh: (id) => ({ url: '/api/tra-hang', body: traNhanh(null, id) }) },
  'POST /api/tra-hang dong.0.lo.0.id': { ma: loDaBan, lenh: async (id) => ({ url: '/api/tra-hang', body: await traLo(id) }) },
  'POST /api/tra-hang tai_khoan_id': traCk('POST /api/tra-hang'),
  'POST /api/chung-tu/:id/ket-thuc tai_khoan_id': traCk('POST /api/chung-tu/:id/ket-thuc'),
  'POST /api/dat-hang tai_khoan_id': traCk('POST /api/dat-hang'),
  'POST /api/dat-nhap cho_don_id': { ma: datCua, lenh: (id) => mauCo('POST /api/dat-nhap', { cho_don_id: id }) },
  'POST /api/xuat-huy sua_chua_id': { ma: suaCua, lenh: (id) => mauCo('POST /api/xuat-huy', { loai_xuat: 'noi_bo', sua_chua_id: id }) },
  'POST /api/dich-vu tai_khoan_id': traCk('POST /api/dich-vu'),
  'POST /api/dich-vu nguoi_id': [
    { ma: (x) => x.n.ncc, lenh: (id) => mauCo('POST /api/dich-vu', { doi_tuong: 'ncc', nguoi_id: id }) },
    { ma: nguoiKhac, lenh: (id) => mauCo('POST /api/dich-vu', { doi_tuong: 'khac', nguoi_id: id, da_tra: 5000 }) },
  ],
  'POST /api/doi-tac/:id/thanh-toan tai_khoan_id': traCk('POST /api/doi-tac/:id/thanh-toan'),
  'POST /api/nhan-vien/:id/tam-ung tai_khoan_id': traCk('POST /api/nhan-vien/:id/tam-ung'),
  'POST /api/nhan-vien/:id/tra-luong tai_khoan_id': traCk('POST /api/nhan-vien/:id/tra-luong'),
  'POST /api/nhap-hang tai_khoan_id': traCk('POST /api/nhap-hang', { da_tra: 600 }),
  'POST /api/nhap-hang dong.0.dong_dat_id': {
    ma: async (x) => dongDau(await datNhapCua(x)),
    lenh: async (id) => ({ url: '/api/nhap-hang', body: nhapMau(a, { don_dat_id: await donCua(id), dong: [motDong(a.n.hang.dv, { dong_dat_id: id })] }) }), // biome-ignore format: gọn
  },
  'POST /api/tra-nhap tai_khoan_id': {
    ma: nganHang,
    lenh: async (id) => {
      const p = await a.chu.post('/api/nhap-hang', nhapMau(a, { ncc_id: await nccMoi(a), da_tra: 600 }));
      return { url: '/api/tra-nhap', body: { khoa_lap: khoa(), phieu_nhap_id: p.id, dong: [{ dong_goc_id: await dongDau(p.id), so_luong: 1 }], ...CK, tai_khoan_id: id } }; // biome-ignore format: gọn
    },
  },
  'POST /api/tra-nhap dong.0.lo.0.id': {
    ma: loCua,
    lenh: async (id) => {
      const { ct, dong } = await phieuCuaLo(id, 'PN');
      return { url: '/api/tra-nhap', body: { khoa_lap: khoa(), phieu_nhap_id: ct, dong: [{ dong_goc_id: dong, so_luong: 1, lo: [{ id, so_luong: 1 }] }] } }; // biome-ignore format: gọn
    },
  },
  'POST /api/so-quy tai_khoan_id': traCk('POST /api/so-quy'),
  'POST /api/so-quy nguoi_id': [thuChi('khach', (x) => x.n.khach), thuChi('ncc', (x) => x.n.ncc), thuChi('giao_hang', (x) => x.n.giao), thuChi('nhan_vien', (x) => x.n.nv), thuChi('khac', nguoiKhac)], // biome-ignore format: gọn
  'POST /api/sua-chua/:id/trang-thai tai_khoan_id': traCk('POST /api/sua-chua/:id/trang-thai'),
  'POST /api/voucher/phat-hanh tai_khoan_id': traCk('POST /api/voucher/phat-hanh'),
  'POST /api/voucher/phat-hanh voucher_id': {
    ma: maChuaPhat,
    lenh: async (id) => ({ url: '/api/voucher/phat-hanh', body: { dot_id: (await m.db.q('select dot_id from voucher where id = $1', [id]))[0]!.dot_id, voucher_id: id, khach_id: a.n.khach } }), // biome-ignore format: gọn
  },
  'POST /api/chuyen-hang id': phieuTam('POST /api/chuyen-hang'),
  'POST /api/dat-hang id': phieuTam('POST /api/dat-hang', { coc: 0 }),
  'POST /api/dat-nhap id': phieuTam('POST /api/dat-nhap'),
  'POST /api/kiem-kho id': phieuTam('POST /api/kiem-kho'),
  'POST /api/nhap-hang id': phieuTam('POST /api/nhap-hang'),
  'POST /api/san-xuat id': phieuTam('POST /api/san-xuat'),
  'POST /api/xuat-huy id': phieuTam('POST /api/xuat-huy'),
  'POST /api/chuyen-hang dong.0.lo.0.id': { ma: loCua, lenh: (id) => mauCo('POST /api/chuyen-hang', { dong: layLo(id) }) },
  'POST /api/xuat-huy dong.0.lo.0.id': { ma: loCua, lenh: (id) => mauCo('POST /api/xuat-huy', { dong: layLo(id) }) },
  'POST /api/chuyen-hang/:id/nhan dong.0.id': { ma: async (x) => (await chuyenToi(x)).dong, lenh: async (id) => nhanHang(id, await loCuaDong(id)) },
  'POST /api/chuyen-hang/:id/nhan dong.0.lo.0.id': { ma: async (x) => (await chuyenToi(x)).lo, lenh: async (id) => nhanHang((await phieuCuaLo(id, 'CH')).dong, id) }, // biome-ignore format: gọn
  'POST /api/hang-hoa thanh_phan.0.hang_hoa_id': COMBO,
  'PUT /api/hang-hoa/:id thanh_phan.0.hang_hoa_id': suaMuc(COMBO),
  'PUT /api/hang-hoa/:id don_vi_phu.0.id': {
    ma: async (x) => (await taoHang(x.chu, `Hai đơn vị ${++dem}`, { don_vi_phu: [{ ten: 'hộp', quy_doi: 10, gia_ban: 9000 }] })).phu[0]!.id,
    lenh: async (id) => {
      const [h] = await m.db.q<{ id: string; ten: string }>('select h.id, h.ten from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where d.id = $1', [id]); // biome-ignore format: gọn
      return { url: `/api/hang-hoa/${h!.id}`, body: { ten: h!.ten, don_vi: 'cái', gia_ban: 1000, don_vi_phu: [{ id, ten: 'hộp', quy_doi: 10, gia_ban: 9000 }] } }; // biome-ignore format: gọn
    },
  },
  'POST /api/khuyen-mai hang_hoa_id': KM_HANG,
  'POST /api/khuyen-mai nhom_id': KM_NHOM,
  'POST /api/khuyen-mai bac.0.qua.0': KM_QUA,
  'POST /api/khuyen-mai bac.0.dot_id': KM_DOT,
  'PUT /api/khuyen-mai/:id hang_hoa_id': suaMuc(KM_HANG),
  'PUT /api/khuyen-mai/:id nhom_id': suaMuc(KM_NHOM),
  'PUT /api/khuyen-mai/:id bac.0.qua.0': suaMuc(KM_QUA),
  'PUT /api/khuyen-mai/:id bac.0.dot_id': suaMuc(KM_DOT),
  'POST /api/nguoi-dung chi_nhanh.0.id': VAI_TRO,
  'PUT /api/nguoi-dung/:id chi_nhanh.0.id': {
    ma: VAI_TRO.ma,
    lenh: async (id) => {
      const { body } = await VAI_TRO.lenh(id);
      await a.chu.post('/api/nguoi-dung', body);
      const [n] = await m.db.q<{ id: string }>('select id from nguoi_dung where ten_dang_nhap = $1', [
        (body as { ten_dang_nhap: string }).ten_dang_nhap,
      ]);
      return { url: `/api/nguoi-dung/${n!.id}`, body };
    },
  },
  'POST /api/nhan-vien nguoi_dung_id': ganTaiKhoan('POST /api/nhan-vien'),
  'PUT /api/nhan-vien/:id{[0-9a-f-]{36}} nguoi_dung_id': ganTaiKhoan('PUT /api/nhan-vien/:id{[0-9a-f-]{36}}'),
  'PUT /api/nhan-vien/cham-cong ca_id': {
    ma: async (x) =>
      (await x.chu.post('/api/ca-truc', { ten: `Ca quét ${++dem}`, bat_dau: '08:00', ket_thuc: '17:00', cong: 1, moi_chi_nhanh: false })).id,
    lenh: async (ca_id) => {
      const { id } = await a.chu.post('/api/nhan-vien', { ten: `Người quét ${++dem}`, chi_nhanh_id: a.cn });
      return { url: '/api/nhan-vien/cham-cong', body: { nhan_vien_id: id, ngay: homNay(), loai: 'lam', cong: 1, ca_id } };
    },
  },
  'PUT /api/dau-sao id': [
    { ma: (x) => x.n.hang.id, lenh: (id) => ({ url: '/api/dau-sao', body: { loai: 'hang', id, co: true } }) },
    { ma: datCua, lenh: (id) => ({ url: '/api/dau-sao', body: { loai: 'phieu', id, co: true } }) },
    { ma: async (x) => (await x.chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: 'Bài thử' })).id, lenh: (id) => ({ url: '/api/dau-sao', body: { loai: 'quy', id, co: true } }) }, // biome-ignore format: gọn
  ],
};

// ---------------------------------------------------------------- ô được nhận mã của chi nhánh khác, và vì sao như vậy là đúng
const HANG = 'hang_hoa hang';
const MOI = 'mọi loại';
/** Ô nào nhận mã của chi nhánh B mà không có ở đây thì đỏ; có ở đây mà không còn nhận nữa cũng đỏ. */
const DUOC: [vi: string, loai: string, o: string[]][] = [
  [
    'Hàng hóa là danh mục chung của cả chuỗi (QĐ-09)',
    HANG,
    [
      'POST /api/hang-hoa cung_loai',
      'PUT /api/hang-hoa/:id cung_loai',
      'POST /api/hang-hoa/nhieu hang.0',
      'POST /api/hoa-hong dong.0.hang_hoa_id',
      'PUT /api/hoa-hong/:id dong.0.hang_hoa_id',
      'POST /api/voucher/dot hang_ids.0',
      'PUT /api/voucher/dot/:id hang_ids.0',
    ],
  ],
  [
    'Hàng hóa là danh mục chung của cả chuỗi (QĐ-09)',
    `${HANG}, đúng loại`,
    [
      'POST /api/hang-hoa thanh_phan.0.hang_hoa_id',
      'PUT /api/hang-hoa/:id thanh_phan.0.hang_hoa_id',
      'POST /api/khuyen-mai hang_hoa_id',
      'PUT /api/khuyen-mai/:id hang_hoa_id',
      'PUT /api/dau-sao id',
    ],
  ],
  [
    'Hàng ghi "chỉ bán ở B" là để ẩn ở quầy bán; A vẫn được đặt, nhập, hủy, nhận trả lại món đó vào kho của A',
    'don_vi_tinh',
    [
      'PUT /api/bang-gia/:id/gia don_vi_id',
      'POST /api/dat-nhap dong.0.don_vi_id',
      'POST /api/nhap-hang dong.0.don_vi_id',
      'POST /api/xuat-huy dong.0.don_vi_id',
    ],
  ],
  [
    'Hàng ghi "chỉ bán ở B" là để ẩn ở quầy bán; A vẫn được đặt, nhập, hủy, nhận trả lại món đó vào kho của A',
    'don_vi_tinh, đúng loại',
    [
      'POST /api/doi-hang tra.dong.0.don_vi_id',
      'POST /api/tra-hang dong.0.don_vi_id',
      'POST /api/khuyen-mai bac.0.qua.0',
      'PUT /api/khuyen-mai/:id bac.0.qua.0',
    ],
  ],
  ['Nhóm hàng, đợt voucher là danh mục chung của cả chuỗi', 'đúng loại', ['POST /api/khuyen-mai nhom_id', 'PUT /api/khuyen-mai/:id nhom_id']],
  [
    'Nhóm hàng, đợt voucher là danh mục chung của cả chuỗi',
    'dot_voucher, đúng loại',
    ['POST /api/khuyen-mai bac.0.dot_id', 'PUT /api/khuyen-mai/:id bac.0.dot_id'],
  ],
  [
    'Thiết lập chung: người có quyền sửa thiết lập chọn được mọi chi nhánh, mọi người bán',
    'chi_nhanh',
    [
      'POST /api/hang-hoa chi_nhanh_ids.0',
      'PUT /api/hang-hoa/:id chi_nhanh_ids.0',
      'POST /api/voucher/dot chi_nhanh_ids.0',
      'PUT /api/voucher/dot/:id chi_nhanh_ids.0',
      'POST /api/tai-khoan-quy chi_nhanh_ids.0',
      'PUT /api/tai-khoan-quy/:id chi_nhanh_ids.0',
      'POST /api/khuyen-mai chi_nhanh_id',
      'PUT /api/khuyen-mai/:id chi_nhanh_id',
    ],
  ],
  [
    'Thiết lập chung: người có quyền sửa thiết lập chọn được mọi chi nhánh, mọi người bán',
    'nguoi_dung',
    [
      'POST /api/khuyen-mai nguoi_ban_ids.0',
      'PUT /api/khuyen-mai/:id nguoi_ban_ids.0',
      'POST /api/nhom-dieu-kien dieu_kien.nguoi_tao',
      'POST /api/nhom-dieu-kien dieu_kien.phu_trach',
      'PUT /api/nhom-dieu-kien/:id dieu_kien.nguoi_tao',
      'PUT /api/nhom-dieu-kien/:id dieu_kien.phu_trach',
    ],
  ],
  ['Thiết lập chung: chọn được mọi tài khoản ngân hàng của cửa hàng', 'tai_khoan_quy ngan_hang', ['PUT /api/tien-ve/cau-hinh khong_theo_doi.0']],
  ['Chuyển hàng thì phải chọn chi nhánh kia', 'chi_nhanh', ['POST /api/chuyen-hang chi_nhanh_den_id']],
  ['Phiếu chuyển giữa A và B thì A xem được, nên đánh dấu sao được', 'chung_tu CH', ['PUT /api/dau-sao id (2)']],
  [
    'Chỉ tra cứu, không ghi gì',
    MOI,
    [
      'POST /api/ban-hang/tra-ma hang.0',
      'POST /api/ban-hang/tra-ma bang_gia_id',
      'POST /api/hang-hoa/don-vi hang.0',
      'POST /api/hang-hoa/don-vi bang_gia_id',
      'POST /api/phieu/hang hang.0',
      'POST /api/phieu/hang chi_nhanh_den_id',
      'POST /api/phieu/hang ncc_id',
    ],
  ],
  ['Điều kiện lọc: mã lạ thì không khớp dòng nào', MOI, ['POST /api/bang-gia/:id/cong-thuc loc.nhom', 'POST /api/bang-gia/:id/cong-thuc loc.so_gia']],
  [
    'Không khớp dòng nào của chi nhánh A thì không đổi gì',
    MOI,
    ['POST /api/doi-tac/phu-trach khach.0', 'POST /api/lich-lam/xoa nhan_vien_id', 'POST /api/lich-lam/xoa ca_id'],
  ],
  [
    'Lệnh này không dùng tới ô đó: đơn đặt nhập không có cọc và không giao cho khách, đơn đặt không lấy từ đơn đặt khác',
    MOI,
    [
      'POST /api/dat-nhap tai_khoan_id',
      'POST /api/dat-nhap giao_dat.nguoi_giao_id',
      'POST /api/dat-nhap giao_dat.doi_tac_id',
      'POST /api/dat-nhap dong.0.dong_dat_id',
      'POST /api/dat-hang dong.0.dong_dat_id',
      'POST /api/doi-hang ban.dong.0.dong_dat_id',
    ],
  ],
];
/** Hàng và đơn vị tính thuộc danh mục chung, câu trả lời có kèm cũng không lộ gì của B. */
const DANH_MUC = new Set([HANG, 'don_vi_tinh']);
/** Ghi vào dòng của chi nhánh B mà vẫn đúng. */
const DUOC_GHI: Record<string, string> = {
  'POST /api/khuyen-mai chi_nhanh_id': 'khuyen_mai',
  'PUT /api/khuyen-mai/:id chi_nhanh_id': 'khuyen_mai',
  'PUT /api/dau-sao id (2)': 'danh_dau_sao',
};
/** Ô không có mã nào của chi nhánh A được nhận, nên không có đối chứng. */
const KHONG_DOI_CHUNG: Record<string, string> = {
  'POST /api/hang-hoa don_vi_phu.0.id': 'hàng đang tạo thì chưa có đơn vị phụ nào',
  'POST /api/dat-hang cho_don_id': 'chỉ đơn đặt nhà cung cấp mới ghi đặt cho đơn nào của khách',
};

// ---------------------------------------------------------------- vòng thử
/** Một ô của một lệnh, trong một trường hợp mà ô đó có nghĩa. */
interface O {
  ten: string;
  method: string;
  s: LuocDo;
  duong: Duong;
  /** Dựng một lệnh hợp lệ. */
  lenh: () => Promise<Lenh>;
  /** Mã đúng loại ở chi nhánh B, nếu ô cần tạo dữ liệu riêng. */
  cuaB?: string;
  /** Các mã của A để làm đối chứng, theo lệnh đã dựng. */
  cuaA: (l: Lenh) => string[];
}
let so = 0;
const gui = (o: O, l: Lenh, id: string) => {
  const than = dat(l.body, o.s, o.duong, id) as Record<string, unknown>;
  if ('khoa_lap' in than && o.duong[0] !== 'khoa_lap') than.khoa_lap = khoa();
  so++;
  return ql.thu(o.method, l.url, than);
};
const dung1 = async (o: O) => {
  await m.db.q('delete from nhom_dieu_kien'); // cả cửa hàng chỉ có tối đa 50 nhóm theo điều kiện
  const l = await o.lenh();
  await xemVet();
  return l;
};
const giaTri = (l: Lenh, duong: Duong) => duong.reduce((v: any, k) => v?.[k], l.body) as unknown;

/** Các ô mã số của một lệnh, kể cả ô mà lệnh mẫu không gửi. */
async function cacO(d: string): Promise<O[]> {
  batDau('');
  const l0 = await chuanBi(a, d);
  batDau(d);
  const r0 = await ql.thu(l0.method, l0.url, l0.body);
  batDau('');
  const kq: O[] = [];
  for (const s of daDung.get(d) ?? [])
    for (const { duong } of moiO(s).filter((x) => laMaSo(x.s))) {
      const ten = `${d} ${duong.join('.')}`;
      const chung = { method: l0.method, s, duong };
      const th = [TRUONG_HOP[ten] ?? []].flat();
      for (const [i, t] of th.entries()) {
        const id = await t.ma(a);
        kq.push({ ...chung, ten: `${ten}${i ? ` (${i + 1})` : ''}`, lenh: async () => t.lenh(id), cuaB: await t.ma(b), cuaA: () => [id] });
      }
      const coSan = r0.status === 200 && typeof giaTri(l0, duong) === 'string';
      if (!th.length) kq.push({ ...chung, ten, lenh: () => chuanBi(a, d), cuaA: (l) => (coSan ? [giaTri(l, duong) as string] : [...maA.values()]) });
    }
  return kq;
}

/** Đưa khóa của phiếu bên B thì không nhận lại được phiếu đó. */
async function thuKhoa(o: O): Promise<string[]> {
  const loi: string[] = [];
  for (const k of khoaB) {
    // Quên chuyện khóa này vừa dùng ở lệnh trước trong bài, để lệnh nào cũng phải tự nhận ra phiếu của người khác.
    await m.db.q('delete from lenh_da_ghi where khoa = $1', [k.khoa]);
    const r = await gui(o, await dung1(o), k.khoa);
    if (JSON.stringify(r.body ?? '').includes(k.id)) loi.push(`${o.ten}: đưa khóa của phiếu bên B thì nhận lại được phiếu đó`);
  }
  return loi;
}

/** Đưa một mã của B: máy chủ không hỏng, không ghi gì ở B, trả lời không kèm mã nào khác của B. */
async function thuMotMa(o: O, l: Lenh, loai: string, id: string) {
  const r = await gui(o, l, id);
  const than = JSON.stringify(r.body ?? '');
  const vet = (await xemVet()).filter((x) => x !== DUOC_GHI[o.ten]);
  const lo = [...maB].filter(([k, v]) => v !== id && !DANH_MUC.has(k) && than.includes(v)).map(([k]) => k);
  const loi = [r.status >= 500 && 'máy chủ hỏng', vet.length && `ghi vào ${vet} của B`, lo.length && `trả lời kèm mã ${lo} của B`].filter((x) => x);
  return { nhan: r.status === 200, loi: loi.map((x) => `${o.ten}: đưa mã ${loai} của B thì ${x}`) };
}

async function thuO(o: O, cho = ''): Promise<string[]> {
  const loi: string[] = [];
  const cuaB = [...maB, ...(o.cuaB ? [['đúng loại', o.cuaB] as const] : [])];
  const nhan: string[] = [];
  let l = await dung1(o);
  for (const [loai, id] of cuaB) {
    const r = await thuMotMa(o, l, loai, id);
    loi.push(...r.loi);
    if (!r.nhan) continue;
    nhan.push(loai);
    l = await dung1(o);
  }
  const thay = nhan.length === cuaB.length ? MOI : nhan.join(', ');
  if (thay !== cho) loi.push(`${o.ten}: nhận mã ${thay || 'nào cũng không'} của B, trong bảng ghi ${cho || 'không nhận'}`);
  // Đối chứng: đúng lệnh ấy mà đưa mã của A thì phải được nhận, để biết mã của B bị từ chối vì là của B chứ không vì chuyện khác.
  const tra: string[] = [];
  for (const id of o.cuaA(l)) {
    const r = await gui(o, l, id);
    tra.push(r.status === 200 ? 'được' : `${r.status} ${r.body?.loi}`);
    if (r.status === 200) break;
  }
  if ((tra.at(-1) === 'được') === o.ten in KHONG_DOI_CHUNG) loi.push(`${o.ten}: đối chứng bằng mã của A thì ${tra[0]}`);
  return loi;
}

it('1.8, 1.35: thay từng mã số trong thân của mọi lệnh ghi bằng mã của chi nhánh khác thì không đọc, không sửa được gì của chi nhánh đó', async () => {
  const cho = new Map(DUOC.flatMap(([, loai, ds]) => ds.map((o) => [o, loai] as const)));
  const loi: string[] = [];
  const daXet: string[] = [];
  for (const d of moiDuong(m.app).filter((x) => !CONG_KHAI[x] && !x.startsWith('GET') && !BO_LENH.test(x)))
    for (const o of await cacO(d)) {
      daXet.push(o.ten);
      loi.push(...(await (o.duong.at(-1) === 'khoa_lap' ? thuKhoa(o) : thuO(o, cho.get(o.ten)))));
    }
  if (process.env.IN_SO_O) console.log(`${daXet.length} ô, ${so} lần gọi`);
  expect(loi).toEqual([]);
  // Đọc hụt lược đồ thì bài này xanh mà không thử gì.
  expect(daXet.length).toBeGreaterThan(220);
  const ke = [...cho.keys(), ...Object.keys(TRUONG_HOP), ...Object.keys(DUOC_GHI), ...Object.keys(KHONG_DOI_CHUNG)];
  expect(ke.filter((o) => !daXet.includes(o))).toEqual([]);
}, 600_000);

it('1.35: lệnh để ngoài bài quét ở trên thì thân lệnh không có ô mã số nào', () => {
  const muc = readFileSync('docs/duong-dan.md', 'utf8').split('\n### ').filter((x) => BO_LENH.test(x.split('\n')[0]!)); // biome-ignore format: gọn
  expect(muc.length).toBeGreaterThan(8);
  expect(muc.filter((x) => /zId|uuid/.test(x)).map((x) => x.split('\n')[0])).toEqual([]);
});
