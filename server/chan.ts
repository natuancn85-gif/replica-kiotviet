// Giới hạn tần suất, đo thời gian phản hồi, mã yêu cầu. Đếm trong bộ nhớ vì app chạy một tiến trình.
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { matchedRoutes } from 'hono/route';
import { ghiMay } from './ghi-may.ts';
import { bamMa, maNgan } from './mat-khau.ts';
import type { Bien } from './ngu-canh.ts';

export class BoDem {
  private o = new Map<string, { so: number; den: number }>();
  private donLuc = 0;
  constructor(private phut = 60_000) {}
  /** Trả về số giây phải chờ, 0 là được qua. */
  them(khoa: string, toiDa: number, nay = Date.now()): number {
    // Dọn khóa hết hạn phải duyệt cả bảng, nên nhiều khóa tới mấy cũng chỉ dọn mỗi giây một lần.
    if (this.o.size > 50_000 && nay >= this.donLuc) {
      this.donLuc = nay + 1000;
      for (const [k, v] of this.o) if (v.den <= nay) this.o.delete(k);
    }
    const x = this.o.get(khoa);
    if (!x || x.den <= nay) {
      this.o.set(khoa, { so: 1, den: nay + this.phut });
      return 0;
    }
    x.so++;
    return x.so > toiDa ? Math.ceil((x.den - nay) / 1000) : 0;
  }
}

export function diaChiMang(c: Context, tinProxy: boolean) {
  const qua = tinProxy ? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() : undefined;
  const o = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket?.remoteAddress;
  return qua || o || 'noi-bo';
}

/** Đường dẫn không cần đăng nhập và số lần mỗi phút cho một địa chỉ mạng. */
export const CONG_KHAI: Record<string, number> = {
  'GET /api/song': 120,
  'GET /api/san-sang': 120,
  'GET /api/may-nay': 60,
  'POST /api/dang-nhap': 30,
  'POST /api/dang-nhap-pin': 30,
  'POST /api/may-moi/ma': 30,
  'POST /api/may-moi/gui-lai': 10,
  'POST /api/lam-moi': 60,
  'POST /api/dang-xuat': 60,
  'POST /api/quen-mat-khau': 5,
  'POST /api/dat-lai-mat-khau': 10,
  'POST /api/tien-ve/nhan': 120, // không có phiên đăng nhập, kiểm bằng khóa bí mật riêng
};

export function gioiHan(o: { phut: number; tinProxy: boolean }): MiddlewareHandler<Bien> {
  const dem = new BoDem();
  return async (c, next) => {
    const ip = diaChiMang(c, o.tinProxy);
    const ten = `${c.req.method} ${c.req.path}`;
    const rieng = CONG_KHAI[ten];
    const phien = getCookie(c, 'phien');
    // Nhiều máy quầy chung một đường mạng, nên người đã đăng nhập đếm theo phiên, không theo địa chỉ mạng.
    const [khoa, toiDa] = rieng
      ? [`${ten}|${ip}`, Math.min(rieng, o.phut)]
      : phien && c.req.path.startsWith('/api/')
        ? [`p|${bamMa(phien)}`, o.phut]
        : [`ip|${ip}`, o.phut * 2];
    const cho = Math.max(dem.them(khoa, toiDa), rieng ? 0 : dem.them(`tong|${ip}`, o.phut * 20));
    if (cho) {
      c.header('retry-after', String(cho));
      return c.json({ loi: `Bạn thao tác quá nhanh. Hãy đợi ${cho} giây rồi thử lại` }, 429);
    }
    await next();
  };
}

/**
 * Người mở bằng http:// từ internet thì được đưa sang https://, để mật khẩu không bao giờ đi trần qua mạng wifi.
 * Chỉ xét khi có máy trung gian báo khách dùng http. Gọi thẳng trong máy chủ thì không có đầu mục này nên vẫn chạy.
 */
