// Mỗi tài khoản chỉ vào được trên tối đa 2 máy đã duyệt, riêng chủ cửa hàng 7 máy. "Máy" là một trình duyệt trên một thiết bị, nhận ra bằng cookie `may`.
// Máy lạ gõ đúng mật khẩu thì app sinh một mã 6 số cho CHỦ cửa hàng; chủ đọc mã cho nhân viên gõ vào, đó chính là duyệt.
// Riêng tài khoản chủ đã gõ đúng mã hai bước thì được duyệt luôn, vẫn trong hạn 7 máy.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { SAI_TOI_DA, suKien } from './an-ninh.ts';
import { daNoiZalo, nhanChu } from './bot-zalo.ts';
import type { Db, Tx } from './db.ts';
import { Loi, vuong } from './loi.ts';
import { bamMa, giaiMa, maHoa, maMoi } from './mat-khau.ts';

export const SO_MAY = 2;
export const SO_MAY_CHU = 7;
const soMay = (vaiTro: string) => (vaiTro === 'chu' ? SO_MAY_CHU : SO_MAY);
const MA_PHUT = 15;
/** Số lần gõ sai mã máy của một tài khoản trong một giờ, cộng mọi máy lạ. */
const MA_SAI_GIO = 15;
const CHO_TOI_DA = 5;
/** Giá trị của `pin_sai` khi máy bị đăng xuất từ xa: PIN hết dùng, và máy phải xóa dữ liệu đã lưu. Vào lại bằng mật khẩu thì về 0. */
export const DANG_XUAT_XA = 99;
/** Số tin Zalo, và số dòng báo động "xin vào máy mới", nhiều nhất cho một tài khoản trong một giờ. Quá mức thì mã chỉ hiện trong app. */
const TIN_GIO = 5;
/** Một máy đưa dấu cũ ra ngay sau lần vào trước tới lần thứ mấy trong một giờ thì báo động. */
const VAO_LAI_GIO = 3;
/** Mảnh câu SQL: phiên `p` đang ở máy đã duyệt. */
export const MAY_DA_DUYET =
  'exists (select 1 from thiet_bi_nguoi d where d.thiet_bi_id = p.thiet_bi_id and d.nguoi_dung_id = p.nguoi_dung_id and d.o_may is not null)';

interface MayNguoi {
  thietBi: string;
  nguoi: string;
}
interface DongMay {
  o_may: number | null;
  xin_luc: Date | null;
  ma_xin: string | null;
  con_han: boolean;
  gui_duoc: boolean;
}
const docDong = async (t: Tx, m: MayNguoi) =>
  (
    await t.q<DongMay>(
      `select o_may, xin_luc, ma_xin, coalesce(ma_xin is not null and ma_xin_het > now() and ma_xin_sai < $3, false) as con_han,
              coalesce(ma_xin_gui < now() - interval '1 minute', true) as gui_duoc
         from thiet_bi_nguoi where thiet_bi_id = $1 and nguoi_dung_id = $2`,
      [m.thietBi, m.nguoi, SAI_TOI_DA],
    )
  )[0];

/** Xếp máy vào một chỗ còn trống. Người gọi phải khóa dòng người dùng trước, để vai trò và số máy không đổi giữa chừng. */
async function capCho(
  t: Tx,
  m: MayNguoi,
  toiDa: number,
  cauDu = `Tài khoản này đã dùng đủ ${toiDa} máy. Nhờ chủ cửa hàng gỡ một máy cũ ở Thiết lập, An ninh rồi bấm lại`,
) {
  const [o] = await t.q<{ o: number }>(
    `update thiet_bi_nguoi set duyet_luc = now(), xin_luc = null, ma_xin = null, ma_xin_het = null, ma_xin_sai = 0,
            o_may = (select x from generate_series(1, $3::int) x where not exists (select 1 from thiet_bi_nguoi k where k.nguoi_dung_id = $2 and k.o_may = x) order by x limit 1)
      where thiet_bi_id = $1 and nguoi_dung_id = $2 and (select count(*) from thiet_bi_nguoi k where k.nguoi_dung_id = $2 and k.o_may is not null) < $3::int returning o_may as o`,
    [m.thietBi, m.nguoi, toiDa],
  );
  if (!o) throw vuong(cauDu);
}

