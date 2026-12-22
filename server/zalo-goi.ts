// Gọi máy chủ Zalo: đổi mã vào, đọc mẫu tin, gửi tin theo mẫu. Không đụng cơ sở dữ liệu, không ghi khóa hay số điện thoại ra nhật ký.
// Tài liệu: docs.zaloplatforms.com, mục ZBS (gửi tin qua SĐT) và OA (xác thực và ủy quyền).
export type GoiMang = (url: string, o?: RequestInit) => Promise<Response>;

/**
 * Vì sao Zalo không nhận:
 * - ma_vao: mã vào hết hạn, đổi mã rồi gửi lại được ngay
 * - chung: hỏng cho mọi khách (hết tiền, mẫu bị khóa, mất quyền), phải dừng và báo chủ
 * - khach: chỉ khách này không nhận được
 * - tam: chắc chắn chưa gửi, thử lại sau được
 * - khong_ro: có thể đã gửi rồi, không được tự gửi lại
 */
export type LyDo = 'ma_vao' | 'chung' | 'khach' | 'tam' | 'khong_ro';
export class LoiZalo extends Error {
  constructor(
    public lyDo: LyDo,
    cau: string,
  ) {
    super(cau);
  }
}

const OAUTH = 'https://oauth.zaloapp.com/v4/oa/access_token';
const TIN = 'https://business.openapi.zalo.me';
const HAN_CHO = 10_000;
/** Lỗi xảy ra trước khi nối được tới Zalo, nên tin chắc chắn chưa đi. */
const CHUA_NOI = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

type TraLoi = Record<string, unknown> & { error?: number; data?: unknown };
async function goi(mang: GoiMang, url: string, o: RequestInit): Promise<TraLoi> {
  let r: Response;
  try {
    r = await mang(url, { ...o, redirect: 'error', signal: AbortSignal.timeout(HAN_CHO) });
  } catch (e) {
    const ma = (e as { cause?: { code?: string } }).cause?.code ?? '';
    if (CHUA_NOI.has(ma)) throw new LoiZalo('tam', 'Máy chủ chưa nối được tới Zalo');
    throw new LoiZalo('khong_ro', 'Zalo không trả lời kịp');
  }
  const kq = (await r.json().catch(() => null)) as TraLoi | null;
  if (!kq || typeof kq !== 'object' || r.status >= 500) throw new LoiZalo('khong_ro', `Zalo trả lời không đọc được (mã ${r.status})`);
  return kq;
}

export interface MaVao {
  vao: string;
  lamMoi: string;
  het: Date;
}
/** Mã làm mới dùng đúng một lần: gọi xong phải cất ngay mã mới Zalo vừa trả. */
export async function doiMaVao(mang: GoiMang, o: { ungDung: string; khoa: string; lamMoi: string }): Promise<MaVao> {
  const kq = await goi(mang, OAUTH, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', secret_key: o.khoa },
    body: new URLSearchParams({ app_id: o.ungDung, refresh_token: o.lamMoi, grant_type: 'refresh_token' }).toString(),
  });
  if (typeof kq.access_token !== 'string' || typeof kq.refresh_token !== 'string')
    throw new LoiZalo('chung', `Zalo không nhận khóa kết nối (mã ${Number(kq.error) || 'trống'}). Hãy lấy Refresh Token mới rồi nối lại`);
  const giay = Number(kq.expires_in) || 3600;
  return { vao: kq.access_token, lamMoi: kq.refresh_token, het: new Date(Date.now() + giay * 1000) };
}

