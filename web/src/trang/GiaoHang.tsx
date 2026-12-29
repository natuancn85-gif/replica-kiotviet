import { type ReactNode, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { DoiTac, GiaoCuaPhieu, MaTen } from '../../../shared/kieu.ts';
import { bayGio, gio, gui, soLe, sua, TT_GIAO, useTai, vnd } from '../api.ts';
import { DICH_VU, diaChiDu, type GoiHang, kichThuoc, oNgayGio, tuGoi, tuNgayGio } from '../giao.ts';
import { Bang, BoLoc, bao, ChonKy, Hop, O, OSo, OTim, the, useCho, useCo, useLenh, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { dongGoi, NoiDoiTac } from './Noi.tsx';
import { OKhuVuc } from './OChung.tsx';
import { OGoiHang } from './OGiao.tsx';

interface DonGiao extends GiaoCuaPhieu {
  id: string;
  ma: string;
  thoi_gian: string;
  tong: number;
  trang_thai_hd: string;
  khach_da_tra: number;
  /** Hàng đã về mà hóa đơn chưa hủy, chưa trả hàng. */
  cho_xu_ly: boolean;
  khach: string | null;
  khach_ma: string | null;
}
type BenGiao = Pick<DoiTac, 'id' | 'ten' | 'hoat_dong'>;
/** Ô trống trên form là chuỗi rỗng, lúc gửi mới đổi thành null. */
type FormGiao = Pick<GiaoCuaPhieu, 'nguoi_nhan' | 'sdt' | 'dia_chi' | 'ma_van_don' | 'ghi_chu' | 'phi' | 'thu_ho'> &
  GoiHang & { doi_tac_id: string; hen_giao: string };

const KE: Record<string, [string, string][]> = {
  cho_giao: [
    ['dang_giao', 'Bắt đầu giao'],
    ['da_giao', 'Đã giao xong'],
  ],
  dang_giao: [
    ['da_giao', 'Đã giao xong'],
    ['dang_hoan', 'Khách không nhận'],
  ],
  dang_hoan: [
    ['da_hoan', 'Đã nhận lại hàng'],
    ['dang_giao', 'Giao lại'],
  ],
  da_giao: [['dang_giao', 'Đổi lại thành đang giao']],
  da_hoan: [],
  huy: [],
};
const ngay = (s: string | null) => (s ? s.split('-').reverse().join('/') : '');
const oKhach = (r: DonGiao) => (r.khach ? <NoiDoiTac loai="khach" ma={r.khach_ma} ten={r.khach} /> : 'Khách lẻ');
const oBenGiao = (r: DonGiao) => (r.doi_tac ? <NoiDoiTac loai="giao_hang" ma={r.doi_tac_ma} ten={r.doi_tac} /> : 'Tự giao');

export function GiaoHang() {
  return <Trang key={useLocation().key} />;
}
function Trang() {
  const [ts] = useSearchParams();
  const [q, datQ] = useState(ts.get('q') ?? '');
  const qCho = useCho(q);
  const [tt, datTt] = useState(ts.get('tt') ?? '');
  const [ky, datKy] = useState<[string, string]>(['', '']);
  const [ben, datBen] = useState('');
  const [khuVuc, datKhuVuc] = useState('');
  const [nguoi, datNguoi] = useState('');
  const [dichVu, datDichVu] = useState('');
  const { data: dsNguoi } = useTai<MaTen[]>('/api/giao-hang/nguoi');
  const { data } = useTai<{ dong: BenGiao[] }>('/api/doi-tac?loai=giao_hang&co=200&trang_thai=tat_ca');
  return (
    <main className="trang">
      <div className="tua">
        <h1>Giao hàng</h1>
        <OTim gt={q} doi={datQ} goiY="Mã hóa đơn, vận đơn, khách, điện thoại" />
      </div>
      <div className="co-loc">
        <BoLoc>
          <O ten="Tình trạng">
            <select value={tt} onChange={(e) => datTt(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="cho_giao,dang_giao,dang_hoan">Chưa xong</option>
              <option value="cho_xu_ly">Đã hoàn, chưa cộng lại kho</option>
              {Object.entries(TT_GIAO).map(([k, [t]]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </O>
          <O ten="Bên giao">
            <select value={ben} onChange={(e) => datBen(e.target.value)}>
              <option value="">Tất cả</option>
              {data?.dong.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.ten}
                </option>
              ))}
            </select>
          </O>
          <OKhuVuc chiTinh gt={{ khu_vuc: khuVuc, phuong_xa: '' }} doi={(v) => datKhuVuc(v.khu_vuc)} />
          <O ten="Người giao">
            <select value={nguoi} onChange={(e) => datNguoi(e.target.value)}>
              <option value="">Tất cả</option>
              {dsNguoi?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
            </select>
          </O>
          <O ten="Dịch vụ giao">
            <select value={dichVu} onChange={(e) => datDichVu(e.target.value)}>
              <option value="">Tất cả</option>
              {Object.entries(DICH_VU).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </O>
          <ChonKy ky={ky} doi={datKy} />
        </BoLoc>
        <Bang<DonGiao>
          url="/api/giao-hang"
          loc={{
            q: qCho,
            trang_thai: tt === 'cho_xu_ly' ? '' : tt,
            cho_xu_ly: tt === 'cho_xu_ly' ? '1' : '',
            doi_tac: ben,
            khu_vuc: useCho(khuVuc.trim()),
            nguoi_giao: nguoi,
            dich_vu: dichVu,
            tu: ky[0],
            den: ky[1],
          }}
          file="giao-hang"
          moSan={qCho || undefined}
          rong="Chưa có đơn giao nào. Lúc bán hàng, bấm Giao hàng tận nơi để tạo"
          toanThoiGian={ky[0] ? () => datKy(['', '']) : undefined}
          cot={[
            { ten: 'Hóa đơn', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} />, csv: (r) => r.ma },
            { ten: 'Khách hàng', an: true, ve: (r) => r.khach ?? 'Khách lẻ' },
            {
              ten: 'Người nhận',
              ve: (r) => (
                <>
                  {r.nguoi_nhan}
                  <div className="mo nho">{r.sdt}</div>
                </>
              ),
              csv: (r) => `${r.nguoi_nhan} ${r.sdt}`,
            },
            { ten: 'Địa chỉ', ve: (r) => r.dia_chi },
            { ten: 'Phường, xã', an: true, ve: (r) => r.phuong_xa },
            { ten: 'Khu vực', an: true, ve: (r) => r.khu_vuc },
            { ten: 'Bên giao', ve: (r) => r.doi_tac ?? 'Tự giao' },
            { ten: 'Người giao', an: true, ve: (r) => r.nguoi_giao },
            { ten: 'Dịch vụ giao', an: true, ve: (r) => DICH_VU[r.dich_vu] },
            {
              ten: 'Trọng lượng (gam)',
              an: true,
              so: true,
              ve: (r) => (Number(r.trong_luong) ? soLe(r.trong_luong) : ''),
              csv: (r) => Number(r.trong_luong),
            },
            { ten: 'Kích thước', an: true, ve: (r) => kichThuoc(r) },
            { ten: 'Khai giá', an: true, so: true, ve: (r) => (r.khai_gia ? vnd(r.khai_gia) : ''), csv: (r) => r.khai_gia },
            { ten: 'Hẹn giao', ve: (r) => ngay(r.hen_giao) },
            { ten: 'Giao xong lúc', an: true, ve: (r) => gio(r.giao_luc) },
            {
              ten: 'Tình trạng',
              ve: (r) => (
                <>
                  {the(TT_GIAO[r.trang_thai]!)}
                  {r.cho_xu_ly && <div className="am nho">Chưa cộng lại kho</div>}
                </>
              ),
              csv: (r) => TT_GIAO[r.trang_thai]![0],
            },
            { ten: 'Thu hộ', so: true, ve: (r) => vnd(r.thu_ho), csv: (r) => r.thu_ho, tong: (t) => vnd(t.thu_ho) },
            { ten: 'Phí', so: true, ve: (r) => vnd(r.phi), csv: (r) => r.phi, tong: (t) => vnd(t.phi) },
          ]}
          chiTiet={(r, lai) => <ChiTiet key={r.trang_thai} r={r} lai={lai} ben={data?.dong ?? []} />}
        />
      </div>
    </main>
  );
}

function ChiTiet({ r, lai, ben }: { r: DonGiao; lai: () => void; ben: BenGiao[] }) {
  const co = useCo();
  const l = useLenh();
  const [hoi, datHoi] = useState<[string, string] | null>(null);
  const [b, dat] = useState<FormGiao | null>(null);
  const [hoan, datHoan] = useState(false);
  const [luc, datLuc] = useState<string | null>(null);
  const doi = async (tt: string, huy = false) => (
    await gui(`/api/giao-hang/${r.id}/trang-thai`, { trang_thai: tt, huy_hoa_don: huy }),
    bao(huy ? `Đã hủy ${r.ma}, hàng đã cộng lại kho` : `${r.ma}: ${TT_GIAO[tt]![0].toLowerCase()}`),
    datHoan(false),
    lai()
  );
  const o = (k: 'nguoi_nhan' | 'sdt' | 'dia_chi' | 'ma_van_don' | 'ghi_chu', ten: string) => (
    <O ten={ten} bat={k === 'nguoi_nhan' || k === 'dia_chi'}>
      <input value={b![k]} onChange={(e) => dat({ ...b!, [k]: e.target.value })} />
    </O>
  );
  return (
    <>
      <div className="luoi2">
        {(
          [
            ['Lập lúc', gio(r.thoi_gian)],
            ['Hóa đơn', <NoiPhieu key="hd" id={r.id} ma={r.ma} />],
            ['Khách hàng', oKhach(r)],
            ['Bên giao', oBenGiao(r)],
            ['Người nhận', [r.nguoi_nhan, r.sdt].filter(Boolean).join(', ')],
            ['Địa chỉ', diaChiDu(r)],
            ['Tổng hóa đơn', `${vnd(r.tong)} đ`],
            ['Mã vận đơn', r.ma_van_don],
            ['Ghi chú', r.ghi_chu && <CauCoMa key="gc" cau={r.ghi_chu} />],
            ...dongGoi(r),
            ...(r.trang_thai === 'da_giao' ? [['Giao xong lúc', gio(r.giao_luc)] as [string, string]] : []),
          ] as [string, ReactNode][]
        ).map(([t, v]) => (
          <div key={t}>
            <span className="mo nho">{t}</span>
            <br />
            {v || 'Không có'}
          </div>
        ))}
      </div>
      {r.cho_xu_ly && (
        <p className="the vang" style={{ whiteSpace: 'normal', marginTop: 10 }}>
          Hàng đã về cửa hàng nhưng kho chưa cộng lại và khách chưa được trừ nợ. Về đủ thì hủy hóa đơn. Về thiếu hoặc hỏng thì mở{' '}
          <NoiPhieu id={r.id} ma={r.ma} />, bấm Trả hàng và nhập đúng số nhận lại.
        </p>
      )}
      <div className="hang-nut" style={{ marginTop: 12 }}>
        {r.cho_xu_ly && co('chung_tu.huy') && (
          <button type="button" className="nut chinh" onClick={() => datHoan(true)}>
            Hàng về đủ, cộng lại kho
          </button>
        )}
        {KE[r.trang_thai]!.filter(() => r.trang_thai !== 'da_giao' || co('chung_tu.huy')).map(([k, t], i) => (
          <button
            type="button"
            key={k}
            className={`nut ${i ? '' : 'chinh'}`}
            disabled={l.dang}
            onClick={() => (k === 'da_hoan' ? datHoan(true) : k === 'da_giao' ? datHoi([k, t]) : void l.chay(() => doi(k)))}
          >
            {t}
          </button>
        ))}
        {['cho_giao', 'dang_giao'].includes(r.trang_thai) && (
          <button
            type="button"
            className="nut"
            onClick={() => dat({ ...r, ...tuGoi(r), doi_tac_id: r.doi_tac_id ?? '', hen_giao: r.hen_giao ?? '' })}
          >
            Sửa thông tin giao
          </button>
        )}
        {r.trang_thai === 'da_giao' && (
          <button type="button" className="nut" onClick={() => datLuc(oNgayGio(r.giao_luc ?? r.sua_luc))}>
            Sửa thời gian giao
          </button>
        )}
      </div>
      {hoi && (
        <XacNhan
          cau={`${r.doi_tac ?? 'Cửa hàng'} đã giao xong ${r.ma}?${r.thu_ho ? ` Khách hết nợ ${vnd(r.thu_ho)} đ, bên giao phải nộp lại số này.` : ''}${r.phi ? ` Ghi phí giao ${vnd(r.phi)} đ phải trả bên giao.` : ''}`}
          nut="Đã giao xong"
          thuong
          dong={() => datHoi(null)}
          lam={() => doi(hoi[0])}
        />
      )}
      {luc !== null && (
        <Hop
          ten={`Thời gian giao thật của ${r.ma}`}
          dong={() => datLuc(null)}
          duoi={
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !luc}
              onClick={() =>
                l.chay(async () => {
                  await sua(`/api/giao-hang/${r.id}/giao-luc`, { giao_luc: tuNgayGio(luc) });
                  bao('Đã lưu');
                  datLuc(null);
                  lai();
                })
              }
            >
              Lưu
            </button>
          }
        >
          <O ten="Giao xong lúc" bat>
            <input
              type="datetime-local"
              value={luc}
              min={oNgayGio(r.thoi_gian)}
              max={oNgayGio(new Date(bayGio()).toISOString())}
              onChange={(e) => datLuc(e.target.value)}
            />
          </O>
          <p className="mo">Lúc bấm Đã giao xong, app tự ghi giờ bấm. Chỉ sửa khi hàng tới tay khách vào lúc khác.</p>
        </Hop>
      )}
      {hoan && (
        <Hop
          ten={`Hàng của ${r.ma} đã về`}
          dong={() => datHoan(false)}
          duoi={
            <>
              {!r.cho_xu_ly && (
                <button type="button" className="nut" disabled={l.dang} onClick={() => l.chay(() => doi('da_hoan'))}>
                  Thiếu hoặc hỏng, xử lý sau
                </button>
              )}
              {co('chung_tu.huy') && (
                <button type="button" className="nut nguy" disabled={l.dang} onClick={() => l.chay(() => doi('da_hoan', true))}>
                  Về đủ, hủy hóa đơn
                </button>
              )}
            </>
          }
        >
          <p>
            <b>Hàng về đủ, còn bán được:</b> {r.ma} được hủy, kho cộng lại hàng và khách hết nợ hóa đơn này.
            {r.khach_da_tra > 0 && ` Khách đã trả ${vnd(r.khach_da_tra)} đ, app ghi phiếu chi trả lại khách số tiền đó.`}
          </p>
          {!r.cho_xu_ly && (
            <p>
              <b>Hàng về thiếu hoặc hỏng:</b> app chỉ ghi là đã nhận lại. Sau đó mở {r.ma}, bấm Trả hàng và nhập đúng số lượng nhận lại.
            </p>
          )}
          {!co('chung_tu.huy') && <p className="mo">Tài khoản của bạn không hủy được hóa đơn. Hãy ghi đã nhận lại rồi nhờ người quản lý hủy giúp.</p>}
        </Hop>
      )}
      {b && (
        <Hop
          ten={`Sửa giao hàng ${r.ma}`}
          dong={() => dat(null)}
          duoi={
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !b.nguoi_nhan.trim() || !b.dia_chi.trim()}
              onClick={() =>
                l.chay(
                  async () => (
                    await sua(`/api/giao-hang/${r.id}`, {
                      doi_tac_id: b.doi_tac_id || null,
                      nguoi_nhan: b.nguoi_nhan,
                      sdt: b.sdt,
                      dia_chi: b.dia_chi,
                      phi: b.phi,
                      thu_ho: b.thu_ho,
                      hen_giao: b.hen_giao || null,
                      ma_van_don: b.ma_van_don,
                      ghi_chu: b.ghi_chu,
                      khu_vuc: b.khu_vuc,
                      phuong_xa: b.phuong_xa,
                      trong_luong: b.trong_luong ?? 0,
                      dai: b.dai,
                      rong: b.rong,
                      cao: b.cao,
                      khai_gia: b.khai_gia,
                      dich_vu: b.dich_vu,
                      nguoi_giao_id: b.nguoi_giao_id || null,
                    }),
                    bao('Đã lưu'),
                    dat(null),
                    lai()
                  ),
                )
              }
            >
              Lưu
            </button>
          }
        >
          <div className="luoi2">
            {o('nguoi_nhan', 'Người nhận')}
            {o('sdt', 'Điện thoại')}
          </div>
          {o('dia_chi', 'Địa chỉ giao')}
          <div className="luoi2">
            <OKhuVuc gt={b} doi={dat} />
            <O ten="Bên giao hàng">
              <select
                value={b.doi_tac_id}
                onChange={(e) => dat({ ...b, doi_tac_id: e.target.value, ...(e.target.value ? {} : { phi: 0, thu_ho: 0 }) })}
              >
                <option value="">Cửa hàng tự giao</option>
                {ben
                  .filter((d) => d.hoat_dong || d.id === b.doi_tac_id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.ten}
                    </option>
                  ))}
              </select>
            </O>
            {b.doi_tac_id && (
              <>
                <O ten="Phí trả bên giao">
                  <OSo gt={b.phi} toiDa={1e9} doi={(phi) => dat((x) => ({ ...x!, phi }))} />
                </O>
                <O ten="Nhờ thu hộ">
                  <OSo gt={b.thu_ho} toiDa={1e12} doi={(thu_ho) => dat((x) => ({ ...x!, thu_ho }))} />
                </O>
                {o('ma_van_don', 'Mã vận đơn')}
              </>
            )}
            <O ten="Hẹn giao ngày">
              <input type="date" value={b.hen_giao} onChange={(e) => dat({ ...b, hen_giao: e.target.value })} />
            </O>
          </div>
          {o('ghi_chu', 'Ghi chú')}
          <OGoiHang gt={b} nguoiCu={r.nguoi_giao} doi={(x) => dat((y) => ({ ...y!, ...x }))} />
        </Hop>
      )}
    </>
  );
}