/** Chặn dò mã: đổi máy, xóa cookie cũng không được thử thêm. */
const khoaDem = (nguoi: string) => `ma_may|${nguoi}`;
async function canConLuot(t: Tx, nguoi: string) {
  if ((await t.q('select 1 from chan_thu where khoa = $1 and den > now() and so >= $2', [khoaDem(nguoi), MA_SAI_GIO])).length)
    throw new Loi(429, 'Mã máy của tài khoản này bị gõ sai quá nhiều. Hãy đợi một giờ hoặc báo chủ cửa hàng');
}

const luc = () => new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); // biome-ignore format: gọn

/** Kết quả khi một người gõ đúng mật khẩu: máy đã duyệt thì vào, máy lạ thì phải chờ mã. `tin` là tin cần gửi về Zalo của chủ. */
export interface KetQuaMay {
  duoc: boolean;
  tin?: string;
}

/** Gọi sau khi đã đúng mật khẩu (và mã hai bước nếu có, `ma2` là đã gõ đúng mã đó), trong cùng giao dịch với việc cấp phiên. */
export async function xinVao(t: Tx, khoa: Buffer, m: MayNguoi & { may: string; ip: string; ma2?: boolean; dangThu?: boolean }): Promise<KetQuaMay> {
  const [n] = await t.q<{ ten: string; ten_dang_nhap: string; vai_tro: string }>(
    'select ten, ten_dang_nhap, vai_tro from nguoi_dung where id = $1 for update',
    [m.nguoi],
  );
  const d = await docDong(t, m);
  if (!n || !d) throw new Loi(401, 'Bạn cần đăng nhập');
  if (d.o_may) return { duoc: true };
  const toiDa = soMay(n.vai_tro);
  // Chế độ thử không hỏi mã nào, nhưng số máy của mỗi tài khoản vẫn như cũ.
  if (m.dangThu) {
    await capCho(t, m, toiDa);
    await suKien(t, 'may_la', `${n.ten} dùng máy mới lúc đang thử, không hỏi mã: ${m.may}. Nếu không phải người của cửa hàng thì gỡ máy này`, {
      nguoi: m.nguoi,
      ip: m.ip,
      nang: true,
    });
    return { duoc: true };
  }
  if (n.vai_tro === 'chu') {
    // Chưa chủ cửa hàng nào có máy thì chưa ai đọc được mã: máy đầu tiên của chủ được vào thẳng, đúng một lần.
    await t.q(`select pg_advisory_xact_lock(hashtextextended('may_dau_cua_chu', 1))`);
    const [co] = await t.q(
      `select 1 from thiet_bi_nguoi k join nguoi_dung c on c.id = k.nguoi_dung_id where c.vai_tro = 'chu' and c.hoat_dong and k.o_may is not null limit 1`,
    );
    if (!co) {
      await capCho(t, m, toiDa);
      await suKien(t, 'may_la', `${n.ten} dùng máy đầu tiên: ${m.may}`, { nguoi: m.nguoi, ip: m.ip, nang: true });
      return { duoc: true };
    }
    // Mã duyệt máy là để chủ đồng ý. Chủ vừa gõ đúng mã hai bước của chính mình thì đã là đồng ý, không hỏi thêm mã nữa.
    if (m.ma2) {
      await capCho(
        t,
        m,
        toiDa,
        `Tài khoản này đã dùng đủ ${toiDa} máy. Mở Sổ Quầy ở máy vẫn dùng, vào Thiết lập, An ninh, gỡ một máy cũ, rồi quay lại đây gõ mã mới trong ứng dụng xác thực`,
      );
      await suKien(t, 'may_la', `${n.ten} dùng máy mới bằng mã hai bước: ${m.may}. Nếu không phải bạn thì gỡ máy này và đổi mật khẩu`, {
        nguoi: m.nguoi,
        ip: m.ip,
        nang: true,
      });
      if (!(await conTinZalo(t, m.nguoi))) return { duoc: true };
      return {
        duoc: true,
        tin: `Sổ Quầy: ${n.ten} (${n.ten_dang_nhap}) vừa vào máy mới bằng mã hai bước.\nMáy: ${m.may}\nLúc: ${luc()}\nKhông phải bạn thì vào Thiết lập, An ninh gỡ máy này và đổi mật khẩu ngay.`,
      };
    }
  }
  await canConLuot(t, m.nguoi);
  const ma = d.con_han && d.ma_xin ? giaiMa(d.ma_xin, khoa) : String(randomInt(1_000_000)).padStart(6, '0');
  const gui = !d.con_han || d.gui_duoc;
  await t.q(
    `update thiet_bi_nguoi set xin_luc = now(), ip = $3, ma_xin = $4,
            ma_xin_het = case when $5 then ma_xin_het else now() + make_interval(mins => $6) end, ma_xin_sai = case when $5 then ma_xin_sai else 0 end,
            ma_xin_gui = case when $7 then now() else ma_xin_gui end
      where thiet_bi_id = $1 and nguoi_dung_id = $2`,
    [m.thietBi, m.nguoi, m.ip, d.con_han ? d.ma_xin : maHoa(ma, khoa), d.con_han, MA_PHUT, gui],
  );
  await t.q(
    `delete from thiet_bi_nguoi where nguoi_dung_id = $1 and o_may is null and xin_luc is not null
        and thiet_bi_id not in (select thiet_bi_id from thiet_bi_nguoi where nguoi_dung_id = $1 and o_may is null and xin_luc is not null order by xin_luc desc limit $2)`,
    [m.nguoi, CHO_TOI_DA],
  );
  if (!d.xin_luc) await baoXin(t, m, n.ten, `${n.ten} xin vào trên máy mới: ${m.may}`);
  if (!gui || !(await conTinZalo(t, m.nguoi))) return { duoc: false };
  const [{ dang }] = (await t.q<{ dang: number }>('select count(*)::int as dang from thiet_bi_nguoi where nguoi_dung_id = $1 and o_may is not null', [
    m.nguoi,
  ])) as [{ dang: number }];
  return {
    duoc: false,
    tin: [
      `Sổ Quầy: ${n.ten} (${n.ten_dang_nhap}) xin đăng nhập máy mới.`,
      `Máy: ${m.may}`,
      `Lúc: ${luc()}`,
      `Mã: ${ma}, dùng trong ${MA_PHUT} phút.`,
      ...(dang >= toiDa ? [`Tài khoản này đã đủ ${toiDa} máy. Hãy gỡ một máy cũ ở Thiết lập, An ninh trước khi đọc mã.`] : []),
      'Đúng người của cửa hàng thì đọc mã cho họ. Không phải thì đừng đọc mã, và hãy đổi mật khẩu của tài khoản đó.',
    ].join('\n'),
  };
}

