import { Printer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { AnTien, ChiTietDichVu as DichVu, PhieuDayDu } from '../../../shared/kieu.ts';
import { DOI_TUONG, gio, gui, layChiNhanh, TRANG_THAI, vnd } from '../api.ts';
import { inPhieu } from '../in.ts';
import { giayDichVu } from '../in-quy.ts';
import { bao, the, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NutNo } from './HopNo.tsx';
import { NoiLoaiQuy, NoiNguoi, NoiNguoiQuy, NoiQuy, NoiTkQuy } from './Noi.tsx';

/** Chi tiết phiếu mua dịch vụ. Phiếu này không có dòng hàng nên không dùng khung chung của các chứng từ khác. */
export function ChiTietDichVu({ p, d, xong }: { p: AnTien<PhieuDayDu>; d: DichVu; xong: () => void }) {
  const co = useCo();
  const toi = useToi();
  const l = useLenh();
  const [hoi, datHoi] = useState(false);
  const nguoi = [d.ma_nguoi, d.nguoi].filter(Boolean).join(' ');
  const o: [string, ReactNode][] = [
    ['Trạng thái', the(TRANG_THAI[d.trang_thai]!)],
    ['Thời gian', gio(d.thoi_gian)],
    ['Loại chi', <NoiLoaiQuy key="loai" loai={`tu:${d.loai_thu_chi_id}`} ten={d.loai_chi} />],
    ['Tính vào kết quả kinh doanh', d.hach_toan ? 'Có, theo số cần thanh toán' : 'Không'],
    [DOI_TUONG[d.doi_tuong]!, nguoi && <NoiNguoiQuy loai={d.doi_tuong} ma={d.ma_nguoi} nop={d.nguoi_nop_id} ten={nguoi} />],
    ['Điện thoại', d.sdt_nguoi],
    ['Địa chỉ', d.dia_chi_nguoi],
    ['Số hóa đơn đầu vào', d.so_ngoai],
    ['Người tạo', <NoiNguoi key="tao" ten={d.nguoi_tao} />],
    ['Người chi', <NoiNguoi key="chi" ten={d.nguoi_lam} />],
    ['Ghi chú', d.ghi_chu && <CauCoMa cau={d.ghi_chu} />],
    [
      'Hủy',
      p.huy_luc && (
        <>
          {gio(p.huy_luc)}, <NoiNguoi ten={p.huy_boi} />
        </>
      ),
    ],
    ['Lý do hủy', p.huy_ly_do && <CauCoMa cau={p.huy_ly_do} />],
  ];
  return (
    <>
      <div className="luoi2" style={{ marginBottom: 12 }}>
        {o
          .filter(([, v]) => v)
          .map(([t, v]) => (
            <div key={t}>
              <span className="mo nho">{t}</span>
              <br />
              {v}
            </div>
          ))}
      </div>
      <div className="hang-nut" style={{ alignItems: 'start' }}>
        <div>
          <b>Lịch sử trả tiền</b>
          {p.quy.map((q) => (
            <div key={q.id} className="mo">
              <NoiQuy id={q.id} ma={q.ma} />: {q.chieu === 'thu' ? 'thu lại' : 'chi'} {vnd(q.so_tien)} đ,{' '}
              <NoiTkQuy id={q.tai_khoan_id} ten={q.tai_khoan} />
              {q.dao_cua_id ? ', phiếu hủy' : ''}
            </div>
          ))}
          {d.tra_sau.map((t) => (
            <div key={t.id} className="mo">
              <NoiQuy id={t.id} ma={t.ma} />: trả nợ {vnd(t.so_tien)} đ, {gio(t.thoi_gian)}
            </div>
          ))}
          {!p.quy.length && !d.tra_sau.length && <div className="mo">Chưa trả lần nào</div>}
          {!!d.con_no && (
            <p className="mo nho" style={{ margin: '6px 0 0', maxWidth: 420 }}>
              Còn phải trả là số lúc lập phiếu, đã cộng vào nợ nhà cung cấp. Các lần trả nợ sau trừ vào nợ chung, không trừ riêng phiếu này. Nợ hiện
              nay của nhà cung cấp: {vnd(p.doi_tac_no)} đ.
            </p>
          )}
        </div>
        <div className="cap day" style={{ minWidth: 240 }}>
          <span>Cần thanh toán</span>
          <b style={{ fontSize: 18 }}>{vnd(d.tong)}</b>
          <span>Đã thanh toán</span>
          <b>{vnd(d.da_tra)}</b>
          <span>Còn phải trả</span>
          <b className={d.con_no ? 'am' : ''}>{vnd(d.con_no)}</b>
        </div>
      </div>
      <div className="hang-nut" style={{ marginTop: 12 }}>
        <button type="button" className="nut" disabled={l.dang} onClick={() => l.chay(() => inPhieu(giayDichVu(d, p, toi.thiet_lap)))}>
          <Printer size={16} />
          In
        </button>
        {d.con_no > 0 && !!p.doi_tac_no && p.doi_tac_no > 0 && d.doi_tac_id && (
          <NutNo id={d.doi_tac_id} loai="ncc" tu={{ ma: d.ma, so: d.con_no }} xong={xong} />
        )}
        {d.trang_thai !== 'huy' && p.chi_nhanh_id === layChiNhanh() && co('chung_tu.huy') && (
          <button type="button" className="nut nguy" onClick={() => datHoi(true)}>
            Hủy phiếu
          </button>
        )}
      </div>
      {hoi && (
        <XacNhan
          cau={`Hủy ${d.ma}? Tiền đã trả lúc lập phiếu, công nợ và chi phí được ghi ngược lại vào hôm nay. Phiếu vẫn còn trong danh sách với chữ Đã hủy.`}
          nut="Hủy phiếu"
          canLyDo
          dong={() => datHoi(false)}
          lam={async (ly_do) => (await gui(`/api/chung-tu/${d.id}/huy`, { ly_do }), bao(`Đã hủy ${d.ma}`), xong())}
        />
      )}
    </>
  );
}
