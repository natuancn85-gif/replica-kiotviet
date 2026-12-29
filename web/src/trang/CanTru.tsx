import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DoiTacTrongDanhSach } from '../../../shared/kieu.ts';
import { gui, thamSo, vnd } from '../api.ts';
import { bao, GoiY, Hop, O, OSo, useCo, useLenh, XacNhan } from '../ui.tsx';

function HopNoiNcc({ k, dong, xong }: { k: DoiTacTrongDanhSach; dong: () => void; xong: () => void }) {
  const l = useLenh();
  const noi = (b: { ncc_id: string } | { tao_moi: true }) =>
    l.chay(async () => {
      const r = await gui<{ ma: string }>(`/api/doi-tac/${k.id}/cung-la`, b);
      bao(`Đã nối với nhà cung cấp ${r.ma}`);
      xong();
    });
  return (
    <Hop
      ten={`${k.ten} cũng là nhà cung cấp`}
      dong={dong}
      duoi={
        <button type="button" className="nut" disabled={l.dang} onClick={() => noi({ tao_moi: true })}>
          Tạo nhà cung cấp mới từ khách này
        </button>
      }
    >
      <p>Dùng khi một người vừa mua hàng vừa bán hàng cho cửa hàng. Nối xong thì cấn trừ được hai khoản nợ với nhau.</p>
      <GoiY<DoiTacTrongDanhSach>
        goiY="Tìm nhà cung cấp đã có"
        url={(q) => `/api/doi-tac?${thamSo({ loai: 'ncc', q, co: 10 })}`}
        ve={(r) => (
          <>
            <span>
              <b>{r.ten}</b>
              <br />
              <span className="mo nho">
                {r.ma} {r.sdt}
              </span>
            </span>
            <span>{vnd(r.no)}</span>
          </>
        )}
        chon={(r) => void noi({ ncc_id: r.id })}
      />
      <p className="mo">Chưa có trong danh sách nhà cung cấp thì bấm nút bên dưới, tên, số điện thoại, địa chỉ được chép sang.</p>
    </Hop>
  );
}

function HopCanTru({ k, ncc, dong, xong }: { k: DoiTacTrongDanhSach; ncc: { ten: string; no: number }; dong: () => void; xong: () => void }) {
  const nhieuNhat = Math.max(0, Math.min(k.no, ncc.no));
  const [so, dat] = useState(nhieuNhat);
  const [ghi, datGhi] = useState('');
  const l = useLenh();
  return (
    <Hop
      ten={`Cấn trừ nợ với ${k.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !so}
          onClick={() =>
            l.chay(async () => {
              await gui(`/api/doi-tac/${k.id}/can-tru`, { so_tien: so, ghi_chu: ghi });
              bao('Đã cấn trừ nợ');
              xong();
            })
          }
        >
          Cấn trừ
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Số tiền cấn trừ" bat>
          <OSo gt={so} toiDa={nhieuNhat} doi={dat} />
        </O>
        <O ten="Ghi chú">
          <input value={ghi} maxLength={300} onChange={(e) => datGhi(e.target.value)} />
        </O>
      </div>
      <div className="cap">
        <span>Khách đang nợ cửa hàng</span>
        <b>{vnd(k.no)}</b>
        <span>Cửa hàng đang nợ họ</span>
        <b>{vnd(ncc.no)}</b>
        <span>Khách còn nợ sau khi trừ</span>
        <b>{vnd(k.no - so)}</b>
        <span>Cửa hàng còn nợ sau khi trừ</span>
        <b>{vnd(ncc.no - so)}</b>
      </div>
      <p className="mo">Hai khoản nợ cùng giảm. Tiền trong quỹ không đổi.</p>
    </Hop>
  );
}

/** Người vừa là khách vừa là nhà cung cấp: nối hai hồ sơ, xem nợ bên kia, cấn trừ. */
export function KhachLaNcc({ r, lai }: { r: DoiTacTrongDanhSach; lai: () => void }) {
  const co = useCo();
  const [hop, datHop] = useState<null | 'noi' | 'tru' | 'go'>(null);
  const khach = r.loai === 'khach';
  const kia = r.cung_la;
  const duocNoi = khach && co('khach.sua') && co('ncc.sua');
  const xong = () => (datHop(null), lai());
  if (!kia && !duocNoi) return null;
  return (
    <div className="hang-nut" style={{ alignItems: 'center' }}>
      {kia && (
        <span>
          Cũng là {khach ? 'nhà cung cấp' : 'khách'}{' '}
          <Link to={`/doi-tac/${khach ? 'nha-cung-cap' : 'khach'}?q=${kia.ma}`}>
            {kia.ten} ({kia.ma})
          </Link>
          , {khach ? 'cửa hàng đang nợ họ' : 'họ đang nợ cửa hàng'} <b>{vnd(kia.no)} đ</b>.
          {!khach && r.no > 0 && kia.no > 0 && ' Mở hồ sơ khách để cấn trừ nợ.'}
        </span>
      )}
      {khach && kia && co('khach.no') && co('no.dieu_chinh') && (
        <button
          type="button"
          className="nut"
          disabled={Math.min(r.no, kia.no) <= 0}
          title={Math.min(r.no, kia.no) <= 0 ? 'Chỉ cấn trừ được khi cả hai bên còn nợ nhau' : undefined}
          onClick={() => datHop('tru')}
        >
          Cấn trừ nợ
        </button>
      )}
      {duocNoi && (
        <button type="button" className="nut" onClick={() => datHop(kia ? 'go' : 'noi')}>
          {kia ? 'Gỡ nối' : 'Khách này cũng là nhà cung cấp'}
        </button>
      )}
      {hop === 'noi' && <HopNoiNcc k={r} dong={() => datHop(null)} xong={xong} />}
      {hop === 'tru' && kia && <HopCanTru k={r} ncc={kia} dong={() => datHop(null)} xong={xong} />}
      {hop === 'go' && kia && (
        <XacNhan
          cau={`Gỡ nối ${r.ten} với nhà cung cấp ${kia.ten}? Hai hồ sơ và số nợ vẫn giữ nguyên.`}
          nut="Gỡ nối"
          dong={() => datHop(null)}
          lam={async () => (await gui(`/api/doi-tac/${r.id}/cung-la`), bao('Đã gỡ nối'), lai())}
        />
      )}
    </div>
  );
}
