// Ca bán hàng: tiền mặt phải có trong két, và ghi tiền thừa, thiếu lúc kết ca vào sổ quỹ.
import type { CaCuaPhieu } from '../shared/kieu-noi.ts';
import type { Tx } from './db.ts';
import { Loi, vuong } from './loi.ts';
import { co, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import { ghiQuy } from './so-cai.ts';

/**
 * Phiếu tiền mặt `p` tính vào ca `a`. Phiếu hủy, sửa do người khác lập vẫn tính vào ca đang giữ tiền (ca_cua_id).
 * Phiếu ghi tiền thừa, thiếu của một ca đã kết thì không tính: lúc bấm ghi không có đồng nào ra vào két của người bấm.
 */
const CUA_CA = `p.chi_nhanh_id = a.chi_nhanh_id and coalesce(p.ca_cua_id, p.nguoi_tao_id) = a.nguoi_dung_id and p.phuong_thuc = 'tien_mat' and p.loai <> 'lech_ca' and p.thoi_gian >= a.mo_luc`;
/** Tiền mặt phải có của ca `a` đang mở. */
export const PHAI_CO = `(select a.tien_dau_ca + coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0) from phieu_quy p where ${CUA_CA})::bigint`;
/** Phiếu `p` là một trong các phiếu làm nên Tiền mặt phải có của ca mang mã `?`, đang mở hay đã kết. */
export const PHIEU_CUA_CA = `exists (select 1 from ca_lam a where a.id = ? and ${CUA_CA} and p.thoi_gian <= coalesce(a.ket_luc, now()))`;

/** Người xem được báo cáo thì xem ca của mọi người ở chi nhánh, còn lại chỉ xem ca của mình. */
export const xemMoiCa = (x: NguCanh) => co(x, 'bao_cao.xem');

/** Phiếu tiền mặt này nằm trong ca nào, theo đúng luật cộng Tiền mặt phải có. Không có: phiếu không phải tiền mặt, lập ngoài ca, hoặc ca của người khác mà người hỏi không được xem. */
export async function caCuaPhieu(x: NguCanh, phieu: string): Promise<CaCuaPhieu | null> {
  const [a] = await x.db.q<CaCuaPhieu>(
    `select a.nguoi_dung_id, u.ten as nguoi, a.mo_luc, a.ket_luc from phieu_quy p join ca_lam a on ${CUA_CA} and p.thoi_gian <= coalesce(a.ket_luc, now())
       join nguoi_dung u on u.id = a.nguoi_dung_id where p.id = $1 and ($2 or a.nguoi_dung_id = $3) order by a.mo_luc desc limit 1`,
    [phieu, xemMoiCa(x), x.nd.id],
  );
  return a ?? null;
}

/** Phiếu đang ghi tiền thừa, thiếu của ca `a`. Phiếu đã hủy thì ca coi như chưa ghi. */
const PHIEU_LECH = `select p.id, p.ma from phieu_quy p where p.ca_lech_id = a.id and not p.da_huy`;
/** Ca mở quá một ngày: thường là quên kết ca. */
const QUA_NGAY = `a.ket_luc is null and a.mo_luc < now() - interval '24 hours'`;
/** Một dòng ca, cho màn Kết ca, báo cáo cuối ngày và đối soát. Ca đang mở thì tính tiền phải có ở thời điểm xem. */
export const COT_CA = `a.id, a.nguoi_dung_id, (select u.ten from nguoi_dung u where u.id = a.nguoi_dung_id) as nguoi, a.mo_luc, a.ket_luc, ${QUA_NGAY} as qua_ngay, a.tien_dau_ca,
  case when a.ket_luc is null then ${PHAI_CO} else a.tien_phai_co end as tien_phai_co, a.tien_dem, a.tien_dem - a.tien_phai_co as lech, a.ly_do,
  (select row_to_json(e) from (${PHIEU_LECH}) e) as phieu_lech`;
/** Ca `a` đã kết mà đếm lệch. */
export const CA_LECH = 'a.ket_luc is not null and a.tien_dem <> a.tien_phai_co';
/** Ca lệch chưa ghi vào sổ quỹ: tiền mặt trên sổ đang khác tiền trong két. */
export const CA_CHUA_GHI = `${CA_LECH} and not exists (${PHIEU_LECH})`;
/** Ca quên kết đáng nhắc. Ca bỏ quên từ hơn một tháng trước, như của người đã nghỉ, thì không nhắc mãi. */
export const CA_MO_LAU = `${QUA_NGAY} and a.mo_luc >= now() - interval '30 days'`;

/**
 * Ghi tiền thừa, thiếu của một ca đã kết vào sổ quỹ, để tiền mặt trên sổ bằng tiền đếm được. App không tự ghi lúc kết ca:
 * tiền đếm nhầm thì đếm lại là hết lệch, nên phải có người được lập phiếu thu chi xem rồi bấm. Hủy phiếu thì ca trở lại chưa ghi.
 */
export async function ghiLechCa(t: Tx, x: NguCanh, id: string): Promise<{ id: string; ma: string }> {
  const [a] = await t.q<{
    nguoi_dung_id: string;
    da_ket: boolean;
    lech: number;
    ly_do: string;
    luc: string;
    ten: string;
    nhan_vien_id: string | null;
  }>(
    `select a.nguoi_dung_id, a.ket_luc is not null as da_ket, a.tien_dem - a.tien_phai_co as lech, a.ly_do, to_char(a.ket_luc at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') as luc,
        n.ten, (select v.id from nhan_vien v where v.nguoi_dung_id = n.id) as nhan_vien_id
      from ca_lam a join nguoi_dung n on n.id = a.nguoi_dung_id where a.id = $1 and a.chi_nhanh_id = $2 for update of a`,
    [id, x.cn],
  );
  if (!a || (!xemMoiCa(x) && a.nguoi_dung_id !== x.nd.id)) throw new Loi(404, 'Không thấy ca này ở chi nhánh này');
  if (!a.da_ket) throw vuong('Ca này chưa kết. Hãy đếm tiền và kết ca trước');
  if (!a.lech) throw vuong('Ca này đếm đủ tiền, không có gì để ghi');
  const [cu] = await t.q<{ ma: string }>('select ma from phieu_quy where ca_lech_id = $1 and not da_huy', [id]);
  if (cu) throw vuong(`Tiền lệch của ca này đã ghi ở phiếu ${cu.ma}`);
  const thieu = a.lech < 0;
  const p = await ghiQuy(t, {
    chiNhanh: x.cn,
    chieu: thieu ? 'chi' : 'thu',
    soTien: Math.abs(a.lech),
    loai: 'lech_ca',
    dienGiai: `Tiền ${thieu ? 'thiếu' : 'thừa'} khi kết ca lúc ${a.luc} của ${a.ten}`,
    ghiChu: a.ly_do,
    nguoi: a.ten,
    nhanVien: a.nhan_vien_id,
    hachToan: true,
    caLech: id,
    nguoiTao: x.nd.id,
  });
  await nhatKy(t, x, 'so_quy', `Ghi tiền ${thieu ? 'thiếu' : 'thừa'} khi kết ca của ${a.ten} vào phiếu ${p.ma}, ${tien(Math.abs(a.lech))}`);
  return p;
}