/** Ghi báo động có máy xin vào. Quá hạn mỗi giờ thì gộp thành một dòng cuối. */
async function baoXin(t: Tx, m: { nguoi: string; ip: string }, ten: string, cau: string) {
  const lan = await demGio(t, `bao_ma_may|${m.nguoi}`);
  const bao =
    lan <= TIN_GIO
      ? cau
      : `Tài khoản của ${ten} bị xin vào từ hơn ${TIN_GIO} máy trong một giờ. Nếu không phải ${ten}, hãy đổi mật khẩu của tài khoản này`;
  if (lan <= TIN_GIO + 1) await suKien(t, 'may_la', bao, { nguoi: m.nguoi, ip: m.ip, nang: true });
}

/**
 * Chủ gõ đúng mật khẩu và mã hai bước ở máy thứ tám nên bị chặn. Gọi sau khi giao dịch đăng nhập đã hủy, nếu không báo động mất theo.
 * Trả về tin cần gửi về Zalo.
 */
export async function baoDuMay(t: Tx, m: { nguoi: string; ten: string; may: string; ip: string }): Promise<KetQuaMay> {
  const cau = `${m.ten} gõ đúng mật khẩu và mã hai bước trên máy lạ ${m.may}, bị chặn vì đã đủ ${SO_MAY_CHU} máy`;
  await baoXin(t, m, m.ten, `${cau}. Nếu không phải bạn thì đổi mật khẩu và bật lại mã hai bước`);
  if (!(await conTinZalo(t, m.nguoi))) return { duoc: false };
  return { duoc: false, tin: `Sổ Quầy: ${cau}.\nLúc: ${luc()}\nKhông phải bạn thì đổi mật khẩu và bật lại mã hai bước ngay.` };
}

const conTinZalo = async (t: Tx, nguoi: string) => (await daNoiZalo(t)) && (await demGio(t, `tin_ma_may|${nguoi}`)) <= TIN_GIO;

