import { Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { DoiTac, MaTen } from '../../../shared/kieu.ts';
import { gio, gui, PHUONG_THUC, soLe, sua, thamSo, useTai, vnd } from '../api.ts';
import { an, CUON, inPhieu } from '../in.ts';
import { Bang, bao, ChonKy, GoiY, Hop, O, OSo, OTim, Tab, Tich, the, useCho, useLenh, useToi, XacNhan } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';

/** Một dòng hóa đơn đang được theo dõi bảo hành hoặc bảo trì. */
interface HangBaoHanh {
  id: string;
  chung_tu_id: string;
  ma: string;
  thoi_gian: string;
  ten: string;
  so_luong: string;
  ten_don_vi: string;
  bao_hanh: number;
  bao_tri: number;
  khach_id: string | null;
  khach: string | null;
  sdt: string | null;
  het_bao_hanh: string | null;
  con_ngay: number | null;
  bao_tri_toi: string | null;
  serial: string | null;
}
interface PhieuSua {
  id: string;
  ma: string;
  doi_tac_id: string | null;
  dong_id: string | null;
  ten_hang: string;
  serial: string;
  tinh_trang: string;
  ket_qua: string;
  trong_bao_hanh: boolean;
  ky_thuat_id: string | null;
  hen_tra: string | null;
  phi: number;
  trang_thai: string;
  tao_luc: string;
  qua_hen: boolean | null;
  khach: string | null;
  sdt: string | null;
  ky_thuat: string | null;
  ma_hoa_don: string | null;
  ma_phieu: string | null;
}
/** Ô trống trên form là chuỗi rỗng, lúc gửi mới đổi thành null. */
interface OSua {
  dong_id: string | null;
  ten_hang: string;
  serial: string;
  tinh_trang: string;
  ket_qua: string;
  trong_bao_hanh: boolean;
  ky_thuat_id: string;
  hen_tra: string;
  phi: number;
}

const TT: Record<string, [string, string]> = {
  tiep_nhan: ['Mới nhận', 'vang'],
  dang_sua: ['Đang sửa', 'vang'],
  xong: ['Sửa xong, chờ lấy', 'xanh'],
  da_tra: ['Đã trả khách', ''],
  huy: ['Đã hủy', 'do'],
};
const KE: Record<string, [string, string][]> = {
  tiep_nhan: [
    ['dang_sua', 'Bắt đầu sửa'],
    ['xong', 'Sửa xong'],
  ],
  dang_sua: [
    ['xong', 'Sửa xong'],
    ['tiep_nhan', 'Về mới nhận'],
  ],
  xong: [['dang_sua', 'Sửa tiếp']],
  da_tra: [['xong', 'Mở lại phiếu']],
  huy: [['tiep_nhan', 'Mở lại phiếu']],
};
const ngay = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');

export function BaoHanh() {
  const tab = useParams().tab === 'sua-chua' ? 'sua-chua' : 'tra-cuu';
  const di = useNavigate();
  const [nhan, datNhan] = useState<Partial<HangBaoHanh> | null>(null);
  const [lan, datLan] = useState(0);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Bảo hành, sửa chữa</h1>
        <button type="button" className="nut chinh day" onClick={() => datNhan({})}>
          <Plus size={16} />
          Nhận máy, nhận hàng sửa
        </button>
      </div>
      <Tab
        ds={[
          ['tra-cuu', 'Tra cứu bảo hành'],
          ['sua-chua', 'Phiếu sửa chữa'],
        ]}
        dang={tab}
        doi={(k) => di(`/bao-hanh/${k}`)}
      />
      {tab === 'tra-cuu' ? <TraCuu nhan={datNhan} /> : <SuaChua lan={lan} />}
      {nhan && <FormSua dong_={nhan} dong={() => datNhan(null)} xong={() => (datNhan(null), datLan((n) => n + 1), di('/bao-hanh/sua-chua'))} />}
    </main>
  );
}

