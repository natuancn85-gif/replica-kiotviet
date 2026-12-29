// Nhắn Zalo cảm ơn khách: màn thiết lập của chủ cửa hàng, ô khách đồng ý nhận tin, mã QR để khách tự xem điểm.
import { type ReactNode, useState } from 'react';
import { AnhSvg } from '../anh-svg.tsx';
import { bo, gio, gui, sua, TT_TIN, useTai, vnd } from '../api.ts';
import { svgQr } from '../qr.ts';
import { Bang, bao, Cuon, Hop, O, OSo, Tich, the, useCo, useLenh, useToi, viSaoMo, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { LinkNoi, NoiDoiTac, NutHop } from './Noi.tsx';

interface TrangThaiZalo {
  bat: boolean;
  da_noi: boolean;
  ma_ung_dung: string;
  mau_tin: string;
  mau_ten: string;
  gia_tin: number;
  moi_ngay: number;
  loi: string;
  hom_nay: number;
  thang_nay: number;
  khach_dong_y: number;
  /** Trong số đó, khách đang dùng ở chi nhánh đang chọn. */
  khach_o_day: number;
  tham_so: { ten: string; nghia: string; co: boolean }[];
  chay_thu: boolean;
}
interface DongTin {
  id: string;
  trang_thai: string;
  luc: string;
  gui_luc: string | null;
  ghi_chu: string;
  chung_tu_id: string;
  ma: string;
  khach: string;
  khach_ma: string;
}
interface Phan {
  z: TrangThaiZalo;
  lai: () => void;
}
const Khoi = ({ ten, mo, children }: { ten: string; mo?: ReactNode; children: ReactNode }) => (
  <section className="khoi cot" style={{ maxWidth: 860 }}>
    <div>
      <h2 style={{ margin: 0 }}>{ten}</h2>
      {mo && (
        <p className="mo" style={{ margin: '4px 0 0' }}>
          {mo}
        </p>
      )}
    </div>
    {children}
  </section>
);

/** Các tin đã nhắn. `khach`: chỉ tin của một khách. */
const BangTin = ({ khach }: { khach?: string }) => (
  <Bang<DongTin>
    url="/api/zalo/tin"
    loc={{ khach }}
    tenCot={khach ? 'tin-cua-khach' : undefined}
    rong="Chưa có tin nào"
    cot={[
      { ten: 'Hóa đơn', ve: (r) => <NoiPhieu id={r.chung_tu_id} ma={r.ma} />, csv: (r) => r.ma },
      ...(khach
        ? []
        : [{ ten: 'Khách', ve: (r: DongTin) => <NoiDoiTac loai="khach" ma={r.khach_ma} ten={r.khach} />, csv: (r: DongTin) => r.khach }]),
      { ten: 'Thời gian', ve: (r) => gio(r.gui_luc ?? r.luc) },
      { ten: 'Kết quả', ve: (r) => the(TT_TIN[r.trang_thai] ?? [r.trang_thai, '']) },
      { ten: 'Lý do', ve: (r) => <CauCoMa cau={r.ghi_chu} />, csv: (r) => r.ghi_chu },
    ]}
  />
);

export function Zalo() {
  const chu = useToi().vai_tro === 'chu';
  const { data: z, loi, lai } = useTai<TrangThaiZalo>(chu ? '/api/zalo' : null);
  if (!chu) return <p className="loi">Chỉ chủ cửa hàng xem được mục này.</p>;
  if (loi) return <p className="loi">{loi}</p>;
  if (!z) return null;
  // Đã nối xong thì việc hằng ngày là xem tin nào không gửi được: đưa danh sách lên đầu, các bước cài gập lại.
  const xong = z.da_noi && !!z.mau_tin;
  const gap = xong && z.bat && !z.loi;
  return (
    <>
      <Khoi
        ten="Nhắn Zalo cảm ơn khách"
        mo="Bán xong 2 phút, app nhắn một tin Zalo cảm ơn kèm điểm tích lũy. Chỉ nhắn cho khách đã đồng ý, từ 7 giờ đến 21 giờ 30. Zalo có hỏng thì việc bán hàng vẫn chạy bình thường. Phần này khác với Zalo ở mục An ninh, nơi chỉ gửi mã duyệt máy cho chủ."
      >
        <p style={{ margin: 0 }}>
          {the(z.bat ? ['Đang bật', 'xanh'] : ['Đang tắt', 'vang'])} Hôm nay {vnd(z.hom_nay)} tin, tháng này {vnd(z.thang_nay)} tin, khoảng{' '}
          {vnd(z.thang_nay * z.gia_tin)} đ chưa thuế.{' '}
          {z.khach_o_day ? <LinkNoi toi="/doi-tac/khach?zalo=co">{vnd(z.khach_o_day)} khách</LinkNoi> : '0 khách'} ở chi nhánh này đã đồng ý nhận tin
          {z.khach_dong_y > z.khach_o_day && `, cả cửa hàng ${vnd(z.khach_dong_y)}`}.
        </p>
        {z.chay_thu && <p style={{ margin: 0 }}>Đây là bản chạy thử: mọi bước đều làm được nhưng không có tin nào đi ra ngoài.</p>}
        {z.loi && <p className="loi">Tin đang dừng: {z.loi}. App tự thử lại sau mỗi giờ.</p>}
      </Khoi>
      {xong && <BangTin />}
      <details key={String(gap)} className="cai-zalo" open={!gap}>
        <summary className={xong ? 'khoi' : 'an'}>Cách nối, mẫu tin, mức mỗi ngày, tắt nhắn tin</summary>
        <Noi z={z} lai={lai} />
        {z.da_noi && <MauTin z={z} lai={lai} />}
        {xong && <GuiThu />}
        {xong && <BatGui key={`${z.bat}${z.moi_ngay}`} z={z} lai={lai} />}
      </details>
      {!xong && <BangTin />}
    </>
  );
}

function Noi({ z, lai }: Phan) {
  const [b, dat] = useState({ ma_ung_dung: z.ma_ung_dung, khoa_ung_dung: '', ma_lam_moi: '' });
  const [mo, datMo] = useState(false);
  const [ngat, datNgat] = useState(false);
  const l = useLenh();
  const o = (k: keyof typeof b, ten: string, kin = true) => (
    <O ten={ten} bat>
      <input type={kin ? 'password' : 'text'} autoComplete="off" value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value.trim() })} />
    </O>
  );
  return (
    <Khoi
      ten="Bước 1. Nối với Zalo"
      mo="Dán ba dòng lấy từ trang quản lý ứng dụng của Zalo. App cất dạng mã hóa, không màn nào hiện lại được. Đừng gửi ba dòng này cho ai."
    >
      {z.da_noi && !mo ? (
        <div className="hang-nut">
          <span className="duong">Đã nối, ứng dụng số {z.ma_ung_dung}</span>
          <button type="button" className="nut" onClick={() => datMo(true)}>
            Nối lại
          </button>
          <button type="button" className="nut nguy" onClick={() => datNgat(true)}>
            Ngắt Zalo
          </button>
        </div>
      ) : (
        <>
          <div className="luoi2">
            {o('ma_ung_dung', 'ID ứng dụng (App ID)', false)}
            {o('khoa_ung_dung', 'Khóa bí mật (Secret Key)')}
            {o('ma_lam_moi', 'Mã làm mới (Refresh Token)')}
          </div>
          <div>
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !b.ma_ung_dung || !b.khoa_ung_dung || !b.ma_lam_moi}
              onClick={() =>
                l.chay(async () => {
                  await sua('/api/zalo/ket-noi', b);
                  dat({ ...b, khoa_ung_dung: '', ma_lam_moi: '' });
                  datMo(false);
                  bao('Đã nối với Zalo');
                  lai();
                })
              }
            >
              Nối với Zalo
            </button>
          </div>
        </>
      )}
      {ngat && (
        <XacNhan
          cau="Ngắt Zalo thì app thôi nhắn tin và xóa khóa đã lưu. Muốn dùng lại phải lấy mã mới từ Zalo."
          nut="Ngắt Zalo"
          dong={() => datNgat(false)}
          lam={async () => (await bo('/api/zalo/ket-noi'), bao('Đã ngắt Zalo'), lai())}
        />
      )}
    </Khoi>
  );
}

