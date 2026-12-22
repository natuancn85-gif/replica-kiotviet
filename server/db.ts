import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { chiTietLoi, ghiMay } from './ghi-may.ts';

// biome-ignore lint/suspicious/noExplicitAny: cột của một dòng tùy câu SQL; nơi cần chắc kiểu thì khai kiểu ngay ở q<...>
export type Dong = Record<string, any>;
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
  const pool = new pg.Pool({ connectionString: url, max: 20 });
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
