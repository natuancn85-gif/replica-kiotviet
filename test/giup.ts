import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import pg from 'pg';
import { expect } from 'vitest';
import { khoiTao, taoApp } from '../server/app.ts';
import type { CauHinh } from '../server/cau-hinh.ts';
import { type Db, moDb } from '../server/db.ts';
import { datNoiGhi } from '../server/ghi-may.ts';
import { taoMatKhau } from '../server/mat-khau.ts';
import type { GoiMang } from '../server/zalo-goi.ts';
import { TEP_BI_MAT, TEP_NHAT_KY } from './toan-cuc.ts';

export const MK = 'matkhau-thu-1';
export const khoa = () => randomUUID();

// Mọi dòng nhật ký của cả bộ thử được gom lại; chạy xong thì toan-cuc.ts quét xem có lọt mật khẩu, mã phiên nào không (1.39).
datNoiGhi((d, muc) => {
  appendFileSync(TEP_NHAT_KY, `${d}\n`);
  if (muc === 'loi' && !/"viec":"yeu_cau"|đứt giữa chừng/.test(d)) process.stderr.write(`${d.slice(0, 1500)}\n`);
});
/** Ghi lại một bí mật vừa sinh ra để cuối cùng đi tìm nó trong nhật ký. */
export const biMat = (...s: string[]) => appendFileSync(TEP_BI_MAT, `${s.filter((x) => typeof x === 'string' && x).join('\n')}\n`);

/** Có TEST_DATABASE_URL thì mỗi file test dùng một CSDL PostgreSQL riêng; không có thì dùng bản nhúng trong bộ nhớ. */
async function moCsdl(): Promise<{ db: Db; don: () => Promise<void> }> {
  const goc = process.env.TEST_DATABASE_URL;
  if (!goc) {
    const db = await moDb();
    return { db, don: () => db.dong() };
  }
  const ten = `thu_${randomUUID().replaceAll('-', '')}`;
  const q = async (sql: string) => {
    const k = new pg.Client({ connectionString: goc });
    await k.connect();
    await k.query(sql);
    await k.end();
  };
  await q(`create database ${ten}`);
  const u = new URL(goc);
  u.pathname = `/${ten}`;
  const db = await moDb({ url: u.href });
  return { db, don: async () => (await db.dong(), await q(`drop database ${ten}`)) };
}

