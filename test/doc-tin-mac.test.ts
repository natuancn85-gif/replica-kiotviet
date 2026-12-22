// Chương trình đọc tin trên máy Mac: chạy đúng tệp sẽ cài, với một kho Tin nhắn giả dựng bằng SQLite. Phần quyền của macOS phải thử trên máy thật.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createContext, runInContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { docTin } from '../shared/tien-ve.ts';

interface TrangThai {
  moc: number;
  bat_dau: number;
  ten: string[];
  loi: string;
  app: number;
}
interface May {
  hoi: (cau: string) => unknown[];
  gui: (b: Goi) => { ma: number; than: object };
}
interface Goi {
  tin?: { nguoi_gui: string; noi_dung: string; luc: string };
  loi?: string;
}
const o = createContext({}) as { laOtp: (s: string) => boolean; docThan: (h: string) => string; motLuot: (t: TrangThai, m: May) => TrangThai };
runInContext(readFileSync(new URL('../van-hanh/mac/doc-tin.js', import.meta.url), 'utf8'), o);

/** Gói chữ như macOS cất trong attributedBody. */
const goiThan = (s: string) => {
  const b = Buffer.from(s, 'utf8');
  const dai = b.length < 0x80 ? [b.length] : [0x81, b.length & 255, b.length >> 8];
  return Buffer.concat([Buffer.from('\x04\x0bstreamtyped\x81\xe8\x03\x84\x01@\x84\x84\x84\x12NSAttributedString\x00\x84\x84\x08NSObject\x00\x85\x92\x84\x84\x84\x08NSString\x01\x94\x84\x01+', 'latin1'), Buffer.from(dai), b, Buffer.from('\x86\x84\x02iI', 'latin1')]); // biome-ignore format: gọn
};

let kho: DatabaseSync;
let nhan: Goi[];
let app: (b: Goi) => number;
let hong = '';
const NAY = 800_000_000;
const may: May = {
  hoi: (cau) => {
    if (hong) throw Object.assign(new Error(hong), { loi: hong });
    return kho.prepare(cau).all();
  },
  gui: (b) => {
    const ma = app(b);
    if (ma === 200) nhan.push(b);
    return { ma, than: ma === 200 ? { nguoi_gui: ['vietcombank', "o'bank"] } : {} };
  },
};
const moi = (): TrangThai => ({ moc: 0, bat_dau: NAY, ten: [], loi: '', app: 0 });
const them = (gui: string, chu: string, k: { than?: boolean; toi?: number; dv?: string; luc?: number } = {}) => {
  kho.prepare('insert or ignore into handle (id) values (?)').run(gui);
  kho
    .prepare(
      'insert into message (text, attributedBody, handle_id, date, is_from_me, service) values (?, ?, (select ROWID from handle where id = ?), ?, ?, ?)',
    )
    .run(k.than ? null : chu, k.than ? goiThan(chu) : null, gui, BigInt(k.luc ?? NAY + 60) * 1_000_000_000n, k.toi ?? 0, k.dv ?? 'SMS');
};
const tinNhan = () => nhan.flatMap((b) => (b.tin ? [b.tin.noi_dung] : []));
beforeEach(() => {
  kho = new DatabaseSync(':memory:');
  kho.exec(
    'create table handle (ROWID integer primary key autoincrement, id text unique); create table message (ROWID integer primary key, text text, attributedBody blob, handle_id int, date int, is_from_me int, service text)',
  );
  nhan = [];
  app = () => 200;
  hong = '';
});

