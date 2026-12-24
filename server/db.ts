import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import type { DoiTac, DongPhieu, Phieu, PhieuQuy } from '../shared/kieu.ts';
import { chiTietLoi, ghiMay } from './ghi-may.ts';

export type Dong = Record<string, unknown>;
/** Ô ngày giờ đọc thẳng từ cơ sở dữ liệu là Date, ra tới trình duyệt mới thành chữ. */
type NgayGio<T, K extends keyof T> = Omit<T, K> & { [k in K]: null extends T[k] ? Date | null : Date };
/** Dòng của bảng chung_tu, đọc bằng select *. */
export type BangChungTu = NgayGio<
  Omit<Phieu, 'doi_tac' | 'nguoi_tao' | 'nguoi_ban' | 'chi_nhanh' | 'chi_nhanh_den' | 'ma_goc'>,
  'thoi_gian' | 'huy_luc' | 'nhan_luc' | 'tao_luc' | 'hen_ngay' | 'mat_mang_luc' | 'sua_luc' | 'lap_tam_luc'
>;
/** Dòng của bảng chung_tu_dong. */
export type BangDong = Omit<DongPhieu, 'gia_tri_von' | 'ma' | 'ten' | 'loai_hang' | 'theo_doi' | 'lo' | 'lo_con' | 'don_vi_goc' | 'thanh_phan'> & {
  gia_tri_von: string;
};
/** Dòng của bảng phieu_quy. */
export type BangQuy = NgayGio<Omit<PhieuQuy, 'tai_khoan' | 'ma_chung_tu' | 'nguoi_tao'>, 'thoi_gian'>;
/** Dòng của bảng doi_tac. */
export type BangDoiTac = NgayGio<
  Omit<DoiTac, 'nhom_giam' | 'nhom_bang_gia' | 'cho_thu_ho' | 'tong_mua' | 'co_anh' | 'anh_ban'>,
  'tao_luc' | 'ngay_sinh'
> & {
  ten_tim: string;
  anh: string;
};
export interface Tx {
  q<T = Dong>(sql: string, thamSo?: unknown[]): Promise<T[]>;
}
export interface Db extends Tx {
  tx<T>(viec: (t: Tx) => Promise<T>): Promise<T>;
  dong(): Promise<void>;
}

/** bigint của cơ sở dữ liệu là tiền đồng. Vượt 2^53 thì báo lỗi, không làm tròn lặng lẽ. */
const soLon = (s: string) => {
  const n = Number(s);
  if (!Number.isSafeInteger(n)) throw new Error(`Số ${s} vượt khoảng tính chính xác`);
  return n;
};

/** Có DATABASE_URL thì dùng máy chủ PostgreSQL; không có thì dùng PostgreSQL nhúng trong thư mục `du-lieu`. `toi`: chỉ nâng cấp tới bản này (bài thử nâng cấp dùng). */
export async function moDb(o: { url?: string; thuMuc?: string; toi?: string } = {}): Promise<Db> {
  const db = o.url ? moMayChu(o.url) : await moNhung(o.thuMuc);
  await nangCap(db, o.toi);
  return db;
}

function moMayChu(url: string): Db {
  pg.types.setTypeParser(20, soLon);
  // Tắt biên dịch trước truy vấn (jit): báo cáo ở cỡ cửa hàng chạy dưới 0,3 giây mà riêng việc biên dịch đã mất 0,5 giây.
  // Mỗi câu hỏi chỉ một tiến trình đọc: chia ra nhiều tiến trình thì phải mượn bộ nhớ dùng chung, mà hộp cơ sở dữ liệu chỉ có 64 MB,
  // vài báo cáo nặng mở cùng lúc là báo lỗi. Đo ở sổ ba năm: báo cáo không chậm hơn, lúc nhiều người dùng còn nhanh hơn.
  const pool = new pg.Pool({ connectionString: url, max: 20, options: '-c jit=off -c max_parallel_workers_per_gather=0' });
  pool.on('error', (e) => ghiMay('loi', 'mat_ket_noi_csdl', chiTietLoi(e)));
  return {
    q: async (sql, ts) => (await pool.query(sql, ts)).rows,
    tx: (viec) =>
      thuLai(async () => {
        const k = await pool.connect();
        try {
          await k.query('begin');
          const kq = await viec({ q: async (sql, ts) => (await k.query(sql, ts)).rows });
          await k.query('commit');
          return kq;
        } catch (e) {
          await k.query('rollback').catch(() => undefined);
          throw e;
        } finally {
          k.release();
        }
      }),
    dong: () => pool.end(),
  };
}

async function moNhung(thuMuc?: string): Promise<Db> {
  const p = await PGlite.create(thuMuc, { parsers: { 20: soLon } });
  return {
    q: async (sql, ts) => (await p.query<Dong>(sql, ts)).rows as never[],
    tx: (viec) => p.transaction((t) => viec({ q: async (sql, ts) => (await t.query<Dong>(sql, ts)).rows as never[] })),
    dong: () => p.close(),
  };
}

/** Hai giao dịch khóa chéo nhau: PostgreSQL hủy một bên, chạy lại bên đó. */
async function thuLai<T>(viec: () => Promise<T>, lan = 5): Promise<T> {
  try {
    return await viec();
  } catch (e) {
    const ma = (e as { code?: string } | null)?.code;
    if (lan > 0 && (ma === '40P01' || ma === '40001')) {
      await new Promise((r) => setTimeout(r, Math.random() * 100));
      return thuLai(viec, lan - 1);
    }
    throw e;
  }
}

export async function nangCap(db: Db, toi = '9999') {
  const goc = new URL('./migrations/', import.meta.url);
  await db.q('create table if not exists phien_ban_csdl (ten text primary key, luc timestamptz not null default now())');
  const co = new Set((await db.q<{ ten: string }>('select ten from phien_ban_csdl')).map((r) => r.ten));
  for (const ten of readdirSync(goc)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (co.has(ten) || ten.slice(0, 4) > toi) continue;
    const lenh = tachLenh(readFileSync(new URL(ten, goc), 'utf8'));
    await db.tx(async (t) => {
      for (const l of lenh) await t.q(l);
      await t.q('insert into phien_ban_csdl (ten) values ($1)', [ten]);
    });
  }
}

/** Tách từng lệnh: dấu chấm phẩy ở cuối dòng là hết lệnh, trừ khi đang nằm trong thân hàm $$ … $$. */
export function tachLenh(sql: string): string[] {
  const ra: string[] = [];
  let gom = '';
  let than = false;
  for (const tho of sql.split('\n')) {
    const dong = than ? tho : tho.replace(/--.*$/, '');
    gom += `${dong}\n`;
    if ((dong.match(/\$\$/g) ?? []).length % 2) than = !than;
    if (!than && /;\s*$/.test(dong)) {
      ra.push(gom.trim().replace(/;$/, ''));
      gom = '';
    }
  }
  return [...ra, gom.trim()].filter(Boolean);
}