export const CAU_HINH: CauHinh = {
  moiTruong: 'thu',
  cong: 0,
  thuMuc: '',
  khoaMaHoa: Buffer.alloc(32, 'khoa-thu-cua-bai-kiem'),
  tinProxy: false,
  gioiHanPhut: 1_000_000,
  // Phần lớn bài thử đăng nhập từ nhiều máy khác nhau; luật hai máy có bài riêng ở test/hai-may.test.ts.
  gioiHanMay: false,
};
/** Giả địa chỉ mạng của máy gọi tới, để giới hạn tần suất theo địa chỉ không chặn nhầm bài thử. */
export const tuMay = (ip: string) => ({ incoming: { socket: { remoteAddress: ip } } });
let soMay = 0;
export async function dung(ch: Partial<CauHinh> = {}, zalo?: GoiMang) {
  const { db, don } = await moCsdl();
  await khoiTao(db);
  const [a] = await db.q(`insert into chi_nhanh (ten) values ('Một') returning id`);
  const [b] = await db.q(`insert into chi_nhanh (ten, tao_luc) values ('Hai', now() + interval '1 second') returning id`);
  const mk = await taoMatKhau(MK);
  for (const [ten, vt] of [
    ['chu', 'chu'],
    ['quanly', 'quan_ly'],
    ['thungan', 'thu_ngan'],
    ['thungan2', 'thu_ngan'],
    ['thukho', 'kho'],
    ['ketoan', 'ke_toan'],
  ]) {
    const [n] = await db.q('insert into nguoi_dung (ten_dang_nhap, ten, vai_tro, mat_khau) values ($1,$1,$2,$3) returning id', [ten, vt, mk]);
    await db.q('insert into nguoi_dung_chi_nhanh values ($1,$2)', [n!.id, a!.id]);
    await db.q('insert into nhan_vien (id, ma, ten, nguoi_dung_id, chi_nhanh_id) values ($1,$2,$2,$1,$3)', [n!.id, ten, a!.id]);
    await db.q('insert into nhan_vien_chi_nhanh values ($1,$2)', [n!.id, a!.id]);
  }
  const app = taoApp(db, { cauHinh: { ...CAU_HINH, ...ch }, zalo });
  const goi = async (cookie: string, cn: string | undefined, method: string, url: string, body?: unknown) => {
    const r = await app.request(url, {
      method,
      headers: { cookie, 'x-ung-dung': '1', ...(cn ? { 'x-chi-nhanh': cn } : {}), 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { ma: r.status, ...((await r.json()) as any), r };
  };
  const vao = async (ten: string, cn = a!.id as string) => {
    const r = await app.request(
      '/api/dang-nhap',
      {
        method: 'POST',
        headers: { 'x-ung-dung': '1', 'content-type': 'application/json' },
        body: JSON.stringify({ ten_dang_nhap: ten, mat_khau: MK }),
      },
      tuMay(`10.0.0.${++soMay}`),
    );
    expect(r.status).toBe(200);
    const ck = cookie(r);
    biMat(MK, ...ck.split('; ').map((x) => x.split('=')[1] ?? ''));
    const thu = async (m: string, u: string, b?: unknown) => {
      const x = await app.request(u, {
        method: m,
        headers: { cookie: ck, 'x-ung-dung': '1', 'x-chi-nhanh': cn, 'content-type': 'application/json' },
        body: b === undefined ? undefined : JSON.stringify(b),
      });
      return { status: x.status, body: (x.headers.get('content-type')?.startsWith('image') ? null : await x.json()) as any };
    };
    const ok = async (m: string, u: string, b?: unknown) => {
      const x = await thu(m, u, b);
      if (x.status !== 200) throw new Error(`${m} ${u}: ${x.status} ${x.body.loi}`);
      return x.body;
    };
    return {
      cookie: ck,
      thu,
      get: (u: string) => ok('GET', u),
      post: (u: string, b: unknown = {}) => ok('POST', u, b),
      put: (u: string, b: unknown) => ok('PUT', u, b),
    };
  };
  return { db, app, don, goi, vao, a: a!.id as string, b: b!.id as string };
}
/** Gộp các cookie máy chủ vừa đặt, như trình duyệt. */
export const cookie = (r: Response, cu = '') => {
  const m = new Map(
    cu
      .split('; ')
      .filter(Boolean)
      .map((x) => x.split('=') as [string, string]),
  );
  for (const x of r.headers.getSetCookie()) {
    const [k, v] = x.split(';')[0]!.split('=') as [string, string];
    if (v) m.set(k, v);
    else m.delete(k);
  }
  return [...m].map((x) => x.join('=')).join('; ');
};
export type May = Awaited<ReturnType<typeof dung>>;
export type Nguoi = Awaited<ReturnType<May['vao']>>;

export async function taoHang(n: Nguoi, ten: string, o: Record<string, unknown> = {}) {
  const { id } = await n.post('/api/hang-hoa', { ten, don_vi: 'cái', gia_ban: 0, ...o });
  const h = await n.get(`/api/hang-hoa/${id}`);
  return { id: id as string, dv: h.don_vi_id as string, phu: h.don_vi_phu as { id: string; ten: string }[], ma: h.ma as string };
}
export const ton = async (n: Nguoi, id: string) => {
  const h = await n.get(`/api/hang-hoa/${id}`);
  return [Number(h.ton), Number(h.gia_von), Number(h.gia_tri)];
};
export const tm = (so_tien: number) => [{ phuong_thuc: 'tien_mat', so_tien }];
export const homNay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** Bất biến của ba sổ, chạy sau mỗi file test. */
export async function kiemSo(db: Db) {
  const rong = async (sql: string) => expect(await db.q(sql)).toEqual([]);
  await rong(`select k.* from ton_kho k left join (select chi_nhanh_id, hang_hoa_id, sum(so_luong) sl, sum(gia_tri + dieu_chinh) gt from the_kho group by 1,2) s using (chi_nhanh_id, hang_hoa_id)
              where k.so_luong <> coalesce(s.sl,0) or k.gia_tri <> coalesce(s.gt,0)`);
  await rong(
    `select * from (select so_luong, ton_cuoi, lag(ton_cuoi,1,0::numeric) over (partition by chi_nhanh_id, hang_hoa_id order by stt) truoc from the_kho) x where truoc + so_luong <> ton_cuoi`,
  );
  await rong(
    `select d.ten, d.no, s.t from doi_tac d left join (select doi_tac_id, sum(so_tien) t from so_no group by 1) s on s.doi_tac_id = d.id where d.no <> coalesce(s.t,0)`,
  );
  await rong(
    `select * from (select so_tien, du_cuoi, lag(du_cuoi,1,0::bigint) over (partition by doi_tac_id order by stt) truoc from so_no) x where truoc + so_tien <> du_cuoi`,
  );
  await rong(
    `select s.ma from so_no s join doi_tac d on d.id = s.doi_tac_id where s.loai = 'can_tru' group by s.ma having count(*) <> 2 or sum(s.so_tien) filter (where d.loai = 'khach') is distinct from sum(s.so_tien) filter (where d.loai = 'ncc')`,
  );
  await rong(
    `select c.ma from chung_tu c join chung_tu_dong d on d.chung_tu_id = c.id where c.loai in ('HD','PN') group by c.id having sum(d.giam_phan_bo) <> c.giam_gia or sum(d.thanh_tien) - c.giam_gia + c.phu_phi <> c.tong`,
  );
  await rong(`select g.id from chung_tu_dong g left join (select d.dong_goc_id, sum(d.so_luong) sl, sum(d.thanh_tien) t from chung_tu_dong d join chung_tu c on c.id = d.chung_tu_id and c.trang_thai not in ('huy','tam') where d.dong_goc_id is not null group by 1) x on x.dong_goc_id = g.id join chung_tu cha on cha.id = g.chung_tu_id
              where g.so_da_tra <> coalesce(x.sl,0) or g.tien_da_tra <> (case when cha.loai in ('DH','DN') then 0 else coalesce(x.t,0) end)`);
  await rong(`select c.ma from chung_tu c left join phieu_quy p on p.chung_tu_id = c.id and p.loai <> 'chi_phi_nhap' where c.trang_thai <> 'tam' and c.loai in ('HD','TH','PN','TN','DV') group by c.id
              having abs(coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0)) <> case when c.trang_thai = 'huy' then 0 else c.da_tra - c.tru_coc end`);
  // Phiếu mua dịch vụ: phần chưa trả nằm đúng ở nợ nhà cung cấp. Chuyển quỹ: hai phiếu bằng tiền nhau, cùng còn hoặc cùng hủy.
  await rong(
    `select c.ma from chung_tu c where c.loai = 'DV' and (select coalesce(sum(n.so_tien), 0) from so_no n where n.chung_tu_id = c.id) <> case when c.trang_thai = 'huy' then 0 else c.tong - c.da_tra end`,
  );
  // Tiền sửa chữa của phiếu đã trả khách bằng phiếu thu cộng phần ghi nợ; chưa trả, mở lại hay hủy thì cả hai bằng 0.
  await rong(
    `select s.ma from sua_chua s left join phieu_quy p on p.id = s.phieu_id and not p.da_huy where case when s.trang_thai = 'da_tra' then s.phi else 0 end <> coalesce(p.so_tien, 0) + coalesce((select sum(n.so_tien) from so_no n where n.sua_chua_id = s.id), 0)`,
  );
  await rong(
    `select p.ma from phieu_quy p left join phieu_quy t on t.chuyen_tu_id = p.id where p.loai = 'chuyen_quy' and p.chieu = 'chi' and p.dao_cua_id is null and (t.so_tien, t.da_huy, t.chi_nhanh_id) is distinct from (p.so_tien, p.da_huy, p.chi_nhanh_id)`,
  );
  await rong(
    `select c.ma from chung_tu c where c.loai = 'DH' and c.coc_con <> (select coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0) from phieu_quy p where p.chung_tu_id = c.id) - (select coalesce(sum(h.tru_coc),0) from chung_tu h where h.goc_id = c.id and h.trang_thai <> 'huy')`,
  );
  // Tiền bán voucher khớp với các voucher đã bán; phiếu đã hủy thì mọi voucher của phiếu phải ngừng.
  await rong(
    `select p.ma from phieu_quy p left join voucher v on v.phieu_id = p.id where p.loai = 'ban_voucher' and p.dao_cua_id is null group by p.id having p.so_tien <> coalesce(sum(v.gia_ban) filter (where v.hoat_dong = not p.da_huy), 0)`,
  );
  // Hàng tặng luôn 0 đồng; voucher ghi trên hóa đơn còn hiệu lực thì đúng là voucher đang bị hóa đơn đó giữ.
  await rong(`select id from chung_tu_dong where qua_km_id is not null and (thanh_tien <> 0 or giam_phan_bo <> 0)`);
  await rong(
    `select v.ma from chung_tu_voucher x join voucher v on v.id = x.voucher_id and v.so_lan = 1 join chung_tu c on c.id = x.chung_tu_id where c.trang_thai <> 'huy' and v.chung_tu_id is distinct from c.id`,
  );
  await rong(
    `select d.ten from doi_tac d left join (select doi_tac_id, sum(diem) t from so_diem group by 1) s on s.doi_tac_id = d.id where d.diem <> coalesce(s.t,0)`,
  );
  await rong(
    `select * from ton_lo k left join (select chi_nhanh_id, lo_id, sum(so_luong) t from the_lo group by 1, 2) s using (chi_nhanh_id, lo_id) where k.so_luong <> coalesce(s.t,0)`,
  );
  await rong(
    `select l.hang_hoa_id from ton_lo k join lo_hang l on l.id = k.lo_id join ton_kho t on t.hang_hoa_id = l.hang_hoa_id and t.chi_nhanh_id = k.chi_nhanh_id group by l.hang_hoa_id, k.chi_nhanh_id, t.so_luong having sum(k.so_luong) > greatest(t.so_luong, 0)`,
  );
}

/** Hủy chứng từ phải ghi lý do. */
export const HUY = { ly_do: 'Bài thử hủy' };
/** Sổ là chỉ ghi thêm, nên muốn giả làm chứng từ cũ phải tắt chốt của cơ sở dữ liệu trong đúng giao dịch này. */
export const luiNgay = (db: Db, sql: string, ts: unknown[]) =>
  db.tx(async (t) => {
    await t.q(`set local session_replication_role = 'replica'`);
    await t.q(sql, ts);
  });