function TraCuu({ nhan }: { nhan: (d: HangBaoHanh) => void }) {
  const [q, datQ] = useState('');
  const [tt, datTt] = useState('');
  const tinh = (r: HangBaoHanh): [string, string] =>
    r.con_ngay === null
      ? ['Không bảo hành', '']
      : r.con_ngay < 0
        ? [`Hết hạn ${-r.con_ngay} ngày`, 'do']
        : [`Còn ${r.con_ngay} ngày`, r.con_ngay <= 30 ? 'vang' : 'xanh'];
  return (
    <>
      <div className="hang-nut">
        <OTim gt={q} doi={datQ} goiY="Serial, điện thoại, tên khách, mã hóa đơn, tên hàng" />
        <select aria-label="Tình trạng bảo hành" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="">Tất cả</option>
          <option value="con">Còn bảo hành</option>
          <option value="sap">Sắp hết bảo hành</option>
          <option value="het">Hết bảo hành</option>
          <option value="bao_tri">Đến hạn bảo trì</option>
        </select>
      </div>
      <Bang<HangBaoHanh>
        url="/api/bao-hanh"
        loc={{ q: useCho(q), trang_thai: tt }}
        file="bao-hanh"
        rong="Chưa có hàng nào. Khai số tháng bảo hành trong phần sửa hàng hóa, bán ra là tự có ở đây"
        cot={[
          { ten: 'Hóa đơn', ve: (r) => <NoiPhieu id={r.chung_tu_id} ma={r.ma} />, csv: (r) => r.ma },
          { ten: 'Ngày bán', ve: (r) => gio(r.thoi_gian) },
          {
            ten: 'Hàng',
            ve: (r) => (
              <>
                {r.ten}
                {r.serial && <div className="mo nho">Serial {r.serial}</div>}
              </>
            ),
            csv: (r) => r.ten,
          },
          {
            ten: 'Khách',
            ve: (r) => (
              <>
                {r.khach ?? 'Khách lẻ'}
                <div className="mo nho">{r.sdt}</div>
              </>
            ),
            csv: (r) => `${r.khach ?? ''} ${r.sdt ?? ''}`,
          },
          { ten: 'Bảo hành đến', ve: (r) => ngay(r.het_bao_hanh) },
          { ten: 'Tình trạng', ve: (r) => the(tinh(r)), csv: (r) => tinh(r)[0] },
          { ten: 'Bảo trì lần tới', ve: (r) => ngay(r.bao_tri_toi) },
          {
            ten: 'Việc',
            ve: (r) => (
              <button type="button" className="nut" onClick={() => nhan(r)}>
                Nhận sửa
              </button>
            ),
            csv: () => '',
          },
        ]}
      />
    </>
  );
}

