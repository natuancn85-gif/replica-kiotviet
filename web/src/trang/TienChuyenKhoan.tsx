// Tiền chuyển khoản: phiếu thu chưa thấy tiền về, tiền ngân hàng báo về, và cài đặt nơi nhận tin.
import { ClipboardPaste } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { CanhBaoTien, DongTienVe, GoiYTien } from '../../../shared/kieu.ts';
import { bo, gio, gui, LOAI_QUY, sua, thamSo, useDanhMuc, useTai, vnd } from '../api.ts';
import type { TaiKhoanQuy } from '../qr.ts';
import { Bang, BoLoc, bao, ChonKy, Cuon, Hop, O, OSo, OTim, Tich, the, useCho, useCo, useLenh, useToi, viSaoMo, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { cachPhay, NoiDoiTac, NoiNguoi, NoiQuy, NoiTkQuy } from './Noi.tsx';

/** Báo cho dải cảnh báo ở đầu trang xem lại. */
const daDoi = () => dispatchEvent(new Event('tien-ve'));

export function TienChuyenKhoan() {
  const { tab = 'canh-bao' } = useParams();
  const { key } = useLocation();
  const co = useCo();
  const muc: [string, string, () => ReactNode][] = [
    ['canh-bao', 'Chưa thấy tiền', CanhBao],
    ['tien-ve', 'Tiền về', TienVe],
    ...(co('thiet_lap.sua') ? [['cai-dat', 'Cài đặt', CaiDat] as [string, string, () => ReactNode]] : []),
  ];
  const Trang = muc.find(([k]) => k === tab)?.[2];
  return (
    <main className="trang">
      <div className="tua">
        <h1>Tiền chuyển khoản</h1>
        <nav className="hang-nut" aria-label="Các mục tiền chuyển khoản">
          {muc.map(([k, t]) => (
            <Link key={k} to={`/tien-chuyen-khoan/${k}`} className={`nut ${k === tab ? 'chinh' : ''}`} aria-current={k === tab ? 'page' : undefined}>
              {t}
            </Link>
          ))}
        </nav>
      </div>
      {Trang ? <Trang key={key} /> : <p className="loi">Không có mục này.</p>}
    </main>
  );
}

const TT_CANH_BAO: Record<CanhBaoTien['trang_thai'], [string, string]> = {
  cho: ['Đang chờ', 'vang'],
  chua_ve: ['Chưa thấy tiền', 'do'],
  thieu: ['Về thiếu', 'do'],
};
function CanhBao() {
  const co = useCo();
  const [tt, datTt] = useState('');
  const [ky, datKy] = useState<[string, string]>(['', '']);
  const [q, datQ] = useState('');
  const [xem, datXem] = useState<CanhBaoTien | null>(null);
  const [lan, datLan] = useState(0);
  const nap = () => (datLan((n) => n + 1), daDoi());
  const l = useLenh();
  // Chưa bật thì danh sách luôn trống. Nói rõ, kẻo người xem tưởng tiền đã về đủ.
  const bat = useTai<{ bat: boolean }>('/api/tien-ve/dem').data?.bat;
  return (
    <>
      {bat === false && (
        <p className="dai-bao thu">
          Chưa bật theo dõi nên app chưa kiểm tra được khoản nào.{' '}
          {co('thiet_lap.sua') ? <Link to="/tien-chuyen-khoan/cai-dat">Mở Cài đặt để bật</Link> : 'Nhờ chủ cửa hàng bật ở mục Cài đặt.'}
        </p>
      )}
      <p className="mo">
        Các khoản đã ghi là khách chuyển khoản mà ngân hàng chưa báo tiền về. Hãy mở app ngân hàng xem lại. Nếu tiền không về, gọi hỏi khách hoặc
        người lập phiếu.
      </p>
      <div className="tua">
        <OTim gt={q} doi={datQ} goiY="Tìm mã hóa đơn, tên khách" />
      </div>
      <div className="co-loc">
        <BoLoc>
          <O ten="Xem">
            <select value={tt} onChange={(e) => datTt(e.target.value)}>
              <option value="">Cần xem</option>
              <option value="da_xem">Đã xem, thôi cảnh báo</option>
            </select>
          </O>
          <ChonKy ky={ky} doi={datKy} />
        </BoLoc>
        <Bang<CanhBaoTien>
          url="/api/tien-ve/canh-bao"
          loc={{ tt, tu: ky[0], den: ky[1], q: useCho(q) }}
          lamMoi={lan}
          rong={tt || !bat ? 'Chưa có khoản nào' : 'Từ lúc bật theo dõi, mọi khoản chuyển khoản đều đã thấy tiền về'}
          cot={[
            { ten: 'Hóa đơn', ve: (r) => r.ma_chung_tu ?? r.ma },
            { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
            { ten: 'Khách', ve: (r) => r.khach || 'Khách lẻ' },
            { ten: 'Người lập', ve: (r) => r.nguoi_tao },
            { ten: 'Phải nhận', so: true, ve: (r) => vnd(r.so_tien) },
            { ten: 'Còn thiếu', so: true, ve: (r) => <b className="am">{vnd(r.so_tien - r.da_ve)}</b>, tong: (t) => vnd(t.so_tien) },
            { ten: 'Tình trạng', ve: (r) => the(r.xem_luc ? ['Đã xem', 'xanh'] : TT_CANH_BAO[r.trang_thai]) },
          ]}
          chiTiet={(r) => (
            <>
              <div className="luoi2">
                <Muc ten="Phiếu thu">
                  <NoiQuy id={r.id} ma={r.ma} />, {LOAI_QUY[r.loai]}
                </Muc>
                <Muc ten="Khách">{r.khach ? <NoiDoiTac loai={r.khach_loai ?? ''} ma={r.khach_ma} ten={r.khach} /> : 'Khách lẻ'}</Muc>
                <Muc ten="Người lập">
                  <NoiNguoi ten={r.nguoi_tao} />
                </Muc>
                <Muc ten="Tài khoản nhận">
                  <NoiTkQuy id={r.tai_khoan_id} ten={r.tai_khoan} />
                </Muc>
                <Muc ten="Đã thấy về">{vnd(r.da_ve)} đ</Muc>
                <Muc ten="Chứng từ">{r.chung_tu_id && r.ma_chung_tu ? <NoiPhieu id={r.chung_tu_id} ma={r.ma_chung_tu} /> : 'Không có'}</Muc>
                {r.xem_luc && (
                  <Muc ten="Đã xem">
                    <NoiNguoi ten={r.xem_boi} />, {gio(r.xem_luc)}: <CauCoMa cau={r.xem_ly_do} />
                  </Muc>
                )}
              </div>
              {co('quy.lap') && (
                <div className="hang-nut" style={{ marginTop: 12 }}>
                  {r.xem_luc ? (
                    <button
                      type="button"
                      className="nut"
                      disabled={l.dang}
                      onClick={() => l.chay(async () => (await bo(`/api/tien-ve/canh-bao/${r.id}/da-xem`), bao('Đã bật lại cảnh báo'), nap()))}
                    >
                      Bật lại cảnh báo
                    </button>
                  ) : (
                    <button type="button" className="nut" onClick={() => datXem(r)}>
                      Đã xem, thôi cảnh báo
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        />
      </div>
      {xem && (
        <XacNhan
          cau={`Thôi cảnh báo ${xem.ma_chung_tu ?? xem.ma}, còn thiếu ${vnd(xem.so_tien - xem.da_ve)} đ? Ghi rõ bạn đã kiểm tra thế nào, ví dụ: đã xem app ngân hàng, tiền về lúc 10 giờ.`}
          nut="Thôi cảnh báo"
          canLyDo
          dong={() => datXem(null)}
          lam={async (ly_do) => (await gui(`/api/tien-ve/canh-bao/${xem.id}/da-xem`, { ly_do }), bao('Đã ghi lại'), nap())}
        />
      )}
    </>
  );
}
const Muc = ({ ten, children }: { ten: string; children: ReactNode }) => (
  <div>
    <span className="mo nho">{ten}</span>
    <br />
    {children}
  </div>
);

type HopTien = { loai: 'khop' | 'go' | 'bo_qua' | 'xoa'; v: DongTienVe };
const ttTien = (r: DongTienVe): [string, string] =>
  r.bo_qua_ly_do ? ['Bỏ qua', 'vang'] : !r.con ? ['Đã khớp', 'xanh'] : r.khop.length ? ['Còn thừa', 'do'] : ['Chưa khớp', 'do'];
function TienVe() {
  const toi = useToi();
  const co = useCo();
  const [tt, datTt] = useState('');
  const [ky, datKy] = useState<[string, string]>(['', '']);
  const [q, datQ] = useState(useSearchParams()[0].get('q') ?? '');
  const [hop, datHop] = useState<HopTien | null>(null);
  const [dan, datDan] = useState(false);
  const [lan, datLan] = useState(0);
  const dem = useTai<{ mat_tin: boolean }>('/api/tien-ve/dem').data;
  const nap = () => (datLan((n) => n + 1), daDoi());
  const l = useLenh();
  const dong = () => datHop(null);
  return (
    <>
      {dem?.mat_tin && (
        <div className="loi">
          <b>App không nhận được tin ngân hàng từ máy chủ.</b> Kiểm tra lần lượt:
          <ol>
            <li>Máy chủ (Mac mini) có đang bật và đã đăng nhập không.</li>
            <li>Mở ứng dụng Tin nhắn trên máy đó, xem tin ngân hàng mới nhất có hiện không.</li>
            <li>
              Mở Cài đặt hệ thống, Quyền riêng tư và bảo mật, Toàn quyền truy cập ổ đĩa, xem dòng <b>Doc Tin Ngan Hang</b> có đang bật không.
            </li>
          </ol>
          Trong lúc chờ, bấm Dán tin nhắn để nhập từng tin.
        </div>
      )}
      <div className="tua">
        <OTim gt={q} doi={datQ} goiY="Tìm số tiền, nội dung" />
        {co('quy.lap') && (
          <button type="button" className="nut chinh day" onClick={() => datDan(true)}>
            <ClipboardPaste size={16} />
            Dán tin nhắn
          </button>
        )}
      </div>
      <div className="co-loc">
        <BoLoc>
          <O ten="Xem">
            <select value={tt} onChange={(e) => datTt(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="can_xem">Chưa khớp</option>
              <option value="da_khop">Đã khớp</option>
              <option value="bo_qua">Bỏ qua</option>
            </select>
          </O>
          <ChonKy ky={ky} doi={datKy} />
        </BoLoc>
        <Bang<DongTienVe>
          url="/api/tien-ve"
          loc={{ tt, tu: ky[0], den: ky[1], q: useCho(q) }}
          lamMoi={lan}
          rong="Chưa có tin báo tiền về"
          cot={[
            { ten: 'Thời gian', ve: (r) => gio(r.luc_ngan_hang ?? r.thoi_gian) },
            { ten: 'Số tiền', so: true, ve: (r) => <b className="duong">+{vnd(r.so_tien)}</b>, tong: (t) => vnd(t.so_tien) },
            { ten: 'Nội dung', ve: (r) => r.noi_dung || <span className="mo">Không có nội dung</span> },
            {
              ten: 'Khớp với',
              ve: (r) =>
                r.khop.length ? (
                  cachPhay(
                    r.khop.map((k) =>
                      k.chung_tu_id && k.ma_chung_tu ? (
                        <NoiPhieu key={k.phieu_id} id={k.chung_tu_id} ma={k.ma_chung_tu} />
                      ) : (
                        <NoiQuy key={k.phieu_id} id={k.phieu_id} ma={k.ma} />
                      ),
                    ),
                  )
                ) : (
                  <span className="mo">
                    <CauCoMa cau={r.bo_qua_ly_do || r.ly_do} />
                  </span>
                ),
            },
            { ten: 'Tình trạng', ve: (r) => the(ttTien(r)) },
          ]}
          chiTiet={(r) => (
            <>
              <div className="luoi2">
                <Muc ten="Tài khoản nhận">
                  {r.tai_khoan ? (
                    <NoiTkQuy id={r.tai_khoan_id} ten={r.tai_khoan} />
                  ) : r.duoi_tai_khoan ? (
                    `Chưa khai, đuôi ${r.duoi_tai_khoan}`
                  ) : (
                    'Tin không ghi'
                  )}
                </Muc>
                <Muc ten="Nguồn">
                  {r.nguon === 'sms' ? (
                    'Tin nhắn trên máy chủ'
                  ) : (
                    <>
                      <NoiNguoi ten={r.nguoi_tao} /> dán tay
                    </>
                  )}
                </Muc>
                {r.noi_dung && (
                  <Muc ten="Nội dung">
                    <CauCoMa cau={r.noi_dung} />
                  </Muc>
                )}
                {r.con > 0 && <Muc ten="Chưa khớp">{vnd(r.con)} đ</Muc>}
                {r.khop.map((k) => (
                  <Muc key={k.phieu_id} ten={k.nguoi ? `Khớp tay, ${gio(k.luc)}` : `Máy tự khớp, ${gio(k.luc)}`}>
                    {k.chung_tu_id && k.ma_chung_tu && (
                      <>
                        <NoiPhieu id={k.chung_tu_id} ma={k.ma_chung_tu} />,{' '}
                      </>
                    )}
                    phiếu thu <NoiQuy id={k.phieu_id} ma={k.ma} />, {vnd(k.so_tien)} đ
                    {k.nguoi && (
                      <>
                        , người khớp <NoiNguoi ten={k.nguoi} />
                      </>
                    )}
                  </Muc>
                ))}
                {r.bo_qua_ly_do && (
                  <Muc ten="Bỏ qua">
                    <NoiNguoi ten={r.bo_qua_boi} />: <CauCoMa cau={r.bo_qua_ly_do} />
                  </Muc>
                )}
              </div>
              {r.ly_do && (
                <p>
                  <CauCoMa cau={`${r.ly_do}.`} />
                </p>
              )}
              {co('quy.lap') && (
                <div className="hang-nut" style={{ marginTop: 12 }}>
                  {r.con > 0 && !r.bo_qua_ly_do && (
                    <>
                      <button type="button" className="nut chinh" onClick={() => datHop({ loai: 'khop', v: r })}>
                        Chọn hóa đơn để khớp
                      </button>
                      <button type="button" className="nut" onClick={() => datHop({ loai: 'bo_qua', v: r })}>
                        Không phải tiền bán hàng
                      </button>
                    </>
                  )}
                  {r.bo_qua_ly_do && (
                    <button
                      type="button"
                      className="nut"
                      disabled={l.dang}
                      onClick={() => l.chay(async () => (await gui(`/api/tien-ve/${r.id}/mo-lai`), bao('Đã mở lại'), nap()))}
                    >
                      Mở lại
                    </button>
                  )}
                  {r.khop.length > 0 && (
                    <button type="button" className="nut nguy" onClick={() => datHop({ loai: 'go', v: r })}>
                      Gỡ khớp
                    </button>
                  )}
                  {toi.vai_tro === 'chu' && r.noi_dung && r.noi_dung !== 'Khách đã xóa' && (
                    <button type="button" className="nut nguy" onClick={() => datHop({ loai: 'xoa', v: r })}>
                      Xóa nội dung
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        />
      </div>
      {dan && <HopDan dong={() => datDan(false)} xong={() => (datDan(false), nap())} />}
      {hop?.loai === 'khop' && <HopKhop v={hop.v} dong={dong} xong={() => (dong(), nap())} />}
      {hop?.loai === 'bo_qua' && (
        <XacNhan
          cau={`Khoản ${vnd(hop.v.so_tien)} đ này không phải tiền khách trả? Ghi rõ là tiền gì để sau này còn tra lại.`}
          nut="Bỏ qua khoản này"
          canLyDo
          dong={dong}
          lam={async (ly_do) => (await gui(`/api/tien-ve/${hop.v.id}/bo-qua`, { ly_do }), bao('Đã bỏ qua'), nap())}
        />
      )}
      {hop?.loai === 'xoa' && (
        <XacNhan
          cau={`Khách đòi xóa dữ liệu cá nhân? Nội dung chuyển khoản của khoản ${vnd(hop.v.so_tien)} đ mất hẳn và không lấy lại được. Số tiền vẫn giữ. Khoản chưa khớp thì về sau phải khớp bằng tay.`}
          nut="Xóa nội dung"
          dong={dong}
          lam={async () => (await gui(`/api/tien-ve/${hop.v.id}/xoa-noi-dung`), bao('Đã xóa nội dung'), nap())}
        />
      )}
      {hop?.loai === 'go' && (
        <XacNhan
          cau={`Gỡ khoản ${vnd(hop.v.so_tien)} đ khỏi ${hop.v.khop.map((k) => k.ma_chung_tu ?? k.ma).join(', ')}? Sổ quỹ và công nợ không thay đổi.`}
          nut="Gỡ khớp"
          canLyDo
          dong={dong}
          lam={async (ly_do) => (await gui(`/api/tien-ve/${hop.v.id}/go`, { ly_do }), bao('Đã gỡ khớp'), nap())}
        />
      )}
    </>
  );
}

const VI_SAO: Record<string, string> = {
  otp: 'Tin này có mã xác nhận nên app không nhận. Đừng dán mã xác nhận vào bất cứ đâu',
  tien_ra: 'Đây là tin báo tiền ra, app chỉ ghi tiền về',
  khong_hieu: 'App chưa đọc được số tiền trong tin này. Hãy dán đủ cả tin nhắn ngân hàng',
};
function HopDan({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [tin, datTin] = useState('');
  const [trung, datTrung] = useState(false);
  const dat = (s: string) => (datTin(s), datTrung(false));
  const l = useLenh();
  const ghi = async () => {
    const r = await gui<{ ket_qua: string; ly_do?: string; khop?: string; chua_khop?: string }>('/api/tien-ve/dan', {
      tin,
      ...(trung && { van_ghi: true }),
    });
    if (r.ket_qua === 'co_the_trung') return datTrung(true);
    if (r.ket_qua === 'bo_qua') throw new Error(VI_SAO[r.ly_do ?? ''] ?? 'App không nhận tin này');
    bao(
      r.ket_qua === 'da_co'
        ? 'Tin này đã có rồi, app không ghi thêm'
        : r.khop
          ? `Đã ghi tiền về và khớp với ${r.khop}`
          : `Đã ghi tiền về, chưa khớp hóa đơn nào. ${r.chua_khop}`,
    );
    xong();
  };
  return (
    <Hop
      ten="Dán tin nhắn ngân hàng"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || tin.trim().length < 5} onClick={() => l.chay(ghi)}>
          {trung ? 'Khoản khác, vẫn ghi' : 'Ghi tiền về'}
        </button>
      }
    >
      <p>Mở tin nhắn báo tiền về của ngân hàng, giữ ngón tay vào tin, chọn Sao chép, rồi dán vào ô dưới. Mỗi lần dán một tin.</p>
      <O ten="Tin nhắn" bat>
        <textarea rows={5} maxLength={1500} value={tin} onChange={(e) => dat(e.target.value)} />
      </O>
      {trung && (
        <p className="loi" role="alert">
          App đã có một khoản cùng số tiền, cùng tài khoản và cùng giờ hoặc nội dung. Nếu đây vẫn là tin đó thì đóng hộp này lại. Chỉ bấm ghi khi
          khách chuyển hai lần thật.
        </p>
      )}
      <p className="mo">App chỉ giữ số tiền, giờ và nội dung chuyển khoản. Số dư không được lưu.</p>
    </Hop>
  );
}

function HopKhop({ v, dong, xong }: { v: DongTienVe; dong: () => void; xong: () => void }) {
  const [q, datQ] = useState('');
  const [chon, datChon] = useState<GoiYTien[]>([]);
  const { data, loi } = useTai<{ ly_do: string; con: number; dong: GoiYTien[] }>(`/api/tien-ve/${v.id}/goi-y?${thamSo({ q: useCho(q) })}`);
  const l = useLenh();
  const can = chon.reduce((a, p) => a + p.so_tien - p.da_ve, 0);
  const lech = v.con - can;
  // Phiếu đã chọn vẫn hiện khi đổi chữ tìm.
  const ds = [...chon, ...(data?.dong ?? []).filter((p) => !chon.some((c) => c.id === p.id))];
  return (
    <Hop
      ten="Chọn hóa đơn để khớp"
      rong
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !chon.length}
          data-thieu={viSaoMo(!chon.length && 'Tích chọn phiếu thu để khớp')}
          onClick={() => l.chay(async () => (await gui(`/api/tien-ve/${v.id}/khop`, { phieu: chon.map((p) => p.id) }), bao('Đã khớp'), xong()))}
        >
          Khớp {chon.length > 1 ? `${chon.length} khoản` : ''}
        </button>
      }
    >
      <p>
        Tiền về <b>{vnd(v.con)} đ</b>
        {v.noi_dung && ', nội dung: '}
        <CauCoMa cau={v.noi_dung} />
      </p>
      {data?.ly_do && (
        <p className="mo">
          <CauCoMa cau={`${data.ly_do}.`} />
        </p>
      )}
      <OTim gt={q} doi={datQ} goiY="Tìm mã hóa đơn, tên khách" />
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="the-dt">
          <thead>
            <tr>
              <th>Chọn</th>
              <th>Phiếu thu</th>
              <th>Thời gian</th>
              <th>Khách</th>
              <th>Tài khoản</th>
              <th className="so">Còn chờ</th>
            </tr>
          </thead>
          <tbody>
            {ds.map((p) => {
              const co = chon.some((c) => c.id === p.id);
              const con = p.so_tien - p.da_ve;
              return (
                <tr key={p.id}>
                  <td data-ten="Chọn">
                    <Tich ten={p.ma_chung_tu ?? p.ma} co={co} doi={(c) => datChon(c ? [...chon, p] : chon.filter((x) => x.id !== p.id))} />
                  </td>
                  <td data-ten="Phiếu thu">
                    <NoiQuy id={p.id} ma={p.ma} />
                  </td>
                  <td data-ten="Thời gian">{gio(p.thoi_gian)}</td>
                  <td data-ten="Khách">{p.khach || 'Khách lẻ'}</td>
                  <td data-ten="Tài khoản">{p.tai_khoan}</td>
                  <td className="so" data-ten="Còn chờ">
                    {vnd(con)} {con === v.con && the(['Đúng số tiền', 'xanh'])}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Cuon>
      {data && !ds.length && <p className="trong-rong">Không có khoản chuyển khoản nào đang chờ tiền</p>}
      {chon.length > 0 && (
        <p className={lech ? 'loi' : 'duong'} role="status">
          {lech > 0
            ? `Tiền về nhiều hơn ${vnd(lech)} đ. Phần thừa vẫn nằm lại trong danh sách để bạn xử lý.`
            : lech < 0
              ? `Tiền về còn thiếu ${vnd(-lech)} đ. Hóa đơn vẫn nằm trong mục Chưa thấy tiền.`
              : 'Vừa đủ tiền.'}
        </p>
      )}
    </Hop>
  );
}

interface CauHinh {
  kenh: 'tat' | 'tay' | 'sms';
  nguoi_gui: string[];
  khong_theo_doi: string[];
  cho_phut: number;
  bat_tu: string | null;
  goi_cuoi: string | null;
  loi_doc: '' | 'thieu_quyen' | 'loi';
  co_khoa: boolean;
  tin_cuoi: string | null;
}
function CaiDat() {
  const { data, loi, lai } = useTai<CauHinh>('/api/tien-ve/cau-hinh');
  const tk = useDanhMuc<TaiKhoanQuy[]>('/api/tai-khoan-quy?tat_ca=1')?.filter((t) => t.loai === 'ngan_hang' && t.hoat_dong) ?? [];
  const [b, dat] = useState<CauHinh | null>(null);
  const [ten, datTen] = useState('');
  const [khoa, datKhoa] = useState('');
  const [hoi, datHoi] = useState(false);
  const l = useLenh();
  useEffect(() => {
    if (!data) return;
    dat(data);
    datTen(data.nguoi_gui.join(', '));
  }, [data]);
  if (loi) return <p className="loi">{loi}</p>;
  if (!b) return <p className="trong-rong">Đang tải</p>;
  const taoKhoa = async () => (datKhoa((await gui<{ khoa: string }>('/api/tien-ve/cau-hinh/khoa')).khoa), dat({ ...b, co_khoa: true }));
  const luu = async () => {
    const nguoi_gui = ten
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    await sua('/api/tien-ve/cau-hinh', { kenh: b.kenh, nguoi_gui, khong_theo_doi: b.khong_theo_doi, cho_phut: b.cho_phut });
    bao('Đã lưu cài đặt');
    lai();
    daDoi();
  };
  const thieuSo = tk.filter((t) => !t.so_tai_khoan);
  return (
    <>
      <section className="khoi cot">
        <h2>Nhận tin báo tiền về</h2>
        <O ten="Cách nhận tin">
          <select value={b.kenh} onChange={(e) => dat({ ...b, kenh: e.target.value as CauHinh['kenh'] })}>
            <option value="tat">Tắt, không theo dõi</option>
            <option value="sms">Tự đọc tin nhắn ngân hàng trên máy chủ</option>
            <option value="tay">Dán tin nhắn bằng tay</option>
          </select>
        </O>
        {b.kenh === 'sms' && (
          <>
            <p className="mo">
              iPhone chuyển tin nhắn sang máy Mac mini, một chương trình nhỏ trên máy đó đọc tin của ngân hàng rồi đưa vào đây. Chương trình bỏ qua
              mọi tin có mã xác nhận.
            </p>
            <O ten="Tên ngân hàng gửi tin" bat>
              <input value={ten} maxLength={200} placeholder="Ví dụ: Vietcombank" onChange={(e) => datTen(e.target.value)} />
            </O>
            <p className="mo">Gõ đúng tên hiện ở đầu tin nhắn ngân hàng trên điện thoại. Nhiều ngân hàng thì cách nhau bằng dấu phẩy.</p>
            <div className="hang-nut">
              <button type="button" className="nut" disabled={l.dang} onClick={() => (b.co_khoa ? datHoi(true) : void l.chay(taoKhoa))}>
                {b.co_khoa ? 'Tạo khóa kết nối mới' : 'Tạo khóa kết nối'}
              </button>
              <span className="mo">{b.co_khoa ? 'Đã có khóa' : 'Chưa có khóa'}</span>
            </div>
            {b.goi_cuoi && (
              <p className={b.loi_doc ? 'loi' : 'duong'}>
                {b.loi_doc === 'thieu_quyen'
                  ? 'Chương trình trên máy chủ chưa được cấp quyền đọc Tin nhắn. Bật ở Cài đặt hệ thống, Quyền riêng tư và bảo mật, Toàn quyền truy cập ổ đĩa'
                  : b.loi_doc
                    ? 'Chương trình trên máy chủ đang gặp lỗi khi đọc Tin nhắn'
                    : 'Chương trình trên máy chủ đang chạy'}
                , lần cuối {gio(b.goi_cuoi)}. {b.tin_cuoi ? `Tin ngân hàng gần nhất: ${gio(b.tin_cuoi)}.` : 'Chưa nhận tin ngân hàng nào.'}
              </p>
            )}
          </>
        )}
        {b.kenh !== 'tat' && (
          <>
            <O ten="Quá bao nhiêu phút chưa thấy tiền thì cảnh báo">
              <OSo gt={b.cho_phut} toiDa={1440} doi={(cho_phut) => dat({ ...b, cho_phut })} />
            </O>
            <div>
              <b>Tài khoản có tin báo tiền về</b>
              <p className="mo">Bỏ chọn tài khoản không nhận được tin nhắn, để app không cảnh báo nhầm.</p>
              {tk.map((t) => (
                <Tich
                  key={t.id}
                  ten={`${t.ten} ${t.so_tai_khoan || '(chưa có số tài khoản)'}`}
                  co={!b.khong_theo_doi.includes(t.id)}
                  doi={(c) => dat({ ...b, khong_theo_doi: c ? b.khong_theo_doi.filter((x) => x !== t.id) : [...b.khong_theo_doi, t.id] })}
                />
              ))}
            </div>
            {thieuSo.length > 0 && (
              <p className="loi">
                {thieuSo.map((t) => t.ten).join(', ')} chưa có số tài khoản nên app không tự khớp được.{' '}
                <Link to="/thiet-lap/tai-khoan">Nhập số tài khoản</Link>
              </p>
            )}
          </>
        )}
        <div>
          <button type="button" className="nut chinh" disabled={l.dang} onClick={() => l.chay(luu)}>
            Lưu cài đặt
          </button>
        </div>
      </section>
      {hoi && (
        <XacNhan
          cau="Tạo khóa mới thì khóa cũ hết dùng. Bạn phải cài lại chương trình đọc tin trên máy chủ bằng khóa mới. Tạo khóa mới?"
          nut="Tạo khóa mới"
          dong={() => datHoi(false)}
          lam={taoKhoa}
        />
      )}
      {khoa && (
        <Hop
          ten="Khóa kết nối"
          dong={() => datKhoa('')}
          duoi={
            <>
              <button type="button" className="nut" onClick={() => void navigator.clipboard?.writeText(khoa).then(() => bao('Đã chép khóa'))}>
                Chép khóa
              </button>
              <button type="button" className="nut chinh" onClick={() => datKhoa('')}>
                Tôi đã dán xong
              </button>
            </>
          }
        >
          <p>Khóa này chỉ hiện một lần. Bấm Chép khóa, rồi dán vào chương trình cài đặt đang mở trên Mac mini. Đừng gửi khóa cho ai.</p>
          <p style={{ overflowWrap: 'anywhere' }}>
            <code>{khoa}</code>
          </p>
        </Hop>
      )}
    </>
  );
}