describe('chọn tin', () => {
  it('chỉ lấy tin SMS nhận từ đúng tên ngân hàng, từ lúc cài; không đụng tin của người khác', () => {
    them('VIETCOMBANK(smsft)', 'TK 1 +1,000VND a');
    them('Vietcombank', 'TK 1 +2,000VND b', { than: true });
    them("O'Bank", 'TK 1 +3,000VND c');
    them('+84912345678', 'riêng tư +4,000VND');
    them('Vietcombank2', 'giả +5,000VND');
    them('Vietcombank', 'tôi gửi +6,000VND', { toi: 1 });
    them('Vietcombank', 'iMessage +7,000VND', { dv: 'iMessage' });
    them('Vietcombank', 'tin cũ +8,000VND', { luc: NAY - 1 });
    const t = o.motLuot(moi(), may);
    expect(tinNhan()).toEqual(['TK 1 +1,000VND a', 'TK 1 +2,000VND b', 'TK 1 +3,000VND c']);
    expect(nhan[1]!.tin!.luc).toBe(new Date((NAY + 60 + 978_307_200) * 1000).toISOString());
    expect([t.app, t.loi]).toEqual([200, '']);
    nhan = [];
    o.motLuot(t, may);
    expect(tinNhan()).toEqual([]);
  });
  it('tin có mã xác nhận không rời khỏi máy, cùng luật với app', () => {
    const ds = [
      'Ma OTP cua quy khach la 123456. GD +500,000 VND',
      '123456 la ma xac thuc giao dich +500,000VND',
      'Mã xác nhận: 998877 cho giao dịch +500,000VND',
      'TK 1 +500,000VND. Khong cung cap ma OTP cho bat ky ai',
      'TK 1 +500,000VND ND: thanh toan',
    ];
    for (const s of ds) {
      const d = docTin(s);
      expect(o.laOtp(s), s).toBe(!d.duoc && d.lyDo === 'otp');
      them('Vietcombank', s);
    }
    const t = o.motLuot(moi(), may);
    expect(tinNhan()).toEqual(ds.slice(3));
    expect(JSON.stringify([nhan, t])).not.toMatch(/123456|998877/);
  });
  it('đọc được tin dài, có dấu; ô hỏng thì trả rỗng, không văng lỗi', () => {
    const dai = `Số dư TK 1 +1,000VND ${'nội dung '.repeat(60)}`;
    expect(o.docThan(goiThan(dai).toString('hex').toUpperCase())).toBe(dai);
    expect(['', '00', '4E53537472696E67', '4E53537472696E672B', '4E53537472696E672B05FFFF', '4E53537472696E672B02FFFF'].map(o.docThan)).toEqual(Array(6).fill('')); // biome-ignore format: gọn
  });
});

describe('không mất tin, không kẹt', () => {
  it('app tắt giữa chừng thì giữ mốc, lần sau gửi bù đủ', () => {
    for (let i = 1; i <= 120; i++) them('Vietcombank', `TK 1 +${i},000VND`);
    let n = 0;
    app = (b) => (b.tin && ++n > 70 ? 0 : 200);
    let t = o.motLuot(moi(), may);
    expect([tinNhan().length, t.moc]).toEqual([70, 70]);
    app = () => 503;
    t = o.motLuot(t, may);
    expect(t.moc).toBe(70);
    app = () => 200;
    t = o.motLuot(t, may);
    expect(tinNhan()).toEqual(Array.from({ length: 120 }, (_, i) => `TK 1 +${i + 1},000VND`));
  });
  it('tin app từ chối vì hỏng thì bỏ qua, tin sau vẫn đi; khóa sai thì dừng', () => {
    them('Vietcombank', 'xấu');
    them('Vietcombank', 'tốt');
    app = (b) => (b.tin?.noi_dung === 'xấu' ? 400 : 200);
    expect(o.motLuot(moi(), may).moc).toBe(2);
    expect(tinNhan()).toEqual(['tốt']);
    app = () => 401;
    expect(o.motLuot(moi(), may)).toMatchObject({ moc: 0, app: 401 });
  });
  it('kho Tin nhắn tạo lại thì đọc lại từ lúc cài; app tự bỏ tin trùng', () => {
    them('Vietcombank', 'một');
    expect(o.motLuot({ ...moi(), moc: 9000 }, may).moc).toBe(1);
    expect(tinNhan()).toEqual(['một']);
  });
  it('mất quyền đọc thì báo app một lần mỗi khi đổi, có quyền lại thì đọc tiếp', () => {
    them('Vietcombank', 'một');
    hong = 'thieu_quyen';
    let t = o.motLuot(moi(), may);
    expect(nhan).toEqual([{}, { loi: 'thieu_quyen' }]);
    t = o.motLuot(t, may);
    expect(nhan.length).toBe(3);
    hong = '';
    t = o.motLuot(t, may);
    expect([t.loi, tinNhan()]).toEqual(['', ['một']]);
    expect(nhan.at(-1)).toEqual({});
  });
});
