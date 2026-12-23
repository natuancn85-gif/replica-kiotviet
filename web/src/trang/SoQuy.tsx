import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { PhieuQuy } from '../../../shared/kieu.ts';
import { gio, gui, LOAI_QUY, PHUONG_THUC, thamSo, useTai, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { Bang, BoLoc, bao, Hop, ChonKy as Ky, O, OSo, OTim, Tich, useCho, useCo, useLenh, XacNhan } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { useChi, useTraBang } from './TraBang.tsx';

export function SoQuy() {
  const co = useCo();
  const [quy, datQuy] = useState('tien_mat');
  const [ky, datKy] = useState<[string, string]>(() => [
    `${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 8)}01`,
    new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
  ]);
  const [chieu, datChieu] = useState('');
  const [q, datQ] = useState('');
  const [hop, datHop] = useState<null | 'thu' | 'chi'>(null);
  const [huy, datHuy] = useState<PhieuQuy | null>(null);
  const [lan, datLan] = useState(0);
  const loc = { quy, tu: ky[0], den: ky[1], chieu, q: useCho(q) };
  const { data, dang, cu, lai } = useTai<{ tong: { dau_ky: number; thu: number; chi: number; ton: number } }>(
    `/api/so-quy?${thamSo({ ...loc, co: 1 })}`,
  );
  const nap = () => (datLan((n) => n + 1), lai());
  return (
    <main className="trang">
      <div className="tua">
        <h1>Sổ quỹ</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm mã phiếu, nội dung, người nộp nhận" />
        {cu && (
          <span className="mo" role="status">
            Đang tải
          </span>
        )}
        {co('quy.lap') && (
          <span className="day hang-nut">
            <button type="button" className="nut" onClick={() => datHop('thu')}>
              <Plus size={16} />
              Phiếu thu
            </button>
            <button type="button" className="nut" onClick={() => datHop('chi')}>
              <Plus size={16} />
              Phiếu chi
            </button>
          </span>
        )}
      </div>
      <div className={`the-so ${cu ? 'so-cu' : ''}`} aria-busy={dang}>
        {[
          ['Quỹ đầu kỳ', data?.tong.dau_ky],
          ['Tổng thu', data?.tong.thu],
          ['Tổng chi', data?.tong.chi],
          ['Tồn quỹ', data?.tong.ton],
        ].map(([t, n]) => (
          <div className="khoi" key={t}>
            <span className="mo">{t}</span>
            <b>{vnd(n)}</b>
          </div>
        ))}
      </div>
      <div className="co-loc">
        <BoLoc>
          <O ten="Quỹ">
            <select value={quy} onChange={(e) => datQuy(e.target.value)}>
              <option value="tien_mat">Tiền mặt</option>
              <option value="ngan_hang">Ngân hàng</option>
              <option value="vi">Ví điện tử</option>
              <option value="tat_ca">Tổng quỹ</option>
            </select>
          </O>
          <Ky ky={ky} doi={datKy} />
          <O ten="Loại phiếu">
            <select value={chieu} onChange={(e) => datChieu(e.target.value)}>
              <option value="">Thu và chi</option>
              <option value="thu">Phiếu thu</option>
              <option value="chi">Phiếu chi</option>
            </select>
          </O>
        </BoLoc>
        <Bang<PhieuQuy>
          url="/api/so-quy"
          loc={loc}
          lamMoi={lan}
          file="so-quy"
          rong="Không có phiếu nào trong kỳ"
          toanThoiGian={() => datKy(['', ''])}
          cot={[
            {
              ten: 'Mã phiếu',
              ve: (r) => (
                <>
                  {r.ma} {r.da_huy && <span className="the do">Đã hủy</span>}
                  {r.dao_cua_id && <span className="the vang">Phiếu hủy</span>}
                </>
              ),
              csv: (r) => r.ma,
            },
            { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
            { ten: 'Loại', ve: (r) => LOAI_QUY[r.loai] },
            { ten: 'Người nộp, nhận', ve: (r) => r.nguoi },
            { ten: 'Nội dung', ve: (r) => r.dien_giai },
            { ten: 'Quỹ', ve: (r) => r.tai_khoan },
            {
              ten: 'Số tiền',
              so: true,
              ve: (r) => (
                <b className={r.chieu === 'chi' ? 'am' : 'duong'}>
                  {r.chieu === 'chi' ? '−' : '+'}
                  {vnd(r.so_tien)}
                </b>
              ),
              csv: (r) => (r.chieu === 'chi' ? -r.so_tien : r.so_tien),
            },
          ]}
          chiTiet={(r) => (
            <>
              <div className="luoi2">
                {[
                  ['Người lập', r.nguoi_tao],
                  ['Phương thức', PHUONG_THUC[r.phuong_thuc]],
                  ['Tính vào kết quả kinh doanh', r.hach_toan ? 'Có' : 'Không'],
                  ['Chứng từ', r.ma_chung_tu],
                ].map(([t, v]) => (
                  <div key={t}>
                    <span className="mo nho">{t}</span>
                    <br />
                    {t === 'Chứng từ' && v && r.chung_tu_id ? <NoiPhieu id={r.chung_tu_id} ma={v} /> : v || 'Không có'}
                  </div>
                ))}
              </div>
              {co('quy.lap') && !r.chung_tu_id && !r.da_huy && !r.dao_cua_id && (
                <button type="button" className="nut nguy" style={{ marginTop: 12 }} onClick={() => datHuy(r)}>
                  Hủy phiếu
                </button>
              )}
            </>
          )}
        />
      </div>
      {hop && <FormQuy chieu={hop} dong={() => datHop(null)} xong={() => (datHop(null), nap())} />}
      {huy && (
        <XacNhan
          cau={`Hủy phiếu ${huy.ma}, ${vnd(huy.so_tien)} đ? Hệ thống ghi một phiếu ngược lại vào hôm nay.${
            ['thu_no', 'tra_no'].includes(huy.loai) ? ' Công nợ trở lại như trước, kể cả phần chiết khấu đi cùng phiếu.' : ''
          }`}
          nut="Hủy phiếu"
          dong={() => datHuy(null)}
          lam={async () => (await gui(`/api/so-quy/${huy.id}/huy`), bao('Đã hủy phiếu'), nap())}
        />
      )}
    </main>
  );
}

function FormQuy({ chieu, dong, xong }: { chieu: 'thu' | 'chi'; dong: () => void; xong: () => void }) {
  const [b, dat] = useState({
    khoa_lap: khoaNgau(),
    chieu,
    so_tien: 0,
    dien_giai: '',
    nguoi: '',
    hach_toan: true,
  });
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const chi = useChi<{ id: string; ma: string }>((r) => (bao(`Đã lập ${r.ma}`), xong()));
  if (chi.hoi) return chi.hoi;
  return (
    <Hop
      ten={chieu === 'thu' ? 'Lập phiếu thu' : 'Lập phiếu chi'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.so_tien || !b.dien_giai.trim()}
          onClick={() => l.chay(() => chi.ghi((them) => gui('/api/so-quy', { ...b, ...tra.gui, ...them })))}
        >
          Lưu phiếu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Số tiền" bat>
          <OSo gt={b.so_tien} toiDa={1e12} doi={(so_tien) => dat({ ...b, so_tien })} />
        </O>
        {tra.o('Phương thức')}
        <O ten="Nội dung" bat>
          <input
            value={b.dien_giai}
            placeholder={chieu === 'chi' ? 'Ví dụ: tiền điện tháng 12' : 'Ví dụ: bán vỏ bao'}
            onChange={(e) => dat({ ...b, dien_giai: e.target.value })}
          />
        </O>
        <O ten={chieu === 'thu' ? 'Người nộp' : 'Người nhận'}>
          <input value={b.nguoi} onChange={(e) => dat({ ...b, nguoi: e.target.value })} />
        </O>
      </div>
      <Tich
        ten="Tính vào kết quả kinh doanh. Bỏ chọn nếu chỉ là góp vốn, rút vốn, chuyển tiền"
        co={b.hach_toan}
        doi={(v) => dat({ ...b, hach_toan: v })}
      />
    </Hop>
  );
}