function MauTin({ z, lai }: Phan) {
  const [ma, dat] = useState(z.mau_tin);
  const l = useLenh();
  return (
    <Khoi
      ten="Bước 2. Chọn mẫu tin"
      mo="Tạo mẫu tin trên trang Zalo trước, chờ Zalo duyệt, rồi nhập mã mẫu vào đây. Tên trong mẫu phải viết đúng như bảng này."
    >
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Tên trong mẫu</th>
              <th>App điền gì vào</th>
              <th>Mẫu đang dùng</th>
            </tr>
          </thead>
          <tbody>
            {z.tham_so.map((t) => (
              <tr key={t.ten}>
                <td>
                  <b>{t.ten}</b>
                </td>
                <td>{t.nghia}</td>
                <td>{t.co ? 'Có' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      <p style={{ margin: 0 }}>
        Muốn có nút cho khách xem điểm thì đặt đường dẫn của nút là{' '}
        <b style={{ overflowWrap: 'anywhere' }}>{`${location.origin}/diem/<ma_xem_diem>`}</b>
      </p>
      <div className="hang-nut" style={{ alignItems: 'end' }}>
        <O ten="Mã mẫu tin" bat>
          <input inputMode="numeric" value={ma} onChange={(e) => dat(e.target.value.trim())} />
        </O>
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ma}
          onClick={() => l.chay(async () => (await sua('/api/zalo/mau-tin', { mau_tin: ma }), bao('Đã nhận mẫu tin'), lai()))}
        >
          Kiểm tra và dùng mẫu này
        </button>
      </div>
      {z.mau_tin && (
        <p className="duong" style={{ margin: 0 }}>
          Đang dùng mẫu {z.mau_ten || z.mau_tin}, {vnd(z.gia_tin)} đ một tin, chưa thuế.
        </p>
      )}
    </Khoi>
  );
}

function GuiThu() {
  const [sdt, dat] = useState('');
  const l = useLenh();
  return (
    <Khoi ten="Bước 3. Gửi thử cho mình" mo="Nhập số Zalo của người quản trị OA. Tin thử dùng tên và số tiền ví dụ, khách không nhận được.">
      <div className="hang-nut" style={{ alignItems: 'end' }}>
        <O ten="Số điện thoại nhận tin thử" bat>
          <input inputMode="tel" autoComplete="off" value={sdt} onChange={(e) => dat(e.target.value)} />
        </O>
        <button
          type="button"
          className="nut"
          disabled={l.dang || !sdt.trim()}
          onClick={() => l.chay(async () => (await gui('/api/zalo/gui-thu', { sdt }), bao('Zalo đã nhận tin thử, hãy xem điện thoại')))}
        >
          Gửi thử
        </button>
      </div>
    </Khoi>
  );
}

function BatGui({ z, lai }: Phan) {
  const [moiNgay, dat] = useState(z.moi_ngay);
  const [hoi, datHoi] = useState(false);
  const l = useLenh();
  const luu = async (bat: boolean) => {
    await sua('/api/zalo/bat', { bat, moi_ngay: moiNgay });
    bao(bat ? 'Đã bật nhắn Zalo cho khách' : 'Đã tắt nhắn Zalo');
    lai();
  };
  return (
    <Khoi ten="Bước 4. Bật nhắn cho khách" mo="Mức mỗi ngày giữ cho tiền tin không vượt ý anh chị. Đủ mức thì các hóa đơn sau trong ngày không nhắn.">
      <div className="hang-nut" style={{ alignItems: 'end' }}>
        <O ten="Mỗi ngày nhắn nhiều nhất bao nhiêu tin">
          <OSo gt={moiNgay} toiDa={5000} doi={dat} />
        </O>
        {z.bat ? (
          <>
            <button type="button" className="nut" disabled={l.dang || moiNgay < 1 || moiNgay === z.moi_ngay} onClick={() => l.chay(() => luu(true))}>
              Lưu mức mỗi ngày
            </button>
            <button type="button" className="nut nguy" disabled={l.dang} onClick={() => l.chay(() => luu(false))}>
              Tắt nhắn tin
            </button>
          </>
        ) : (
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang || moiNgay < 1}
            data-thieu={viSaoMo(moiNgay < 1 && 'Mỗi ngày phải nhắn được ít nhất 1 tin')}
            onClick={() => datHoi(true)}
          >
            Bật nhắn tin
          </button>
        )}
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Nhiều nhất {vnd(moiNgay * z.gia_tin)} đ một ngày, chưa thuế.
      </p>
      {hoi && (
        <XacNhan
          cau={`Bật thì khách đã đồng ý sẽ nhận tin thật, mỗi tin ${vnd(z.gia_tin)} đ chưa thuế, trừ vào tài khoản Zalo. Hóa đơn cũ không nhắn lại. Bật chứ?`}
          nut="Bật nhắn tin"
          thuong
          dong={() => datHoi(false)}
          lam={() => luu(true)}
        />
      )}
    </Khoi>
  );
}

// ---------------------------------------------------------------- từng khách
interface KhachZalo {
  bat: boolean;
  dong_y: boolean | null;
  so_tin: number;
}
/** Ô khách đồng ý nhận tin. Ở quầy (`gon`) chỉ hiện khi đang bật nhắn tin. Không đọc được thì ẩn đi, không cản việc bán. */
export function DongYZalo({ id, gon }: { id: string; gon?: boolean }) {
  const duoc = useCo()('khach.sua');
  const { data, lai } = useTai<KhachZalo>(duoc ? `/api/zalo/khach/${id}` : null);
  const l = useLenh();
  if (!data || (gon && !data.bat)) return null;
  const tich = (
    <Tich
      ten="Khách đồng ý nhận tin Zalo"
      co={!!data.dong_y}
      khoa={l.dang}
      doi={(v) =>
        void l.chay(
          async () => (
            await sua(`/api/zalo/khach/${id}/dong-y`, { dong_y: v }), bao(v ? 'Đã ghi khách đồng ý' : 'Đã ghi khách không nhận tin'), lai()
          ),
        )
      }
    />
  );
  if (gon || !data.so_tin) return tich;
  return (
    <>
      {tich}
      <NutHop chu={`Xem ${vnd(data.so_tin)} tin Zalo của khách này`} ten="Tin Zalo của khách này">
        {() => <BangTin khach={id} />}
      </NutHop>
    </>
  );
}

/** Mã QR để khách quét bằng điện thoại của họ, mở trang tự xem điểm. */
export function HopXemDiem({ id, ten, dong }: { id: string; ten: string; dong: () => void }) {
  const [duong, dat] = useState('');
  const l = useLenh();
  const lay = (doi: boolean) =>
    l.chay(async () => {
      const r = await gui<{ duong_dan: string }>(`/api/zalo/khach/${id}/duong-dan`, { doi });
      dat(location.origin + r.duong_dan);
      if (doi) bao('Đã đổi, mã cũ hết dùng được');
    });
  return (
    <Hop
      ten={`Trang xem điểm của ${ten}`}
      dong={dong}
      duoi={
        <>
          {duong && (
            <button type="button" className="nut" disabled={l.dang} onClick={() => lay(true)}>
              Đổi mã khác
            </button>
          )}
          {!duong && (
            <button type="button" className="nut chinh" disabled={l.dang} onClick={() => lay(false)}>
              Hiện mã QR
            </button>
          )}
        </>
      }
    >
      <p>Khách quét mã này bằng điện thoại để tự xem điểm. Trang chỉ hiện tên viết tắt và điểm, không có số điện thoại hay công nợ.</p>
      {duong && (
        <div className="cot">
          <AnhSvg svg={svgQr(duong)} ten="Mã QR mở trang xem điểm" lop="qr-to" />
          <p className="nho" style={{ overflowWrap: 'anywhere' }}>
            {duong}
          </p>
          <p className="mo">Ai có mã này đều xem được điểm của khách. Lỡ đưa nhầm người thì bấm Đổi mã khác.</p>
        </div>
      )}
    </Hop>
  );
}
