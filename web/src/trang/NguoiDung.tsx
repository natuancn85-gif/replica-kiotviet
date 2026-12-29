import { Copy, Pencil, Plus } from 'lucide-react';
import { useContext, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { MOI_QUYEN, QUYEN, type Quyen } from '../../../shared/quyen.ts';
import { boDau } from '../../../shared/tinh.ts';
import { bo, gio, goi, gui, layChiNhanh, sua, useDanhMuc, useTai } from '../api.ts';
import { useGiuTrang } from '../giu-trang.tsx';
import { bao, Cuon, Hop, O, OTim, Tich, ToiCtx, the, useCo, useLenh, useToi, viSaoMo, XacNhan } from '../ui.tsx';
import { LinkNoi, NoiDoiTac, NoiNguoi } from './Noi.tsx';

const THU = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
/** Thứ hai đứng đầu, như lịch ở nhà. */
const TUAN = [1, 2, 3, 4, 5, 6, 0];
const NHOM_QUYEN = [...new Set(Object.values(QUYEN).map(([n]) => n))];
const cua = (n: string) => (Object.entries(QUYEN) as [Quyen, readonly [string, string]][]).filter(([, [g]]) => g === n);
type Cn = { id: string; vai_tro: string | null };
type GioVao = Record<string, [string, string]>;
interface VaiTroDong {
  ma: string;
  ten: string;
  quyen: Quyen[];
  so_nguoi: number;
}
interface ChiNhanh {
  id: string;
  ten: string;
  hoat_dong: boolean;
}
/** Người đang mở trong form; thêm mới hoặc sao chép thì chưa có id. */
interface NguoiSua {
  id?: string;
  ten: string;
  ten_dang_nhap: string;
  vai_tro: string;
  chi_nhanh: Cn[];
  hoat_dong: boolean;
  sdt: string;
  email: string;
  quyen_them: Quyen[];
  quyen_bot: Quyen[];
  gio_vao: GioVao | null;
}
interface NguoiDungDong extends NguoiSua {
  id: string;
  ten_vai_tro: string;
  ma2_bat: boolean;
  co_pin: boolean;
  lan_cuoi: string | null;
  /** Hồ sơ nhân viên gắn với tài khoản này. `o_day`: người đó làm ở chi nhánh đang xem, nên mở được hồ sơ. */
  ho_so: { id: string; ma: string; ten: string; o_day: boolean } | null;
}
interface MaDatLai {
  ten_dang_nhap: string;
  ma: string;
  phut: number;
}

export function NguoiDung() {
  return <DanhSach key={useLocation().key} />;
}
function DanhSach() {
  const toi = useToi();
  const { data, loi, lai } = useTai<NguoiDungDong[]>('/api/nguoi-dung');
  const vt = useTai<VaiTroDong[]>('/api/vai-tro').data;
  const cn = useDanhMuc<ChiNhanh[]>('/api/chi-nhanh');
  const [sua1, dat] = useState<NguoiSua | null>(null);
  const [xoa, datXoa] = useState<NguoiDungDong | null>(null);
  const [ts] = useSearchParams();
  const [q, datQ] = useState(ts.get('q') ?? '');
  const [loc, datLoc] = useState(ts.get('vai_tro') ?? '');
  const [noi, datNoi] = useState(ts.get('chi_nhanh') ?? '');
  const [ma, datMa] = useState<MaDatLai | null>(null);
  const [bo2, datBo2] = useState<NguoiDungDong | null>(null);
  const l = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  const tenVt = (ma: string) => vt?.find((v) => v.ma === ma)?.ten;
  const ds = data?.filter(
    (n) =>
      boDau(`${n.ten} ${n.ten_dang_nhap} ${n.sdt}`).includes(boDau(q)) &&
      (!loc || (loc === 'khoa' ? !n.hoat_dong : n.vai_tro === loc || n.chi_nhanh.some((k) => k.vai_tro === loc))) &&
      // Chọn một chi nhánh là hỏi ai đang vào được chi nhánh đó, nên không kể tài khoản đã khóa, trừ khi đang tìm đúng những tài khoản khóa.
      (!noi || ((n.hoat_dong || loc === 'khoa') && (n.vai_tro === 'chu' || n.chi_nhanh.some((k) => k.id === noi)))),
  );
  return (
    <section className="khoi cot">
      <h2 style={{ margin: 0 }}>Người dùng</h2>
      <p className="mo" style={{ margin: 0 }}>
        Mỗi nhân viên nên có tài khoản riêng để biết ai đã làm gì. Một người có thể giữ vai trò khác nhau ở từng chi nhánh.
      </p>
      <div className="hang-nut">
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, số điện thoại" />
        <select aria-label="Lọc theo vai trò" style={{ width: 'auto' }} value={loc} onChange={(e) => datLoc(e.target.value)}>
          <option value="">Mọi vai trò</option>
          {vt?.map((v) => (
            <option key={v.ma} value={v.ma}>
              {v.ten}
            </option>
          ))}
          <option value="khoa">Đã khóa</option>
        </select>
        {(cn?.length ?? 0) > 1 && (
          <select aria-label="Lọc theo chi nhánh" style={{ width: 'auto' }} value={noi} onChange={(e) => datNoi(e.target.value)}>
            <option value="">Mọi chi nhánh</option>
            {cn?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="nut chinh day"
          onClick={() =>
            dat({
              ten: '',
              ten_dang_nhap: '',
              vai_tro: 'thu_ngan',
              chi_nhanh: [],
              hoat_dong: true,
              sdt: '',
              email: '',
              quyen_them: [],
              quyen_bot: [],
              gio_vao: null,
            })
          }
        >
          <Plus size={16} />
          Thêm người dùng
        </button>
      </div>
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Tên</th>
              <th>Tên đăng nhập</th>
              <th>Vai trò chung</th>
              <th>Chi nhánh</th>
              <th>Dùng gần nhất</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {ds?.map((n) => (
              <tr key={n.id}>
                <td data-ten="Tên">
                  <b>
                    <NoiNguoi ten={n.ten} />
                  </b>
                  {n.sdt && <div className="mo nho">{n.sdt}</div>}
                </td>
                <td data-ten="Tên đăng nhập">
                  {n.ten_dang_nhap}
                  {toi.thiet_lap.dung_nhan_vien && (
                    <div className="mo nho">
                      {!n.ho_so && 'Chưa gắn hồ sơ nhân viên'}
                      {n.ho_so &&
                        (n.ho_so.o_day ? (
                          <NoiDoiTac loai="nhan_vien" ma={n.ho_so.ma} ten={`Hồ sơ ${n.ho_so.ma}`} />
                        ) : (
                          `Hồ sơ ${n.ho_so.ma}, ở chi nhánh khác`
                        ))}
                    </div>
                  )}
                </td>
                <td data-ten="Vai trò chung">
                  <LinkNoi toi="/thiet-lap/vai-tro">{n.ten_vai_tro}</LinkNoi>
                  {(n.quyen_them.length > 0 || n.quyen_bot.length > 0) && (
                    <div className="mo nho">
                      Thêm {n.quyen_them.length}, bớt {n.quyen_bot.length} quyền riêng
                    </div>
                  )}
                </td>
                <td data-ten="Chi nhánh">
                  {n.vai_tro === 'chu'
                    ? 'Tất cả'
                    : n.chi_nhanh.map((k) => (
                        <div key={k.id}>
                          {cn?.find((c) => c.id === k.id)?.ten}
                          {k.vai_tro && <span className="mo nho"> ({tenVt(k.vai_tro)})</span>}
                        </div>
                      ))}
                </td>
                <td data-ten="Dùng gần nhất">
                  {gio(n.lan_cuoi) || <span className="mo">Chưa dùng</span>}
                  {toi.vai_tro === 'chu' && n.lan_cuoi && (
                    <div className="nho">
                      <LinkNoi toi={`/thiet-lap/an-ninh?q=${encodeURIComponent(n.ten)}`}>Máy đang dùng</LinkNoi>
                    </div>
                  )}
                </td>
                <td data-ten="Trạng thái">
                  {the(n.hoat_dong ? ['Đang dùng', 'xanh'] : ['Đã khóa', 'do'])}
                  {n.gio_vao && <div className="mo nho">Giới hạn giờ vào</div>}
                </td>
                <td className="ca-dong">
                  <span className="hang-nut mot-hang">
                    <button type="button" className="nut" onClick={() => dat(n)}>
                      <Pencil size={16} />
                      Sửa
                    </button>
                    <button
                      type="button"
                      className="nut"
                      aria-label={`Sao chép ${n.ten}`}
                      onClick={() => dat({ ...n, id: undefined, ten: '', ten_dang_nhap: '', sdt: '', email: '', hoat_dong: true })}
                    >
                      <Copy size={16} />
                    </button>
                    {n.id !== toi.id && n.hoat_dong && (
                      <button
                        type="button"
                        className="nut"
                        disabled={l.dang}
                        onClick={() => l.chay(async () => datMa(await gui<MaDatLai>(`/api/nguoi-dung/${n.id}/ma-dat-lai`)))}
                      >
                        Đặt lại mật khẩu
                      </button>
                    )}
                    {n.id !== toi.id && n.ma2_bat && (
                      <button type="button" className="nut" onClick={() => datBo2(n)}>
                        Tắt hai bước
                      </button>
                    )}
                    {n.id !== toi.id && (
                      <button type="button" className="nut nguy" onClick={() => datXoa(n)}>
                        Xóa
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {ds?.length === 0 && <div className="trong-rong">Không có người dùng nào khớp</div>}
      </Cuon>
      {sua1 && vt && cn && <FormNguoi cu={sua1} vt={vt} cn={cn.filter((c) => c.hoat_dong)} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {ma && (
        <Hop ten="Mã đặt lại mật khẩu" dong={() => datMa(null)}>
          <p>
            Đưa mã này cho người dùng tài khoản <b>{ma.ten_dang_nhap}</b>. Mã dùng một lần, trong {ma.phut} phút.
          </p>
          <p className="ma-lon">{ma.ma}</p>
          <p className="mo">Ở trang đăng nhập, họ bấm Quên mật khẩu, bấm Tôi đã có mã, rồi gõ mã và mật khẩu mới.</p>
        </Hop>
      )}
      {bo2 && (
        <XacNhan
          cau={`Tắt xác thực hai bước của ${bo2.ten}? Chỉ làm khi người này mất điện thoại và bạn chắc chắn đang nói chuyện với đúng người.`}
          nut="Tắt hai bước"
          dong={() => datBo2(null)}
          lam={async () => (await gui(`/api/nguoi-dung/${bo2.id}/bo-ma2`), bao('Đã tắt xác thực hai bước'), lai())}
        />
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa người dùng ${xoa.ten}? Người đã dùng phần mềm thì không xóa được, chỉ khóa đăng nhập được.`}
          nut="Xóa người dùng"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nguoi-dung/${xoa.id}`), bao('Đã xóa người dùng'), lai())}
        />
      )}
    </section>
  );
}

function FormNguoi({ cu, vt, cn, dong, xong }: { cu: NguoiSua; vt: VaiTroDong[]; cn: ChiNhanh[]; dong: () => void; xong: () => void }) {
  const toi = useToi();
  const co = useCo();
  const { lai: napToi } = useContext(ToiCtx);
  const [b, dat] = useState({
    ten: cu.ten,
    ten_dang_nhap: cu.ten_dang_nhap,
    vai_tro: cu.vai_tro,
    // Người mới thì chọn sẵn chi nhánh đang đứng. Tính lúc hộp mở ra: bấm Thêm khi danh sách chi nhánh chưa về thì lúc bấm chưa biết chọn gì.
    chi_nhanh: cu.id || cu.chi_nhanh.length ? cu.chi_nhanh : cn.filter((c) => c.id === layChiNhanh()).map((c): Cn => ({ id: c.id, vai_tro: null })),
    hoat_dong: cu.hoat_dong,
    mat_khau: '',
    sdt: cu.sdt,
    email: cu.email,
    quyen_them: cu.quyen_them,
    quyen_bot: cu.quyen_bot,
    gio_vao: cu.gio_vao,
    tao_nhan_vien: !cu.id,
  });
  const l = useLenh();
  const laChu = b.vai_tro === 'chu';
  const mkDuoc = b.mat_khau.length >= 10 || (!!toi.che_do_thu && b.mat_khau === '123456');
  const hoac = toi.che_do_thu ? ', hoặc 123456 trong lúc thử' : '';
  const san = vt.find((v) => v.ma === b.vai_tro)?.quyen ?? [];
  const coQ = (q: Quyen) => !b.quyen_bot.includes(q) && (san.includes(q) || b.quyen_them.includes(q));
  const doiQ = (q: Quyen, v: boolean) =>
    dat({
      ...b,
      quyen_them: v && !san.includes(q) ? [...b.quyen_them, q] : b.quyen_them.filter((x) => x !== q),
      quyen_bot: !v && san.includes(q) ? [...b.quyen_bot, q] : b.quyen_bot.filter((x) => x !== q),
    });
  const chu = (k: 'ten' | 'ten_dang_nhap' | 'sdt' | 'email', ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={b[k]} autoComplete="off" onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  const ngayMo = TUAN.filter((t) => b.gio_vao?.[t]);
  const ngayDau = ngayMo[0];
  const suaCn = (id: string, o: Partial<Cn>) => dat({ ...b, chi_nhanh: b.chi_nhanh.map((k) => (k.id === id ? { ...k, ...o } : k)) });
  return (
    <Hop
      rong
      ten={cu.id ? `Sửa ${cu.ten}` : 'Thêm người dùng'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ten.trim() || !b.ten_dang_nhap.trim() || (!cu.id && !mkDuoc) || (!laChu && !b.chi_nhanh.length)}
          data-thieu={viSaoMo(
            !cu.id && !!b.mat_khau && !mkDuoc && 'Mật khẩu phải từ 10 ký tự',
            !laChu && !b.chi_nhanh.length && 'Chọn ít nhất một chi nhánh',
          )}
          onClick={() =>
            l.chay(async () => {
              await goi(cu.id ? 'PUT' : 'POST', `/api/nguoi-dung${cu.id ? `/${cu.id}` : ''}`, { ...b, mat_khau: b.mat_khau || null });
              if (cu.id === toi.id) await napToi();
              bao('Đã lưu người dùng');
              xong();
            })
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        {chu('ten', 'Tên người dùng', true)}
        {chu('ten_dang_nhap', 'Tên đăng nhập', true)}
        {cu.id !== toi.id && (
          <O ten={cu.id ? `Mật khẩu mới, từ 10 ký tự${hoac}. Để trống nếu giữ nguyên` : `Mật khẩu, từ 10 ký tự${hoac}`} bat={!cu.id}>
            <input type="password" autoComplete="new-password" value={b.mat_khau} onChange={(e) => dat({ ...b, mat_khau: e.target.value })} />
          </O>
        )}
        <O ten="Vai trò chung">
          <select
            value={b.vai_tro}
            disabled={cu.id === toi.id}
            onChange={(e) => dat({ ...b, vai_tro: e.target.value, quyen_them: [], quyen_bot: [] })}
          >
            {vt.map((v) => (
              <option key={v.ma} value={v.ma}>
                {v.ten}
              </option>
            ))}
          </select>
        </O>
        {chu('sdt', 'Điện thoại')}
        {chu('email', 'Email')}
      </div>
      {!laChu && (
        <fieldset disabled={cu.id === toi.id} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          {cu.id === toi.id && <p className="mo">Chi nhánh, quyền và giờ vào của chính bạn do người khác đặt.</p>}
          <fieldset className="o-nhom">
            <legend>Chi nhánh làm việc</legend>
            <div className="cot" style={{ gap: 8 }}>
              {!cn.some((c) => b.chi_nhanh.some((k) => k.id === c.id)) && (
                <p className="loi" style={{ margin: 0 }}>
                  Chưa chọn chi nhánh nào
                </p>
              )}
              {cn.map((c) => {
                const k = b.chi_nhanh.find((x) => x.id === c.id);
                return (
                  <div key={c.id} className="hang-nut">
                    <span style={{ flex: '1 1 180px' }}>
                      <Tich
                        ten={c.ten}
                        co={!!k}
                        doi={(v) =>
                          dat({ ...b, chi_nhanh: v ? [...b.chi_nhanh, { id: c.id, vai_tro: null }] : b.chi_nhanh.filter((x) => x.id !== c.id) })
                        }
                      />
                    </span>
                    {k && (
                      <select
                        aria-label={`Vai trò ở ${c.ten}`}
                        style={{ flex: '1 1 180px', width: 'auto' }}
                        value={k.vai_tro ?? ''}
                        onChange={(e) => suaCn(c.id, { vai_tro: e.target.value || null })}
                      >
                        <option value="">Theo vai trò chung</option>
                        {vt
                          .filter((v) => v.ma !== 'chu')
                          .map((v) => (
                            <option key={v.ma} value={v.ma}>
                              {v.ten}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <details className="o-nhom">
            <summary>
              Quyền riêng của người này
              {(b.quyen_them.length > 0 || b.quyen_bot.length > 0) && `: thêm ${b.quyen_them.length}, bớt ${b.quyen_bot.length}`}
            </summary>
            <p className="mo">Dấu tích có sẵn là quyền của vai trò chung. Đổi dấu nào thì chỉ người này thay đổi, ở mọi chi nhánh.</p>
            <div className="luoi2">
              {NHOM_QUYEN.map((n) => (
                <div key={n} className="cot" style={{ gap: 6, alignContent: 'start' }}>
                  <b>{n}</b>
                  {cua(n).map(([q, [, ten]]) => (
                    <Tich
                      key={q}
                      ten={
                        <>
                          {ten}
                          {b.quyen_them.includes(q) && <span className="the xanh"> thêm</span>}
                          {b.quyen_bot.includes(q) && <span className="the do"> bớt</span>}
                        </>
                      }
                      co={coQ(q)}
                      khoa={!co(q) && !coQ(q)}
                      doi={(v) => doiQ(q, v)}
                    />
                  ))}
                </div>
              ))}
            </div>
          </details>
          <fieldset className="o-nhom">
            <legend>Giờ được đăng nhập</legend>
            <Tich
              ten="Chỉ cho vào phần mềm trong khung giờ đặt trước"
              co={!!b.gio_vao}
              doi={(v) =>
                dat({
                  ...b,
                  gio_vao: v ? Object.fromEntries([1, 2, 3, 4, 5, 6].map((t): [number, [string, string]] => [t, ['07:00', '18:00']])) : null,
                })
              }
            />
            {b.gio_vao && (
              <div className="cot" style={{ gap: 8, marginTop: 8 }}>
                {TUAN.map((t) => {
                  const g = b.gio_vao![t];
                  const dat1 = (v: [string, string] | undefined) =>
                    dat({
                      ...b,
                      gio_vao: Object.fromEntries(Object.entries({ ...b.gio_vao, [t]: v }).filter(([, x]) => x)) as GioVao,
                    });
                  return (
                    <div key={t} className="hang-nut">
                      <span style={{ width: 130 }}>
                        <Tich ten={THU[t]} co={!!g} doi={(v) => dat1(v ? ['07:00', '18:00'] : undefined)} />
                      </span>
                      {g ? (
                        <>
                          <input
                            type="time"
                            style={{ width: 'auto' }}
                            aria-label={`${THU[t]} từ`}
                            value={g[0]}
                            onChange={(e) => dat1([e.target.value, g[1]])}
                          />{' '}
                          đến{' '}
                          <input
                            type="time"
                            style={{ width: 'auto' }}
                            aria-label={`${THU[t]} đến`}
                            value={g[1]}
                            onChange={(e) => dat1([g[0], e.target.value])}
                          />
                          {t === ngayDau && ngayMo.length > 1 && (
                            <button
                              type="button"
                              className="nut dai"
                              disabled={!g[0] || !g[1]}
                              onClick={() => dat({ ...b, gio_vao: Object.fromEntries(ngayMo.map((n) => [n, [...g]])) as GioVao })}
                            >
                              Áp dụng giờ này cho mọi ngày có đánh dấu
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="mo">Không cho vào</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>
        </fieldset>
      )}
      {cu.id ? (
        <Tich ten="Được đăng nhập" co={b.hoat_dong} khoa={cu.id === toi.id} doi={(v) => dat({ ...b, hoat_dong: v })} />
      ) : (
        <Tich ten="Tạo luôn hồ sơ nhân viên để chấm công và tính lương" co={b.tao_nhan_vien} doi={(v) => dat({ ...b, tao_nhan_vien: v })} />
      )}
    </Hop>
  );
}

export function VaiTro() {
  const toi = useToi();
  const { data, loi, lai } = useTai<VaiTroDong[]>('/api/vai-tro');
  const [doi, datDoi] = useState<Record<string, Quyen[]>>({});
  const [hop, datHop] = useState<{ ma?: string; ten: string; tu: string } | null>(null);
  const [xoa, datXoa] = useState<VaiTroDong | null>(null);
  const l = useLenh();
  const q = (v: VaiTroDong) => doi[v.ma] ?? v.quyen;
  const lech = (v: VaiTroDong) => MOI_QUYEN.filter((k) => q(v).includes(k) !== v.quyen.includes(k)).length;
  const sua2 = data?.filter((v) => lech(v)) ?? [];
  const giu = useGiuTrang(sua2.length > 0, 'Quyền vừa đánh dấu chưa được lưu. Rời trang này thì các thay đổi đó mất.');
  if (loi) return <p className="loi">{loi}</p>;
  const khoa = toi.vai_tro !== 'chu';
  const san = ['chu', 'quan_ly', 'thu_ngan', 'kho', 'ke_toan'];
  return (
    <section className="khoi cot">
      <h2 style={{ margin: 0 }}>Vai trò và phân quyền</h2>
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          {khoa ? 'Chỉ chủ cửa hàng sửa được phần này.' : 'Đánh dấu việc mỗi vai trò được làm, rồi bấm Lưu quyền.'}
        </p>
        {!khoa && (
          <button type="button" className="nut chinh day" onClick={() => datHop({ ten: '', tu: 'thu_ngan' })}>
            <Plus size={16} />
            Thêm vai trò
          </button>
        )}
      </div>
      {!khoa && (
        <Cuon>
          <table>
            <thead>
              <tr>
                <th>Vai trò</th>
                <th className="so">Số người</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {data?.map((v) => (
                <tr key={v.ma}>
                  <td>
                    <b>{v.ten}</b>
                  </td>
                  <td className="so">{v.so_nguoi ? <LinkNoi toi={`/thiet-lap/nguoi-dung?vai_tro=${v.ma}`}>{v.so_nguoi}</LinkNoi> : 0}</td>
                  <td>
                    <span className="hang-nut">
                      <button type="button" className="nut" onClick={() => datHop({ ma: v.ma, ten: v.ten, tu: '' })}>
                        Đổi tên
                      </button>
                      {v.ma !== 'chu' && (
                        <button type="button" className="nut" onClick={() => datHop({ ten: `${v.ten} (bản sao)`, tu: v.ma })}>
                          Sao chép
                        </button>
                      )}
                      {!san.includes(v.ma) && (
                        <button type="button" className="nut nguy" onClick={() => datXoa(v)}>
                          Xóa
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Việc được làm</th>
              {data?.map((v) => (
                <th key={v.ma} style={{ textAlign: 'center' }}>
                  {v.ten}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NHOM_QUYEN.flatMap((n) => [
              <tr key={n} className="tong">
                <td colSpan={1 + (data?.length ?? 0)}>{n}</td>
              </tr>,
              ...cua(n).map(([k, [, ten]]) => (
                <tr key={k}>
                  <td>{ten}</td>
                  {data?.map((v) => (
                    <td key={v.ma} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        aria-label={`${v.ten}: ${ten}`}
                        disabled={khoa || v.ma === 'chu'}
                        checked={v.ma === 'chu' || q(v).includes(k)}
                        onChange={(e) => datDoi({ ...doi, [v.ma]: e.target.checked ? [...q(v), k] : q(v).filter((x) => x !== k) })}
                      />
                    </td>
                  ))}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </Cuon>
      {!khoa && (
        <div className="thanh-luu">
          {sua2.length > 0 && (
            <>
              <span role="status">
                {sua2.reduce((a, v) => a + lech(v), 0)} thay đổi chưa lưu ở vai trò {sua2.map((v) => v.ten).join(', ')}
              </span>
              <button type="button" className="nut" disabled={l.dang} onClick={() => datDoi({})}>
                Bỏ thay đổi
              </button>
            </>
          )}
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang || !sua2.length}
            data-thieu={viSaoMo(!sua2.length && 'Chưa đổi quyền nào nên chưa có gì để lưu')}
            onClick={() =>
              l.chay(async () => {
                for (const v of sua2) await sua(`/api/vai-tro/${v.ma}`, { quyen: q(v) });
                datDoi({});
                lai();
                bao('Đã lưu quyền');
              })
            }
          >
            Lưu quyền
          </button>
        </div>
      )}
      {giu}
      {hop && (
        <Hop
          ten={hop.ma ? 'Đổi tên vai trò' : 'Thêm vai trò'}
          dong={() => datHop(null)}
          duoi={
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !hop.ten.trim()}
              onClick={() =>
                l.chay(
                  async () => (
                    await (hop.ma ? sua(`/api/vai-tro/${hop.ma}`, { ten: hop.ten }) : gui('/api/vai-tro', { ten: hop.ten, tu: hop.tu || null })),
                    datHop(null),
                    lai(),
                    bao('Đã lưu vai trò')
                  ),
                )
              }
            >
              Lưu
            </button>
          }
        >
          <O ten="Tên vai trò" bat>
            <input value={hop.ten} onChange={(e) => datHop({ ...hop, ten: e.target.value })} />
          </O>
          {!hop.ma && (
            <O ten="Lấy sẵn quyền từ">
              <select value={hop.tu} onChange={(e) => datHop({ ...hop, tu: e.target.value })}>
                <option value="">Không, tự đánh dấu từ đầu</option>
                {data
                  ?.filter((v) => v.ma !== 'chu')
                  .map((v) => (
                    <option key={v.ma} value={v.ma}>
                      {v.ten}
                    </option>
                  ))}
              </select>
            </O>
          )}
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa vai trò ${xoa.ten}?`}
          nut="Xóa vai trò"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/vai-tro/${xoa.ma}`), bao('Đã xóa vai trò'), lai())}
        />
      )}
    </section>
  );
}