/** Cộng một lần vào bộ đếm một giờ, trả về số lần tính cả lần này. */
async function demGio(t: Tx, khoa: string) {
  const [s] = await t.q<{ so: number }>(
    `insert into chan_thu (khoa, so, den) values ($1, 1, now() + interval '1 hour')
     on conflict (khoa) do update set so = case when chan_thu.den < now() then 1 else chan_thu.so + 1 end, den = case when chan_thu.den < now() then excluded.den else chan_thu.den end returning so`,
    [khoa],
  );
  return s?.so ?? 0;
}

/** Dấu kế tiếp tính từ dấu đang có và khóa của máy chủ: hai lần vào liền nhau từ cùng một dấu nhận cùng một dấu mới, trả lời tới trước hay sau đều dùng được. */
const dauSau = (khoa: Buffer, dau: string) => createHmac('sha256', khoa).update(`dau_may|${dau}`).digest('base64url');

/**
 * Mỗi lần vào, máy nhận dấu mới và các phiên cũ của người đó trên máy này hết hiệu lực. Chép dấu sang máy khác thì chỉ một bên còn vào được,
 * bên kia đưa dấu cũ ra là chủ cửa hàng được báo. Trả về dấu mới.
 */
export async function doiDau(t: Tx, m: MayNguoi & { ip: string; may: string }, khoa: Buffer, dau: string) {
  const bamDangCo = bamMa(dau);
  let moi = dauSau(khoa, dau);
  const [d] = await t.q<{ bam: string; may: string; ten: string; vua_vao: boolean }>(
    `select b.bam, b.ten as may, n.ten, b.dung_luc > now() - interval '1 minute' as vua_vao from thiet_bi b, nguoi_dung n where b.id = $1 and n.id = $2 for update of b`,
    [m.thietBi, m.nguoi],
  );
  if (d) {
    const dauCu = d.bam !== bamDangCo;
    const khacLoai = d.may !== m.may;
    const loaiDau = dauCu ? 'dấu nhận máy cũ' : 'dấu nhận máy';
    const cau = `${d.ten} vào bằng ${loaiDau} của ${d.may}${khacLoai ? ` nhưng từ ${m.may}` : ''}`;
    // Rớt mạng đúng lúc vào thì trình duyệt chưa kịp nhận dấu mới, đăng nhập lại ngay sẽ đưa dấu cũ ra: ghi lại, không báo động. Lặp lại nhiều lần thì vẫn báo.
    const vaoLai = !khacLoai && dauCu && d.vua_vao;
    if (vaoLai && (await demGio(t, `vao_lai|${m.thietBi}`)) < VAO_LAI_GIO)
      await suKien(t, 'may_la', `${cau}, ngay sau lần vào trước`, { nguoi: m.nguoi, ip: m.ip });
    else if (khacLoai || dauCu) {
      if (!vaoLai) moi = maMoi(); // Hai bên không được cùng giữ một dấu.
      await suKien(t, 'may_la', `${cau}. Dấu này có thể đã bị chép sang máy khác. Hãy hỏi lại ${d.ten}, không đúng thì gỡ máy này`, {
        nguoi: m.nguoi,
        ip: m.ip,
        nang: true,
      });
    }
  }
  await t.q('update thiet_bi set bam = $2, bam_cu = $3, ten = $4, dung_luc = now() where id = $1', [m.thietBi, bamMa(moi), bamDangCo, m.may]);
  await t.q('delete from phien where thiet_bi_id = $1 and nguoi_dung_id = $2', [m.thietBi, m.nguoi]);
  return moi;
}

/**
 * Người này còn được dùng máy này không. Không thì trình duyệt phải xóa danh sách hàng, khách đã lưu để bán lúc mất mạng.
 * Chỉ hỏi được bằng dấu của chính máy đó.
 */
export async function conDuocDung(t: Tx, thietBi: string | undefined, nguoi: string, gioiHan: boolean) {
  if (!thietBi) return false;
  const [d] = await t.q(
    `select 1 from thiet_bi_nguoi k join nguoi_dung n on n.id = k.nguoi_dung_id
      where k.thiet_bi_id = $1 and k.nguoi_dung_id = $2 and n.hoat_dong and k.pin_sai <> $4 and (not $3 or k.o_may is not null)`,
    [thietBi, nguoi, gioiHan, DANG_XUAT_XA],
  );
  return !!d;
}