function SuaChua({ lan }: { lan: number }) {
  const [q, datQ] = useState('');
  const [tt, datTt] = useState('');
  const [ky, datKy] = useState<[string, string]>(['', '']);
  return (
    <div className="co-loc">
      <aside className="khoi loc">
        <O ten="Tìm">
          <input value={q} placeholder="Mã phiếu, khách, serial" onChange={(e) => datQ(e.target.value)} />
        </O>
        <O ten="Tình trạng">
          <select value={tt} onChange={(e) => datTt(e.target.value)}>
            <option value="">Tất cả</option>
            {Object.entries(TT).map(([k, [t]]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <ChonKy ky={ky} doi={datKy} />
      </aside>
      <Bang<PhieuSua>
        url="/api/sua-chua"
        loc={{ q: useCho(q), trang_thai: tt, tu: ky[0], den: ky[1] }}
        lamMoi={lan}
        file="sua-chua"
        rong="Chưa có phiếu sửa chữa nào"
        toanThoiGian={ky[0] ? () => datKy(['', '']) : undefined}
        cot={[
          { ten: 'Mã phiếu', ve: (r) => <b>{r.ma}</b>, csv: (r) => r.ma },
          {
            ten: 'Hàng',
            ve: (r) => (
              <>
                {r.ten_hang}
                {r.serial && <div className="mo nho">Serial {r.serial}</div>}
              </>
            ),
            csv: (r) => r.ten_hang,
          },
          {
            ten: 'Khách',
            ve: (r) => (
              <>
                {r.khach ?? 'Khách lẻ'}
                <div className="mo nho">{r.sdt}</div>
              </>
            ),
            csv: (r) => r.khach ?? '',
          },
          { ten: 'Lỗi', ve: (r) => r.tinh_trang },
          {
            ten: 'Hẹn trả',
            ve: (r) => (
              <span className={r.qua_hen ? 'am' : ''}>
                {ngay(r.hen_tra)}
                {r.qua_hen && ', quá hẹn'}
              </span>
            ),
            csv: (r) => ngay(r.hen_tra),
          },
          { ten: 'Tình trạng', ve: (r) => the(TT[r.trang_thai]!), csv: (r) => TT[r.trang_thai]![0] },
          { ten: 'Tiền sửa', so: true, ve: (r) => vnd(r.phi), csv: (r) => r.phi },
        ]}
        chiTiet={(r, lai) => <ChiTiet key={r.trang_thai} r={r} lai={lai} />}
      />
    </div>
  );
}

function ChiTiet({ r, lai }: { r: PhieuSua; lai: () => void }) {
  const tl = useToi().thiet_lap;
  const l = useLenh();
  const [hop, datHop] = useState<null | 'sua' | 'tra' | 'huy'>(null);
  const [pt, datPt] = useState('tien_mat');
  const doi = async (tt: string) => {
    const k = await gui<{ ma_phieu: string | null }>(`/api/sua-chua/${r.id}/trang-thai`, { trang_thai: tt, phuong_thuc: pt });
    bao(`${r.ma}: ${TT[tt]![0].toLowerCase()}${k.ma_phieu ? `, phiếu thu ${k.ma_phieu}` : ''}`);
    lai();
  };
  const inBn = () =>
    inPhieu(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${an(r.ma)}</title><style>@page{size:${CUON.K80};margin:3mm}body{font:12px/1.5 'Be Vietnam Pro',Arial,sans-serif;margin:0}h1{font-size:16px;text-align:center;margin:8px 0}p{margin:3px 0}.g{text-align:center}.c{margin-top:12px}</style></head><body><p class="g"><b>${an(tl.ten_cua_hang)}</b><br>${an(tl.dia_chi)}<br>${an(tl.sdt)}</p><h1>BIÊN NHẬN SỬA CHỮA</h1><p class="g">${an(r.ma)}<br>${gio(r.tao_luc)}</p><p>Khách: ${an(r.khach ?? 'Khách lẻ')} ${an(r.sdt ?? '')}</p><p>Hàng: <b>${an(r.ten_hang)}</b>${r.serial ? `<br>Serial: ${an(r.serial)}` : ''}</p><p>Tình trạng: ${an(r.tinh_trang)}</p><p>${r.trong_bao_hanh ? 'Trong thời gian bảo hành' : 'Ngoài bảo hành'}</p>${r.hen_tra ? `<p>Hẹn trả: <b>${ngay(r.hen_tra)}</b></p>` : ''}<p>Tiền sửa dự kiến: ${vnd(r.phi)} đ</p><p class="g c">Mang theo giấy này khi đến lấy</p></body></html>`,
    );
  return (
    <>
      <div className="luoi2">
        {[
          ['Hóa đơn mua', r.ma_hoa_don],
          ['Bảo hành', r.trong_bao_hanh ? 'Trong bảo hành' : 'Ngoài bảo hành'],
          ['Thợ', r.ky_thuat],
          ['Kết quả', r.ket_qua],
          ['Nhận lúc', gio(r.tao_luc)],
          ['Phiếu thu', r.ma_phieu],
        ].map(([t, v]) => (
          <div key={t}>
            <span className="mo nho">{t}</span>
            <br />
            {v || 'Chưa có'}
          </div>
        ))}
      </div>
      <div className="hang-nut" style={{ marginTop: 12 }}>
        {r.trang_thai === 'xong' && (
          <button type="button" className="nut chinh" onClick={() => datHop('tra')}>
            Trả khách{r.phi > 0 && `, thu ${vnd(r.phi)} đ`}
          </button>
        )}
        {KE[r.trang_thai]!.map(([k, t]) => (
          <button type="button" key={k} className="nut" disabled={l.dang} onClick={() => l.chay(() => doi(k))}>
            {t}
          </button>
        ))}
        {!['da_tra', 'huy'].includes(r.trang_thai) && (
          <>
            <button type="button" className="nut" onClick={() => datHop('sua')}>
              Sửa phiếu
            </button>
            <button type="button" className="nut nguy" onClick={() => datHop('huy')}>
              Hủy phiếu
            </button>
          </>
        )}
        <button type="button" className="nut" onClick={() => void inBn()}>
          <Printer size={16} />
          In biên nhận
        </button>
      </div>
      {hop === 'sua' && <FormSua cu={r} dong_={{}} dong={() => datHop(null)} xong={() => (datHop(null), lai())} />}
      {hop === 'huy' && <XacNhan cau={`Hủy phiếu sửa chữa ${r.ma}?`} nut="Hủy phiếu" dong={() => datHop(null)} lam={() => doi('huy')} />}
      {hop === 'tra' && (
        <Hop
          ten={`Trả hàng cho khách, ${r.ma}`}
          dong={() => datHop(null)}
          duoi={
            <button type="button" className="nut chinh" disabled={l.dang} onClick={() => l.chay(() => doi('da_tra'))}>
              {r.phi ? `Thu ${vnd(r.phi)} đ và trả hàng` : 'Trả hàng'}
            </button>
          }
        >
          {r.phi ? (
            <O ten="Khách trả bằng">
              <select value={pt} onChange={(e) => datPt(e.target.value)}>
                {Object.entries(PHUONG_THUC).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </O>
          ) : (
            <p>Phiếu này không thu tiền.</p>
          )}
        </Hop>
      )}
    </>
  );
}

function FormSua({ cu, dong_: g, dong, xong }: { cu?: PhieuSua; dong_: Partial<HangBaoHanh>; dong: () => void; xong: () => void }) {
  const [khach, datKhach] = useState<{ id: string; ten: string } | null>(
    cu?.doi_tac_id ? { id: cu.doi_tac_id, ten: cu.khach ?? '' } : g.khach_id ? { id: g.khach_id, ten: g.khach ?? '' } : null,
  );
  const [b, dat] = useState<OSua>(
    cu
      ? { ...cu, ky_thuat_id: cu.ky_thuat_id ?? '', hen_tra: cu.hen_tra ?? '' }
      : {
          dong_id: g.id ?? null,
          ten_hang: g.ten ?? '',
          serial: g.serial ?? '',
          tinh_trang: '',
          ket_qua: '',
          trong_bao_hanh: (g.con_ngay ?? -1) >= 0,
          ky_thuat_id: '',
          hen_tra: '',
          phi: 0,
        },
  );
  const { data: tho } = useTai<MaTen[]>('/api/nguoi-dung/ten');
  const l = useLenh();
  const o = (k: 'ten_hang' | 'serial' | 'tinh_trang' | 'ket_qua', ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  const luu = () =>
    l.chay(async () => {
      const gt = {
        doi_tac_id: khach?.id ?? null,
        dong_id: b.dong_id,
        ten_hang: b.ten_hang,
        serial: b.serial,
        tinh_trang: b.tinh_trang,
        ket_qua: b.ket_qua,
        trong_bao_hanh: b.trong_bao_hanh,
        ky_thuat_id: b.ky_thuat_id || null,
        hen_tra: b.hen_tra || null,
        phi: b.phi,
      };
      if (cu) {
        await sua(`/api/sua-chua/${cu.id}`, gt);
        bao('Đã lưu');
      } else bao(`Đã nhận sửa, phiếu ${(await gui<{ ma: string }>('/api/sua-chua', gt)).ma}`);
      xong();
    });
  return (
    <Hop
      ten={cu ? `Sửa phiếu ${cu.ma}` : 'Nhận sửa chữa, bảo hành'}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !b.ten_hang.trim() || !b.tinh_trang.trim()} onClick={luu}>
          Lưu phiếu
        </button>
      }
    >
      {khach ? (
        <div className="hang-nut">
          <span>
            Khách: <b>{khach.ten}</b>
          </span>
          <button type="button" className="nut" onClick={() => datKhach(null)}>
            Đổi khách
          </button>
        </div>
      ) : (
        <GoiY<DoiTac>
          goiY="Tìm khách, bỏ trống nếu khách lẻ"
          url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
          chon={(k) => datKhach({ id: k.id, ten: k.ten })}
          ve={(k) => (
            <span>
              <b>{k.ten}</b> <span className="mo nho">{k.sdt}</span>
            </span>
          )}
        />
      )}
      <div className="luoi2">
        {o('ten_hang', 'Hàng cần sửa', true)}
        {o('serial', 'Serial, IMEI')}
      </div>
      {o('tinh_trang', 'Khách báo lỗi gì', true)}
      {cu && o('ket_qua', 'Đã sửa những gì')}
      <Tich ten="Còn trong thời gian bảo hành" co={b.trong_bao_hanh} doi={(v) => dat({ ...b, trong_bao_hanh: v })} />
      <div className="luoi2">
        <O ten="Người sửa">
          <select value={b.ky_thuat_id} onChange={(e) => dat({ ...b, ky_thuat_id: e.target.value })}>
            <option value="">Chưa giao cho ai</option>
            {tho?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.ten}
              </option>
            ))}
          </select>
        </O>
        <O ten="Hẹn trả ngày">
          <input type="date" value={b.hen_tra} onChange={(e) => dat({ ...b, hen_tra: e.target.value })} />
        </O>
        <O ten="Tiền sửa thu khách">
          <OSo gt={b.phi} toiDa={1e11} doi={(phi) => dat((x) => ({ ...x, phi }))} />
        </O>
      </div>
      {g.ma && (
        <p className="mo" style={{ margin: 0 }}>
          Theo hóa đơn {g.ma}, số lượng {soLe(g.so_luong)} {g.ten_don_vi}.
        </p>
      )}
    </Hop>
  );
}
