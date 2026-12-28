// Trang của chủ cửa hàng: báo động an ninh, máy đang đăng nhập, tình trạng máy chủ, phiên bản.
import { useContext, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { gio, gui, useTai, vnd } from '../api.ts';
import { Bang, bao, Cuon, ToiCtx, the, useLenh, useToi } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { MayDuocDung } from './May.tsx';
import { LinkNoi, NoiTaiKhoan } from './Noi.tsx';
import { MayDangNhap } from './TaiKhoan.tsx';

const LOAI: Record<string, string> = {
  may_la: 'Máy mới',
  sai_mat_khau: 'Sai mật khẩu nhiều lần',
  khoa_tam: 'Khóa tạm',
  ma_lam_moi_dung_lai: 'Mã phiên bị dùng lại',
  quen_mat_khau: 'Quên mật khẩu',
  dat_lai_mat_khau: 'Đặt lại mật khẩu',
  ma2: 'Xác thực hai bước',
  doi_quyen: 'Đổi quyền',
  doi_soat_lech: 'Sổ bị lệch',
  nhat_ky_sai: 'Nhật ký bị sửa',
  mat_mang: 'Bán lúc mất mạng',
  qua_han_muc: 'Nợ quá hạn mức',
  xem_nhieu_khach: 'Xem nhiều số khách',
  tien_ve_gia: 'Tin tiền về giả',
  tien_ve_khoa: 'Khóa đọc tin ngân hàng',
  he_thong: 'Máy chủ',
};

interface SuKien {
  stt: number;
  loai: string;
  nang: boolean;
  nguoi_dung_id: string | null;
  nguoi: string | null;
  mo_ta: string;
  ip: string;
  thoi_gian: string;
  da_xem: boolean;
}

export function AnNinh() {
  const toi = useToi();
  const { lai } = useContext(ToiCtx);
  const kiem = useTai<{ so_dong: number; sai: number | null }>(toi.vai_tro === 'chu' ? '/api/nhat-ky/kiem' : null);
  const l = useLenh();
  // Bấm Xem ngay ở dải báo thì phải thấy báo động ngay, không phải cuộn xuống tìm. Giữ nguyên chỗ sau khi đánh dấu đã xem.
  const [truoc] = useState(toi.bao_an_ninh > 0);
  // Mở từ danh sách người dùng thì chỉ hiện máy và báo động của người đó.
  const ten = useSearchParams()[0].get('q') ?? '';
  if (toi.vai_tro !== 'chu') return <p className="loi">Chỉ chủ cửa hàng xem được mục này.</p>;
  const baoDong = (
    <>
      <section className="khoi cot">
        <h2>Báo động an ninh</h2>
        <p className="mo">Việc cần chú ý hiện ở đây. Nếu có dòng bạn không nhận ra, hãy gỡ máy đó ở bảng Máy được dùng rồi đổi mật khẩu.</p>
        {kiem.data &&
          (kiem.data.sai ? (
            <p className="loi">Lịch sử thao tác bị sửa hoặc xóa từ dòng {kiem.data.sai}. Hãy giữ nguyên máy chủ và gọi người phụ trách kỹ thuật.</p>
          ) : (
            <p className="duong">
              <LinkNoi toi="/thiet-lap/nhat-ky">Lịch sử thao tác</LinkNoi> nguyên vẹn, {vnd(kiem.data.so_dong)} dòng.
            </p>
          ))}
        {toi.bao_an_ninh > 0 && (
          <div>
            <button
              type="button"
              className="nut"
              disabled={l.dang}
              onClick={() => l.chay(async () => (await gui('/api/an-ninh/da-xem'), await lai(), bao('Đã đánh dấu xem hết')))}
            >
              Đánh dấu đã xem {toi.bao_an_ninh} báo động
            </button>
          </div>
        )}
      </section>
      <Bang<SuKien>
        khoa="stt"
        url="/api/an-ninh"
        loc={{ nguoi: ten }}
        rong="Chưa có việc nào cần chú ý"
        cot={[
          { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
          { ten: 'Loại', ve: (r) => the([LOAI[r.loai] ?? r.loai, r.nang ? 'do' : 'xanh']) },
          { ten: 'Tài khoản', ve: (r) => r.nguoi && <NoiTaiKhoan ten={r.nguoi} /> },
          { ten: 'Nội dung', ve: (r) => (r.da_xem || !r.nang ? <CauCoMa cau={r.mo_ta} /> : <b><CauCoMa cau={r.mo_ta} /></b>) }, // biome-ignore format: gọn
          { ten: 'Địa chỉ mạng', ve: (r) => r.ip ?? '' },
        ]}
      />
    </>
  );
  return (
    <>
      {ten && (
        <p style={{ margin: 0 }}>
          Đang xem riêng máy và báo động của <b>{ten}</b>. <LinkNoi toi="/thiet-lap/an-ninh">Xem của mọi người</LinkNoi>
        </p>
      )}
      {truoc && baoDong}
      <MayDuocDung cua={ten} />
      {!truoc && baoDong}
      <section className="khoi cot">
        <h2>Máy đang đăng nhập</h2>
        <MayDangNhap tatCa cua={ten} />
      </section>
    </>
  );
}

interface DoLuongTraVe {
  tu: string;
  canh_bao: string[];
  duong: { duong: string; lan: number; loi: number; ti_le_loi: number; trung_binh_ms: number; p95_ms: number; lau_nhat_ms: number }[];
}
export function MayChu() {
  const toi = useToi();
  const ban = useTai<{ ban: string; thay_doi: { ban: string; dong: string[] }[] }>('/api/phien-ban').data;
  const { data } = useTai<DoLuongTraVe>(toi.vai_tro === 'chu' ? '/api/do-luong' : null);
  return (
    <>
      <section className="khoi cot">
        <h2>Phiên bản {ban?.ban}</h2>
        {ban?.thay_doi.map((b) => (
          <div key={b.ban}>
            <b>{b.ban}</b>
            <ul>
              {b.dong.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      {data && (
        <section className="khoi cot">
          <h2>Tốc độ máy chủ</h2>
          <p className="mo">Tính từ lúc máy chủ khởi động, {gio(data.tu)}. Cột 95% nghĩa là 95 trong 100 lần nhanh hơn số này.</p>
          {data.canh_bao.map((c) => (
            <p key={c} className="loi">
              {c}
            </p>
          ))}
          <Cuon>
            <table>
              <thead>
                <tr>
                  <th>Việc</th>
                  <th className="so">Số lần</th>
                  <th className="so">Lỗi</th>
                  <th className="so">Trung bình, mili giây</th>
                  <th className="so">95%, mili giây</th>
                </tr>
              </thead>
              <tbody>
                {data.duong.slice(0, 40).map((d) => (
                  <tr key={d.duong}>
                    <td>{d.duong}</td>
                    <td className="so">{vnd(d.lan)}</td>
                    <td className="so">{vnd(d.loi)}</td>
                    <td className="so">{vnd(d.trung_binh_ms)}</td>
                    <td className="so">{vnd(d.p95_ms)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
        </section>
      )}
    </>
  );
}