/** Xin mã mới khi mã cũ hết hạn. Chỉ máy vừa gõ đúng mật khẩu trong 30 phút qua mới xin được. */
export async function canVuaXin(t: Tx, m: MayNguoi) {
  const [d] = await t.q(
    `select 1 from thiet_bi_nguoi where thiet_bi_id = $1 and nguoi_dung_id = $2 and o_may is null and xin_luc > now() - interval '30 minutes'`,
    [m.thietBi, m.nguoi],
  );
  if (!d) throw new Loi(401, 'Đã quá lâu. Hãy đăng nhập lại từ đầu');
}

/** So mã. Đếm lần thử trước khi so, để gửi dồn dập cũng không thử được quá số lần cho phép. */
export async function khopMa(db: Db, khoa: Buffer, m: MayNguoi & { ip: string }, ma: string) {
  await canConLuot(db, m.nguoi);
  const [d] = await db.q<{ ma_xin: string; lan: number }>(
    `update thiet_bi_nguoi set ma_xin_sai = ma_xin_sai + 1 where thiet_bi_id = $1 and nguoi_dung_id = $2 and o_may is null
        and ma_xin is not null and ma_xin_het > now() and ma_xin_sai < $3 returning ma_xin, ma_xin_sai as lan`,
    [m.thietBi, m.nguoi, SAI_TOI_DA],
  );
  if (!d) throw new Loi(401, 'Mã đã hết hạn hoặc gõ sai quá nhiều lần. Hãy bấm Lấy mã mới');
  if (timingSafeEqual(Buffer.from(giaiMa(d.ma_xin, khoa)), Buffer.from(ma.padEnd(6).slice(0, 6)))) {
    await db.q('update thiet_bi_nguoi set ma_xin_sai = 0 where thiet_bi_id = $1 and nguoi_dung_id = $2', [m.thietBi, m.nguoi]);
    return d.ma_xin;
  }
  const [s] = await db.q<{ so: number }>(
    `insert into chan_thu (khoa, so, den) values ($1, 1, now() + interval '1 hour')
     on conflict (khoa) do update set so = case when chan_thu.den < now() then 1 else chan_thu.so + 1 end, den = case when chan_thu.den < now() then excluded.den else chan_thu.den end returning so`,
    [khoaDem(m.nguoi)],
  );
  if (s?.so === MA_SAI_GIO)
    await suKien(db, 'khoa_tam', `Mã máy mới bị gõ sai ${MA_SAI_GIO} lần trong một giờ, tạm dừng nhận mã`, { nguoi: m.nguoi, ip: m.ip, nang: true });
  throw new Loi(401, d.lan < SAI_TOI_DA ? `Mã chưa đúng, còn ${SAI_TOI_DA - d.lan} lần thử` : 'Mã chưa đúng. Hãy bấm Lấy mã mới');
}

/** Mã đã khớp: xếp chỗ cho máy. `maXin` là mã đã khớp ở bước trước; mã vừa bị thay hay máy vừa bị từ chối thì dừng. */
export async function duyetMay(t: Tx, m: MayNguoi & { maXin: string; ip: string; may: string }) {
  const [n] = await t.q<{ ten: string; vai_tro: string }>('select ten, vai_tro from nguoi_dung where id = $1 and hoat_dong for update', [m.nguoi]);
  const d = await docDong(t, m);
  if (!n || d?.ma_xin !== m.maXin) throw new Loi(401, 'Mã không còn dùng được. Hãy đăng nhập lại');
  await capCho(t, m, soMay(n.vai_tro));
  await suKien(t, 'may_la', `${n.ten} đã gõ đúng mã và được dùng máy ${m.may}`, { nguoi: m.nguoi, ip: m.ip });
}

/** Gỡ máy đã duyệt hoặc từ chối máy đang xin: mọi phiên trên máy đó rơi ngay, muốn vào lại phải xin mã. */
export async function goMay(t: Tx, m: MayNguoi) {
  await t.q('select 1 from nguoi_dung where id = $1 for update', [m.nguoi]);
  const [d] = await t.q<{ o_may: number | null; may: string; ten: string }>(
    `delete from thiet_bi_nguoi k using thiet_bi b, nguoi_dung n where k.thiet_bi_id = $1 and k.nguoi_dung_id = $2 and b.id = k.thiet_bi_id and n.id = k.nguoi_dung_id
      returning k.o_may, b.ten as may, n.ten`,
    [m.thietBi, m.nguoi],
  );
  if (!d) throw new Loi(404, 'Không thấy máy này. Có thể máy đã được gỡ rồi');
  await t.q('delete from phien where thiet_bi_id = $1 and nguoi_dung_id = $2', [m.thietBi, m.nguoi]);
  return d;
}