export function chiHttps(tinProxy: boolean): MiddlewareHandler<Bien> {
  return async (c, next) => {
    if (!tinProxy || c.req.header('x-forwarded-proto')?.split(',').at(-1)?.trim().toLowerCase() !== 'http') return next();
    const noi = c.req.header('host') ?? '';
    if (!['GET', 'HEAD'].includes(c.req.method) || !/^[a-z0-9.-]+$/i.test(noi))
      return c.json({ loi: 'Kết nối này không được mã hóa. Hãy mở lại app bằng địa chỉ bắt đầu bằng https://' }, 403);
    const { pathname, search } = new URL(c.req.url);
    return c.redirect(`https://${noi}${pathname}${search}`, 301);
  };
}

// ---------------------------------------------------------------- đo
interface So {
  lan: number;
  loi: number;
  tong_ms: number;
  lau_nhat: number;
  mau: number[];
}
export class DoLuong {
  so = new Map<string, So>();
  tu = new Date();
  /** Cửa sổ 5 phút để cảnh báo. */
  gan: { luc: number; ms: number; loi: boolean }[] = [];
  ghi(duong: string, ms: number, loi: boolean, nay = Date.now()) {
    const s = this.so.get(duong) ?? { lan: 0, loi: 0, tong_ms: 0, lau_nhat: 0, mau: [] };
    s.lan++;
    if (loi) s.loi++;
    s.tong_ms += ms;
    s.lau_nhat = Math.max(s.lau_nhat, ms);
    s.mau[s.lan % 200] = ms;
    this.so.set(duong, s);
    this.gan.push({ luc: nay, ms, loi });
    if (this.gan.length > 20_000) this.gan.splice(0, 10_000);
  }
  bang() {
    return [...this.so].map(([duong, s]) => {
      const m = s.mau.filter((x) => x !== undefined).sort((a, b) => a - b);
      return {
        duong,
        lan: s.lan,
        loi: s.loi,
        ti_le_loi: Math.round((s.loi / s.lan) * 10_000) / 100,
        trung_binh_ms: Math.round(s.tong_ms / s.lan),
        p95_ms: Math.round(m[Math.floor(m.length * 0.95)] ?? 0),
        lau_nhat_ms: Math.round(s.lau_nhat),
      };
    });
  }
  /** Tỉ lệ lỗi trên 5% hoặc 95% yêu cầu chậm hơn 2 giây trong 5 phút thì báo. Dưới 20 yêu cầu thì chưa đủ để kết luận. */
  canhBao(nay = Date.now()): string[] {
    this.gan = this.gan.filter((g) => g.luc > nay - 300_000);
    if (this.gan.length < 20) return [];
    const loi = this.gan.filter((g) => g.loi).length / this.gan.length;
    const p95 = this.gan.map((g) => g.ms).sort((a, b) => a - b)[Math.floor(this.gan.length * 0.95)] ?? 0;
    return [
      loi > 0.05 ? `Tỉ lệ lỗi 5 phút qua là ${Math.round(loi * 100)}%, vượt ngưỡng 5%` : '',
      p95 > 2000 ? `Phản hồi chậm: 95% yêu cầu mất tới ${Math.round(p95)} ms, vượt ngưỡng 2000 ms` : '',
    ].filter(Boolean);
  }
}
/**
 * Tên lệnh như đã khai trong app, ví dụ GET /api/chung-tu/:id. Mọi địa chỉ app không có thì gộp chung một dòng.
 * Lớp chặn chung khai bằng dấu *, nên chỉ khớp lớp chặn nghĩa là app không có lệnh này.
 */
const tenLenh = (c: Context) => {
  const r = matchedRoutes(c).find((x) => !x.path.includes('*'));
  return r && c.res.status !== 404 ? `${c.req.method} ${r.path}` : 'không có';
};
export function doYeuCau(d: DoLuong): MiddlewareHandler<Bien> {
  return async (c, next) => {
    const ma = maNgan(10);
    c.set('maYeuCau', ma);
    c.header('x-ma-yeu-cau', ma);
    const dau = performance.now();
    await next();
    if (!c.req.path.startsWith('/api/')) return;
    const ms = performance.now() - dau;
    const duong = `${c.req.method} ${c.req.path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')}`;
    d.ghi(tenLenh(c), ms, c.res.status >= 500);
    ghiMay(c.res.status >= 500 ? 'loi' : 'tin', 'yeu_cau', { ma, duong, trang_thai: c.res.status, ms: Math.round(ms), nguoi: c.get('ctx')?.nd.id });
  };
}