/** Câu tiếng Việt cho từng mã lỗi hay gặp. Mã lạ thì chỉ tính là hỏng riêng tin đó. */
const MA_LOI: Record<number, [LyDo, string]> = {
  [-100]: ['khong_ro', 'Zalo báo lỗi không xác định'],
  [-124]: ['ma_vao', 'Mã vào Zalo hết hạn'],
  [-216]: ['ma_vao', 'Mã vào Zalo hết hạn'],
  [-32]: ['tam', 'Zalo báo gửi quá nhanh'],
  [-133]: ['tam', 'Zalo không cho gửi tin này vào ban đêm'],
  [-144]: ['tam', 'OA đã hết lượt gửi trong ngày'],
  [-1441]: ['tam', 'OA đã hết lượt gửi trong ngày'],
  [-147]: ['tam', 'Mẫu tin đã hết lượt gửi trong ngày'],
  [-1471]: ['tam', 'Khách này đã nhận đủ số tin trong tháng'],
  [-108]: ['khach', 'Số điện thoại không hợp lệ'],
  [-110]: ['khach', 'Zalo của khách quá cũ, chưa nhận được tin này'],
  [-114]: ['khach', 'Tài khoản Zalo của khách không nhận được tin'],
  [-118]: ['khach', 'Số này không có Zalo hoặc đã bị khóa'],
  [-119]: ['khach', 'Tài khoản Zalo của khách không nhận được tin'],
  [-134]: ['khach', 'Khách chưa đồng ý nhận tin trên Zalo'],
  [-139]: ['khach', 'Khách đã từ chối nhận loại tin này trên Zalo'],
  [-140]: ['khach', 'Khách không đủ điều kiện nhận tin này'],
  [-141]: ['khach', 'Khách đã từ chối nhận tin của cửa hàng trên Zalo'],
  [-105]: ['chung', 'Ứng dụng chưa liên kết với OA'],
  [-109]: ['chung', 'Mã mẫu tin không đúng'],
  [-115]: ['chung', 'Tài khoản ZBS hết tiền, cần nạp thêm'],
  [-117]: ['chung', 'OA hoặc ứng dụng chưa được dùng mẫu tin này'],
  [-120]: ['chung', 'OA chưa có quyền gửi tin qua số điện thoại'],
  [-125]: ['chung', 'Mã OA không hợp lệ'],
  [-126]: ['chung', 'Tài khoản ZBS hết tiền dành cho gửi thử'],
  [-131]: ['chung', 'Mẫu tin chưa được Zalo duyệt'],
  [-135]: ['chung', 'OA chưa có quyền gửi tin: chưa xác thực hoặc chưa mua gói'],
  [-1351]: ['chung', 'OA bị Zalo chặn gửi tin vì vi phạm'],
  [-136]: ['chung', 'OA chưa liên kết với tài khoản ZBS'],
  [-137]: ['chung', 'Tài khoản ZBS thanh toán không được'],
  [-138]: ['chung', 'Ứng dụng chưa có quyền gửi tin'],
  [-146]: ['chung', 'Mẫu tin bị Zalo khóa vì chất lượng thấp'],
};
const nem = (kq: TraLoi) => {
  const ma = Number(kq.error);
  if (ma === 0) return;
  const [lyDo, cau] = MA_LOI[ma] ?? ['khach', 'Zalo không nhận tin này'];
  throw new LoiZalo(lyDo, `${cau} (mã ${Number.isFinite(ma) ? ma : 'trống'})`);
};

export interface ThamSoMau {
  ten: string;
  batBuoc: boolean;
  kieu: string;
  toiDa: number;
}
export interface MauTin {
  ten: string;
  trangThai: string;
  gia: number;
  thamSo: ThamSoMau[];
}
export async function docMauTin(mang: GoiMang, vao: string, id: string): Promise<MauTin> {
  const kq = await goi(mang, `${TIN}/template/info/v2?template_id=${encodeURIComponent(id)}`, {
    headers: { access_token: vao, 'content-type': 'application/json' },
  });
  nem(kq);
  const d = (kq.data ?? {}) as Record<string, unknown>;
  const ds = Array.isArray(d.listParams) ? (d.listParams as Record<string, unknown>[]) : [];
  return {
    ten: String(d.templateName ?? '').slice(0, 200),
    trangThai: String(d.status ?? ''),
    gia: Math.max(0, Math.round(Number(d.price_sdt ?? d.price) || 0)),
    thamSo: ds.map((p) => ({
      ten: String(p.name),
      batBuoc: p.require !== false,
      kieu: String(p.type ?? 'STRING'),
      toiDa: Number(p.maxLength) || 200,
    })),
  };
}

export interface TinGui {
  sdt: string;
  mau: string;
  duLieu: Record<string, string>;
  maTheoDoi: string;
  /** Chỉ gửi tới người quản trị OA hoặc ứng dụng, để xem thử mẫu tin. */
  thu?: boolean;
}
/** Trả về mã tin Zalo cấp. Zalo nhận tin không có nghĩa là khách đã đọc. */
export async function guiTin(mang: GoiMang, vao: string, t: TinGui): Promise<string> {
  const kq = await goi(mang, `${TIN}/message/template`, {
    method: 'POST',
    headers: { access_token: vao, 'content-type': 'application/json' },
    body: JSON.stringify({
      ...(t.thu ? { mode: 'development' } : {}),
      phone: t.sdt,
      template_id: t.mau,
      template_data: t.duLieu,
      tracking_id: t.maTheoDoi,
    }),
  });
  nem(kq);
  return String((kq.data as { msg_id?: unknown } | undefined)?.msg_id ?? '').slice(0, 100);
}

/** Zalo giả cho bản chạy thử và bài thử: nhận mọi thứ, không có gì ra khỏi máy. */
export const zaloGia: GoiMang = async (url) => {
  if (url === OAUTH) return Response.json({ access_token: 'vao-gia', refresh_token: 'lam-moi-gia', expires_in: '90000' });
  if (url.startsWith(`${TIN}/template/info/v2`))
    return Response.json({
      error: 0,
      message: 'Success',
      data: {
        templateName: 'Mẫu cảm ơn chạy thử',
        status: 'ENABLE',
        price_sdt: '300',
        listParams: [
          { name: 'ten_khach', require: true, type: 'STRING', maxLength: 30 },
          { name: 'ma_don', require: true, type: 'STRING', maxLength: 30 },
          { name: 'diem_hien_co', require: true, type: 'STRING', maxLength: 30 },
        ],
      },
    });
  return Response.json({ error: 0, message: 'Success', data: { msg_id: 'tin-gia', sent_time: String(Date.now()) } });
};