/** Lần dùng gần nhất. Máy giữ đăng nhập thì cả tháng không gõ mật khẩu, nên phải xét cả lần giữ phiên. */
const DUNG_GAN_NHAT =
  '(select greatest(b.dung_luc, max(p.dung_luc)) from phien p where p.thiet_bi_id = k.thiet_bi_id and p.nguoi_dung_id = k.nguoi_dung_id)';

/** Chủ cửa hàng đổi sang vai trò khác: chỉ giữ các máy dùng gần nhất trong hạn của vai trò mới. Gọi sau khi đã khóa dòng người dùng. */
export async function boMayThua(t: Tx, nguoi: string, vaiTro: string) {
  const bo = await t.q<{ thiet_bi_id: string }>(
    `delete from thiet_bi_nguoi where nguoi_dung_id = $1 and o_may is not null and thiet_bi_id not in (
       select k.thiet_bi_id from thiet_bi_nguoi k join thiet_bi b on b.id = k.thiet_bi_id where k.nguoi_dung_id = $1 and k.o_may is not null order by ${DUNG_GAN_NHAT} desc, k.thiet_bi_id limit $2)
     returning thiet_bi_id`,
    [nguoi, soMay(vaiTro)],
  );
  await t.q('delete from phien where nguoi_dung_id = $1 and thiet_bi_id = any($2::uuid[])', [nguoi, bo.map((d) => d.thiet_bi_id)]);
}

export interface MayDung extends MayNguoi {
  ten: string;
  ten_dang_nhap: string;
  may: string;
  dung_luc: string;
  duyet_luc: string;
}
export interface MayXin extends MayNguoi {
  ten: string;
  ten_dang_nhap: string;
  may: string;
  ip: string;
  xin_luc: string;
  ma: string;
  /** Số máy nhiều nhất của tài khoản này. */
  toi_da: number;
  du_may: boolean;
}
export const dsMayDung = (t: Tx) =>
  t.q<MayDung & Record<string, unknown>>(
    `select k.thiet_bi_id as "thietBi", k.nguoi_dung_id as nguoi, n.ten, n.ten_dang_nhap, b.ten as may, ${DUNG_GAN_NHAT} as dung_luc, k.duyet_luc
       from thiet_bi_nguoi k join thiet_bi b on b.id = k.thiet_bi_id join nguoi_dung n on n.id = k.nguoi_dung_id where k.o_may is not null order by n.ten, k.o_may`,
  );
/** Máy đang chờ, kèm mã đã giải. Chỉ đưa cho chủ cửa hàng hoặc người ngồi tại máy chủ. */
export async function dsMayXin(t: Tx, khoa: Buffer): Promise<MayXin[]> {
  const ds = await t.q<MayXin & { ma_xin: string } & Record<string, unknown>>(
    `select k.thiet_bi_id as "thietBi", k.nguoi_dung_id as nguoi, n.ten, n.ten_dang_nhap, b.ten as may, k.ip, k.xin_luc, k.ma_xin, h.toi_da,
            (select count(*) from thiet_bi_nguoi d where d.nguoi_dung_id = n.id and d.o_may is not null) >= h.toi_da as du_may
       from thiet_bi_nguoi k join thiet_bi b on b.id = k.thiet_bi_id join nguoi_dung n on n.id = k.nguoi_dung_id and n.hoat_dong
            cross join lateral (select case when n.vai_tro = 'chu' then $3::int else $2::int end as toi_da) h
      where k.o_may is null and k.ma_xin is not null and k.ma_xin_het > now() and k.ma_xin_sai < $1 order by k.xin_luc desc`,
    [SAI_TOI_DA, SO_MAY, SO_MAY_CHU],
  );
  return ds.map(({ ma_xin, ...d }) => ({ ...d, ma: giaiMa(ma_xin, khoa) }));
}

export const guiMaChoChu = (db: Db, khoa: Buffer, kq: KetQuaMay) => (kq.tin ? nhanChu(db, khoa, kq.tin) : Promise.resolve(false));
