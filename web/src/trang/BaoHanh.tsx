import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { PhieuSua } from '../../../shared/kieu-noi.ts';
import { TT_SUA } from '../api.ts';
import { Bang, BoLoc, ChonKy, O, OTim, Tab, useCho } from '../ui.tsx';
import { ChiTietSua, FormSua, type MonNhanSua } from './ChiTietSua.tsx';
import { cotBaoHanh, cotSua, type HangBaoHanh } from './DsNoi.tsx';
import { ONguoi } from './OChung.tsx';

export function BaoHanh() {
  const tab = useParams().tab === 'sua-chua' ? 'sua-chua' : 'tra-cuu';
  const di = useNavigate();
  const [ts] = useSearchParams();
  const [nhan, datNhan] = useState<MonNhanSua | null>(null);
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
      {tab === 'tra-cuu' ? (
        <TraCuu key={ts.toString()} nhan={datNhan} qSan={ts.get('q') ?? ''} />
      ) : (
        <SuaChua key={ts.toString()} lan={lan} ttSan={ts.get('tt') ?? ''} qSan={ts.get('q') ?? ''} />
      )}
      {nhan && <FormSua mon={nhan} dong={() => datNhan(null)} xong={() => (datNhan(null), datLan((n) => n + 1), di('/bao-hanh/sua-chua'))} />}
    </main>
  );
}

function TraCuu({ nhan, qSan }: { nhan: (d: HangBaoHanh) => void; qSan: string }) {
  const [q, datQ] = useState(qSan);
  const [tt, datTt] = useState('');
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
        cot={cotBaoHanh(nhan)}
      />
    </>
  );
}

/** Máy còn ở cửa hàng: đã nhận mà chưa trả khách. */
const CHUA_TRA = 'tiep_nhan,dang_sua,xong';
function SuaChua({ lan, ttSan, qSan }: { lan: number; ttSan: string; qSan: string }) {
  const [q, datQ] = useState(qSan);
  const qCho = useCho(q);
  const [tt, datTt] = useState(ttSan);
  const [tho, datTho] = useState('');
  const [ky, datKy] = useState<[string, string]>(['', '']);
  return (
    <>
      <div className="hang-nut">
        <OTim gt={q} doi={datQ} goiY="Mã phiếu, khách, serial, tên hàng" />
      </div>
      <div className="co-loc">
        <BoLoc>
          <O ten="Tình trạng">
            <select value={tt} onChange={(e) => datTt(e.target.value)}>
              <option value="">Tất cả</option>
              <option value={CHUA_TRA}>Chưa trả khách</option>
              <option value="qua_hen">Quá hẹn trả khách</option>
              {Object.entries(TT_SUA).map(([k, [t]]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </O>
          <ONguoi ten="Người sửa" gt={tho} doi={datTho} />
          <ChonKy ky={ky} doi={datKy} />
        </BoLoc>
        <Bang<PhieuSua>
          url="/api/sua-chua"
          loc={{
            q: qCho,
            trang_thai: tt === 'qua_hen' ? '' : tt,
            qua_hen: tt === 'qua_hen' ? '1' : '',
            ky_thuat: tho,
            tu: ky[0],
            den: ky[1],
          }}
          lamMoi={lan}
          moSan={qCho || undefined}
          file="sua-chua"
          rong="Chưa có phiếu sửa chữa nào"
          toanThoiGian={ky[0] ? () => datKy(['', '']) : undefined}
          cot={cotSua(false)}
          chiTiet={(r, lai) => <ChiTietSua id={r.id} lai={lai} />}
        />
      </div>
    </>
  );
}
