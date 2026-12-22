import type { Hono } from 'hono';
import { z } from 'zod';
import {
  type BanCua,
  type BangHoaHong,
  type CaTruc,
  type KetQuaLuong,
  type LanCham,
  type MucLuong,
  tinhCong,
  tinhHoaHong,
  tinhLuong,
} from '../../shared/cong.ts';
import { suKien } from '../an-ninh.ts';
import { zTien } from '../chung-tu.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, docThietLap, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { conUng, ghiQuy, layMa } from '../so-cai.ts';
import { body, zId } from './chung.ts';

const zThang = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng chưa đúng')
  .transform((s) => `${s}-01`);
const zPt = z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat');
const zGio = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Giờ chưa đúng')
  .transform((s) => s.slice(0, 5));
const chu = z.string().trim().max(300).default('');
const VN = `at time zone 'Asia/Ho_Chi_Minh'`;
const thangVN = (t: string) => `${t.slice(5, 7)}/${t.slice(0, 4)}`;
const ngayVN = (d: string) => d.split('-').reverse().join('/');

const zNv = z.object({
  ma: z.string().trim().max(40).default(''),
  ten: z.string().trim().min(1, 'Chưa nhập tên nhân viên').max(200),
  sdt: z.string().trim().max(20).default(''),
  email: chu,
  phong_ban: chu,
  chuc_danh: chu,
  ghi_chu: chu,
  ngay_vao: z.iso.date().nullish(),
  chi_nhanh_id: zId,
  chi_nhanh: z.array(zId).default([]),
  nguoi_dung_id: zId.nullish(),
  hoat_dong: z.boolean().default(true),
});
const tenKhoan = z.string().trim().min(1, 'Tên khoản đang trống').max(100);
const zMuc = z.object({
  loai_luong: z.enum(['cong', 'gio', 'ca', 'thang']).default('cong'),
  muc_luong: zTien,
  he_so_them: z.number().int().min(0).max(500).default(150),
  hoa_hong: z.coerce.number().min(0).max(100).default(0),
  bang_hoa_hong_id: zId.nullish(),
  phu_cap: z
    .array(z.object({ ten: tenKhoan, kieu: z.enum(['thang', 'cong']), so: zTien }))
    .max(20)
    .default([]),
  giam_tru: z
    .array(z.object({ ten: tenKhoan, kieu: z.enum(['thang', 'lan_muon', 'phut_muon']), so: zTien }))
    .max(20)
    .default([]),
  thuong_muc: z
    .array(z.object({ tu: zTien.min(1, 'Mức doanh thu phải lớn hơn 0'), thuong: zTien }))
    .max(20)
    .default([]),
});

/** Dòng của bảng nhan_vien. */
interface BangNhanVien extends MucLuong {
  id: string;
  ma: string;
  ten: string;
  sdt: string;
  email: string;
  phong_ban: string;
  chuc_danh: string;
  ngay_vao: Date | null;
  chi_nhanh_id: string;
  nguoi_dung_id: string | null;
  hoat_dong: boolean;
  ghi_chu: string;
  bang_hoa_hong_id: string | null;
  tao_luc: Date;
}
interface TamTinh extends Omit<BangNhanVien, 'hoa_hong' | 'phu_cap' | 'giam_tru' | 'thuong_muc'>, KetQuaLuong {
  pt_hoa_hong: MucLuong['hoa_hong'];
  muc_phu_cap: MucLuong['phu_cap'];
  muc_giam_tru: MucLuong['giam_tru'];
  muc_thuong: MucLuong['thuong_muc'];
  doanh_thu: number;
  hoa_hong: number;
  gop: number;
  no_ung: number;
}
/** Bảng lương đã chốt, kèm tên và số đã trả. */
interface LuongChot {
  id: string;
  nhan_vien_id: string;
  ten: string;
  thuc_nhan: number;
  da_tra: number;
}

/** Lương tạm tính của mọi người làm ở chi nhánh trong tháng: công, doanh thu, tạm ứng lấy từ sổ. */
async function tamTinh(t: Tx, x: NguCanh, thang: string, chi?: string) {
  const tl = await docThietLap(t);
  const nv = await t.q<BangNhanVien>(
    `select n.* from nhan_vien n where n.hoat_dong and ($2::uuid is null or n.id = $2) and exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id and k.chi_nhanh_id = $1) order by n.ten, n.ma`,
    [x.cn, chi ?? null],
  );
  const cham = await t.q<LanCham & { nhan_vien_id: string }>(
    `select nhan_vien_id, ngay::text, loai, cong::float8 as cong, phut_lam, phut_muon, phut_som, phut_them, ca_id from cham_cong where chi_nhanh_id = $1 and ngay >= $2::date and ngay < $2::date + interval '1 month'`,
    [x.cn, thang],
  );
  const ban = await t.q<BanCua & { nguoi: string }>(
    `select v.nguoi_ban_id as nguoi, v.hang_hoa_id, h.nhom_id, sum(v.doanh_thu)::bigint as doanh_thu, sum(v.so_luong)::float8 as so_luong from v_ban_hang v left join hang_hoa h on h.id = v.hang_hoa_id
      where v.chi_nhanh_id = $1 and v.luc >= ($2::date)::timestamp ${VN} and v.luc < ($2::date + interval '1 month') ${VN} group by 1, 2, 3`,
    [x.cn, thang],
  );
  const bang = await docBang(t);
  const kq: TamTinh[] = [];
  for (const n of nv) {
    const cua = ban.filter((b) => b.nguoi === n.nguoi_dung_id);
    const doanh_thu = cua.reduce((a, b) => a + b.doanh_thu, 0);
    const l = tinhLuong(
      n,
      cham.filter((c) => c.nhan_vien_id === n.id),
      doanh_thu,
      { ...tl, noi_tra: n.chi_nhanh_id === x.cn },
    );
    const hoa_hong = tinhHoaHong(cua, bang.find((b) => b.id === n.bang_hoa_hong_id) ?? null, Number(n.hoa_hong));
    const gop = l.luong_chinh + l.lam_them + hoa_hong + l.phu_cap + l.thuong_muc - l.giam_tru;
    // Ứng nhiều hơn lương thì phần dư để tháng sau trừ tiếp.
    const no_ung = Math.max(0, await conUng(t, n.id, x.cn, thang));
    kq.push({
      ...n,
      pt_hoa_hong: n.hoa_hong,
      doanh_thu,
      ...l,
      muc_phu_cap: n.phu_cap,
      muc_giam_tru: n.giam_tru,
      muc_thuong: n.thuong_muc,
      hoa_hong,
      gop,
      no_ung,
    });
  }
  return kq;
}
const docBang = async (t: Tx) =>
  t.q<
    BangHoaHong & { id: string; ten: string; hoat_dong: boolean; so_nguoi: number }
  >(`select b.*, coalesce((select json_agg(json_build_object('nhom_id', d.nhom_id, 'hang_hoa_id', d.hang_hoa_id, 'kieu', d.kieu, 'muc', d.muc, 'ten', coalesce(n.ten, h.ten)) order by n.ten, h.ten) from bang_hoa_hong_dong d left join nhom_hang n on n.id = d.nhom_id left join hang_hoa h on h.id = d.hang_hoa_id where d.bang_id = b.id), '[]') as dong,
    (select count(*)::int from nhan_vien v where v.bang_hoa_hong_id = b.id) as so_nguoi from bang_hoa_hong b order by b.ten`);
const chotSo = (n: Pick<TamTinh, 'gop' | 'no_ung'>, thuong: number, phat: number) => {
  const truoc = n.gop + thuong - phat;
  const tam_ung = Math.min(n.no_ung, Math.max(0, truoc));
  return { thuong, phat, tam_ung, thuc_nhan: truoc - tam_ung };
};

export function routeNhanVien(app: Hono<Bien>) {
  const canNguoi = async (t: Tx, x: NguCanh, id: string) => {
    const [n] = await t.q<BangNhanVien>(
      'select n.* from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $2 where n.id = $1',
      [id, x.cn],
    );
    if (!n) throw new Loi(404, 'Người này không làm ở chi nhánh này');
    return n;
  };
  const daChot = async (t: Tx, x: NguCanh, id: string, ngay: string) =>
    (await t.q(`select 1 from bang_luong where nhan_vien_id = $1 and chi_nhanh_id = $2 and thang = date_trunc('month', $3::date)`, [id, x.cn, ngay]))
      .length > 0;
  const canCham = (x: NguCanh) => {
    if (!co(x, 'luong.xem')) can(x, 'cham_cong.sua');
  };

  // ---------------------------------------------------------------- hồ sơ
  app.get('/api/nhan-vien', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    const r = await x.db.q(
      `select n.*, n.ngay_vao::text, u.ten_dang_nhap, cn.ten as noi_tra, b.ten as bang_hoa_hong, array(select k.chi_nhanh_id::text from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id) as chi_nhanh
        from nhan_vien n left join nguoi_dung u on u.id = n.nguoi_dung_id join chi_nhanh cn on cn.id = n.chi_nhanh_id left join bang_hoa_hong b on b.id = n.bang_hoa_hong_id
       where exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id and k.chi_nhanh_id = $1) order by n.hoat_dong desc, n.ten, n.ma`,
      [x.cn],
    );
    if (co(x, 'luong.xem')) return c.json(r);
    return c.json(
      r.map(
        ({
          muc_luong: _a,
          hoa_hong: _b,
          phu_cap: _c,
          giam_tru: _d,
          thuong_muc: _e,
          he_so_them: _f,
          bang_hoa_hong: _g,
          bang_hoa_hong_id: _h,
          ...con
        }) => con,
      ),
    );
  });
  const luuNv = async (t: Tx, x: NguCanh, b: z.infer<typeof zNv>, id: string | null) => {
    const cn = [...new Set([b.chi_nhanh_id, ...b.chi_nhanh])];
    if (cn.some((i) => !x.nd.chiNhanh.some((k) => k.id === i))) throw new Loi(403, 'Không gán được chi nhánh bạn không làm việc');
    if (b.nguoi_dung_id && !(await t.q('select 1 from nguoi_dung where id = $1', [b.nguoi_dung_id])).length)
      throw new Loi(400, 'Tài khoản đăng nhập không có');
    const cu = id ? await canNguoi(t, x, id) : null;
    const taiKhoan = b.nguoi_dung_id ?? null;
    if (cu && cu.nguoi_dung_id !== taiKhoan) {
      // Doanh thu của tài khoản quyết định hoa hồng của người này.
      can(x, 'luong.xem', 'Đổi tài khoản đăng nhập của nhân viên làm thay đổi hoa hồng. Cần người có quyền xem lương');
      await suKien(t, 'doi_quyen', `${x.nd.ten} đổi tài khoản gắn với hồ sơ lương của ${cu.ten}`, { nguoi: x.nd.id, nang: true });
    }
    const v = [
      b.ma || cu?.ma || (await layMa(t, 'NV')),
      b.ten,
      b.sdt,
      b.email,
      b.phong_ban,
      b.chuc_danh,
      b.ghi_chu,
      b.ngay_vao ?? null,
      b.chi_nhanh_id,
      taiKhoan,
      b.hoat_dong,
    ];
    const nid = id
      ? (
          await t.q<{ id: string }>(
            'update nhan_vien set ma=$2, ten=$3, sdt=$4, email=$5, phong_ban=$6, chuc_danh=$7, ghi_chu=$8, ngay_vao=$9, chi_nhanh_id=$10, nguoi_dung_id=$11, hoat_dong=$12 where id=$1 returning id',
            [id, ...v],
          )
        )[0]!.id
      : (
          await t.q<{ id: string }>(
            'insert into nhan_vien (ma, ten, sdt, email, phong_ban, chuc_danh, ghi_chu, ngay_vao, chi_nhanh_id, nguoi_dung_id, hoat_dong) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id',
            v,
          )
        )[0]!.id;
    await t.q('delete from nhan_vien_chi_nhanh where nhan_vien_id = $1', [nid]);
    for (const i of cn) await t.q('insert into nhan_vien_chi_nhanh values ($1,$2)', [nid, i]);
    await nhatKy(t, x, 'nhan_vien', `${id ? 'Sửa' : 'Thêm'} nhân viên ${v[0]} ${b.ten}${b.hoat_dong ? '' : ', đã nghỉ'}`);
    return { id: nid };
  };
  app.post('/api/nhan-vien', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, zNv);
    return c.json(await motLan(x, (t) => luuNv(t, x, b, null)));
  });
  app.post('/api/nhan-vien/nhap-file', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const zO = zNv.pick({ ma: true, ten: true, sdt: true, phong_ban: true, chuc_danh: true, email: true });
    const b = await body(c, z.object({ dong: z.array(zO).min(1, 'File không có dòng nào').max(1000, 'Mỗi lần nhập tối đa 1.000 dòng') }));
    await motLan(x, async (t) => {
      for (const d of b.dong) await luuNv(t, x, zNv.parse({ ...d, chi_nhanh_id: x.cn }), null);
    });
    return c.json({ them: b.dong.length });
  });
  app.put('/api/nhan-vien/:id{[0-9a-f-]{36}}', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, zNv);
    return c.json(await motLan(x, (t) => luuNv(t, x, b, zId.parse(c.req.param('id')))));
  });
  app.delete('/api/nhan-vien/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    await motLan(x, async (t) => {
      const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
      await t.q('delete from nhan_vien where id = $1', [n.id]);
      await nhatKy(t, x, 'nhan_vien', `Xóa nhân viên ${n.ma} ${n.ten}`);
    });
    return c.json({ ok: true });
  });
  app.put('/api/nhan-vien/:id/muc', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, zMuc);
    return c.json(
      await motLan(x, async (t) => {
        const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
        await t.q(
          'update nhan_vien set loai_luong=$2, muc_luong=$3, he_so_them=$4, hoa_hong=$5, bang_hoa_hong_id=$6, phu_cap=$7::jsonb, giam_tru=$8::jsonb, thuong_muc=$9::jsonb where id = $1',
          [
            n.id,
            b.loai_luong,
            b.muc_luong,
            b.he_so_them,
            b.hoa_hong,
            b.bang_hoa_hong_id ?? null,
            JSON.stringify(b.phu_cap),
            JSON.stringify(b.giam_tru),
            JSON.stringify(b.thuong_muc),
          ],
        );
        await nhatKy(
          t,
          x,
          'luong',
          `Đặt mức lương ${n.ten}: ${tien(b.muc_luong)} một ${{ cong: 'công', gio: 'giờ', ca: 'ca', thang: 'tháng' }[b.loai_luong]}, hoa hồng ${b.bang_hoa_hong_id ? 'theo bảng' : `${b.hoa_hong}%`}`,
        );
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- bảng hoa hồng
  app.get('/api/hoa-hong', async (c) => {
    can(c.get('ctx'), 'luong.xem');
    return c.json(await docBang(c.get('ctx').db));
  });
  const luuBang = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(
      c,
      z.object({
        ten: z.string().trim().min(1, 'Chưa nhập tên bảng').max(100),
        muc_chung: z.coerce.number().min(0).max(100),
        hoat_dong: z.boolean().default(true),
        dong: z
          .array(
            z
              .object({
                nhom_id: zId.nullish(),
                hang_hoa_id: zId.nullish(),
                kieu: z.enum(['phan_tram', 'tien']),
                muc: z.coerce.number().min(0).max(1e10),
              })
              .refine((d) => !d.nhom_id !== !d.hang_hoa_id, 'Mỗi dòng chọn một nhóm hoặc một hàng')
              .refine((d) => d.kieu === 'tien' || d.muc <= 100, 'Hoa hồng nhiều nhất 100%'),
          )
          .max(2000),
      }),
    );
    if (new Set(b.dong.map((d) => d.nhom_id ?? d.hang_hoa_id)).size !== b.dong.length) throw new Loi(400, 'Có nhóm hoặc hàng bị nhập hai lần');
    return motLan(x, async (t) => {
      const [r] = id
        ? await t.q('update bang_hoa_hong set ten=$2, muc_chung=$3, hoat_dong=$4 where id=$1 returning id', [id, b.ten, b.muc_chung, b.hoat_dong])
        : await t.q('insert into bang_hoa_hong (ten, muc_chung) values ($1,$2) returning id', [b.ten, b.muc_chung]);
      if (!r) throw new Loi(404, 'Không thấy bảng hoa hồng');
      await t.q('delete from bang_hoa_hong_dong where bang_id = $1', [r.id]);
      for (const d of b.dong)
        await t.q('insert into bang_hoa_hong_dong (bang_id, nhom_id, hang_hoa_id, kieu, muc) values ($1,$2,$3,$4,$5)', [
          r.id,
          d.nhom_id ?? null,
          d.hang_hoa_id ?? null,
          d.kieu,
          d.muc,
        ]);
      await nhatKy(t, x, 'luong', `${id ? 'Sửa' : 'Thêm'} bảng hoa hồng ${b.ten}`);
      return r;
    });
  };
  app.post('/api/hoa-hong', async (c) => c.json(await luuBang(c, null)));
  app.put('/api/hoa-hong/:id', async (c) => c.json(await luuBang(c, zId.parse(c.req.param('id')))));
  app.delete('/api/hoa-hong/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const id = zId.parse(c.req.param('id'));
    return c.json(
      await motLan(x, async (t) => {
        if ((await t.q('select 1 from nhan_vien where bang_hoa_hong_id = $1 limit 1', [id])).length)
          throw vuong('Bảng này đang áp dụng cho nhân viên nên chưa xóa được');
        const [r] = await t.q('delete from bang_hoa_hong where id = $1 returning ten', [id]);
        if (!r) throw new Loi(404, 'Không thấy bảng hoa hồng');
        await nhatKy(t, x, 'luong', `Xóa bảng hoa hồng ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- ca và lịch làm
  app.get('/api/ca-truc', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    return c.json(
      await x.db.q('select * from ca_truc where chi_nhanh_id is null or chi_nhanh_id = $1 order by hoat_dong desc, bat_dau, ten', [x.cn]),
    );
  });
  const luuCa = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(
      c,
      z
        .object({
          ten: z.string().trim().min(1, 'Chưa nhập tên ca').max(60),
          bat_dau: zGio,
          ket_thuc: zGio,
          cong: z.coerce.number().positive('Số công phải lớn hơn 0').max(3),
          moi_chi_nhanh: z.boolean().default(true),
          hoat_dong: z.boolean().default(true),
        })
        .refine((v) => v.bat_dau !== v.ket_thuc, 'Giờ bắt đầu và kết thúc phải khác nhau'),
    );
    const v = [b.ten, b.bat_dau, b.ket_thuc, b.cong, b.moi_chi_nhanh ? null : x.cn, b.hoat_dong];
    return motLan(x, async (t) => {
      const [r] = id
        ? await t.q(
            'update ca_truc set ten=$2, bat_dau=$3, ket_thuc=$4, cong=$5, chi_nhanh_id=$6, hoat_dong=$7 where id=$1 and (chi_nhanh_id is null or chi_nhanh_id = $8) returning id',
            [id, ...v, x.cn],
          )
        : await t.q('insert into ca_truc (ten, bat_dau, ket_thuc, cong, chi_nhanh_id, hoat_dong) values ($1,$2,$3,$4,$5,$6) returning id', v);
      if (!r) throw new Loi(404, 'Không thấy ca này');
      await nhatKy(t, x, 'cham_cong', `${id ? 'Sửa' : 'Thêm'} ca ${b.ten} ${b.bat_dau} đến ${b.ket_thuc}`);
      return r;
    });
  };
  app.post('/api/ca-truc', async (c) => c.json(await luuCa(c, null)));
  app.put('/api/ca-truc/:id', async (c) => c.json(await luuCa(c, zId.parse(c.req.param('id')))));
  app.delete('/api/ca-truc/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('delete from ca_truc where id = $1 and (chi_nhanh_id is null or chi_nhanh_id = $2) returning ten', [
          zId.parse(c.req.param('id')),
          x.cn,
        ]);
        if (!r) throw new Loi(404, 'Không thấy ca này');
        await nhatKy(t, x, 'cham_cong', `Xóa ca ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  /** Lịch tuần kèm kết quả chấm công, để xếp lịch và chấm trên cùng một bảng. */
  app.get('/api/lich-lam', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    const [tu, den] = [z.iso.date().parse(c.req.query('tu')), z.iso.date().parse(c.req.query('den'))];
    const ts = [x.cn, tu, den];
    return c.json({
      nguoi: await x.db.q(
        'select n.id, n.ma, n.ten, n.chuc_danh from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $1 where n.hoat_dong order by n.ten, n.ma',
        [x.cn],
      ),
      lich: await x.db.q('select nhan_vien_id, ngay::text, ca_id from lich_lam where chi_nhanh_id = $1 and ngay between $2 and $3', ts),
      cham: await x.db.q('select *, ngay::text, cong::float8 as cong from cham_cong where chi_nhanh_id = $1 and ngay between $2 and $3', ts),
    });
  });
  app.post('/api/lich-lam', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(
      c,
      z.object({
        nhan_vien: z.array(zId).min(1, 'Chưa chọn nhân viên').max(200),
        ca_id: zId,
        ngay: z.array(z.iso.date()).min(1, 'Chưa chọn ngày').max(31),
        lap_den: z.iso.date().nullish(),
      }),
    );
    return c.json(
      await motLan(x, async (t) => {
        const [ca] = await t.q('select ten from ca_truc where id = $1 and hoat_dong and (chi_nhanh_id is null or chi_nhanh_id = $2)', [
          b.ca_id,
          x.cn,
        ]);
        if (!ca) throw new Loi(404, 'Không thấy ca này');
        for (const id of b.nhan_vien) await canNguoi(t, x, id);
        const ngay = new Set<string>();
        for (const d of b.ngay) {
          // Lặp hằng tuần tối đa một năm.
          for (let i = 0, m = Date.parse(d); i < 53; i++, m += 7 * 86400_000) {
            const s = new Date(m).toISOString().slice(0, 10);
            if (i && (!b.lap_den || s > b.lap_den)) break;
            ngay.add(s);
          }
        }
        const r = await t.q(
          'insert into lich_lam (chi_nhanh_id, nhan_vien_id, ngay, ca_id) select $1, n, d, $4 from unnest($2::uuid[]) n, unnest($3::date[]) d on conflict do nothing returning ngay',
          [x.cn, b.nhan_vien, [...ngay], b.ca_id],
        );
        await nhatKy(t, x, 'cham_cong', `Xếp ca ${ca.ten} cho ${b.nhan_vien.length} người, ${ngay.size} ngày`);
        return { them: r.length };
      }),
    );
  });
  app.post('/api/lich-lam/xoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, z.object({ nhan_vien_id: zId, ca_id: zId, ngay: z.iso.date(), ca_sau: z.boolean().default(false) }));
    return c.json(
      await motLan(x, async (t) => {
        const r = await t.q(
          `delete from lich_lam where chi_nhanh_id = $1 and nhan_vien_id = $2 and ca_id = $3 and (ngay = $4::date or ($5 and ngay > $4::date and extract(dow from ngay) = extract(dow from $4::date))) returning ngay`,
          [x.cn, b.nhan_vien_id, b.ca_id, b.ngay, b.ca_sau],
        );
        await nhatKy(t, x, 'cham_cong', `Bỏ ${r.length} buổi khỏi lịch làm từ ${ngayVN(b.ngay)}`);
        return { bo: r.length };
      }),
    );
  });

  // ---------------------------------------------------------------- chấm công
  app.get('/api/nhan-vien/cham-cong', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    const thang = zThang.parse(c.req.query('thang'));
    const nguoi = await x.db.q(
      'select n.id, n.ten from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $1 where n.hoat_dong order by n.ten, n.ma',
      [x.cn],
    );
    const cong = await x.db.q(
      `select nhan_vien_id, ngay::text, sum(cong)::float8 as cong, sum(phut_muon + phut_som)::int as phut_muon, sum(phut_them)::int as phut_them, bool_or(ca_id is not null) as theo_ca, bool_or(loai = 'phep') as phep from cham_cong where chi_nhanh_id = $1 and ngay >= $2::date and ngay < $2::date + interval '1 month' group by 1, 2`,
      [x.cn, thang],
    );
    return c.json({ nguoi, cong });
  });
  const zCham = z.object({
    nhan_vien_id: zId,
    ngay: z.iso.date(),
    ca_id: zId.nullish(),
    loai: z.enum(['lam', 'phep', 'nghi']).default('lam'),
    vao: zGio.nullish(),
    ra: zGio.nullish(),
    cong: z.coerce.number().min(0).max(3).nullish(),
    ghi_chu: chu,
    xoa: z.boolean().default(false),
  });
  const chamMot = async (t: Tx, x: NguCanh, b: z.infer<typeof zCham>) => {
    const n = await canNguoi(t, x, b.nhan_vien_id);
    // Chốt lương cũng khóa dòng này, nên không ai sửa công giữa lúc đang chốt.
    await t.q('select 1 from nhan_vien where id = $1 for update', [n.id]);
    const [k] = await t.q(`select c.khoa_so >= $2::date as khoa, $2::date > (now() ${VN})::date as sau from chi_nhanh c where c.id = $1`, [
      x.cn,
      b.ngay,
    ]);
    if (k!.khoa) throw vuong('Sổ của ngày này đã khóa nên không sửa chấm công được');
    if (k!.sau) throw vuong('Chưa đến ngày này nên chưa chấm công được');
    if (await daChot(t, x, n.id, b.ngay)) throw vuong(`Lương tháng này của ${n.ten} đã chốt. Bỏ chốt rồi mới sửa công`);
    await t.q('delete from cham_cong where chi_nhanh_id = $1 and nhan_vien_id = $2 and ngay = $3 and ca_id is not distinct from $4::uuid', [
      x.cn,
      n.id,
      b.ngay,
      b.ca_id ?? null,
    ]);
    if (b.xoa || (!b.ca_id && b.loai === 'lam' && b.cong === 0)) return n.ten;
    const [ca] = b.ca_id ? await t.q<CaTruc>('select * from ca_truc where id = $1', [b.ca_id]) : [];
    if (b.ca_id && !ca) throw new Loi(404, 'Không thấy ca này');
    const r = tinhCong(b.loai, ca ?? null, b.vao, b.ra, await docThietLap(t));
    const cong = b.loai === 'nghi' ? 0 : (b.cong ?? r.cong);
    // Chấm theo ngày bằng số công: giờ làm đi theo số công, để người lãnh lương giờ cũng đúng.
    const lam = !ca && !(b.vao && b.ra) ? Math.round(r.phut_lam * cong) : r.phut_lam;
    await t.q(
      'insert into cham_cong (chi_nhanh_id, nhan_vien_id, ngay, ca_id, loai, vao, ra, cong, phut_lam, phut_muon, phut_som, phut_them, ghi_chu) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
      [x.cn, n.id, b.ngay, b.ca_id ?? null, b.loai, b.vao ?? null, b.ra ?? null, cong, lam, r.phut_muon, r.phut_som, r.phut_them, b.ghi_chu],
    );
    return n.ten;
  };
  const TEN_CONG = { lam: 'đi làm', phep: 'nghỉ có lương', nghi: 'nghỉ không lương' };
  app.put('/api/nhan-vien/cham-cong', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, zCham);
    await motLan(x, async (t) => {
      const ten = await chamMot(t, x, b);
      await nhatKy(
        t,
        x,
        'cham_cong',
        `Chấm công ${ten} ngày ${ngayVN(b.ngay)}: ${b.xoa ? 'xóa' : `${TEN_CONG[b.loai]}${b.vao ? `, vào ${b.vao}` : ''}${b.ra ? `, ra ${b.ra}` : ''}${b.cong === null || b.cong === undefined ? '' : `, ${b.cong} công`}`}`,
      );
    });
    return c.json({ ok: true });
  });
  /** Chấm đủ công cho mọi buổi đã xếp lịch trong khoảng ngày mà chưa chấm. */
  app.post('/api/nhan-vien/cham-hang-loat', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, z.object({ tu: z.iso.date(), den: z.iso.date() }));
    return c.json(
      await motLan(x, async (t) => {
        const ds = await t.q(
          `select l.nhan_vien_id, l.ngay::text, l.ca_id from lich_lam l join nhan_vien n on n.id = l.nhan_vien_id and n.hoat_dong where l.chi_nhanh_id = $1 and l.ngay between $2 and $3 and l.ngay <= (now() ${VN})::date
          and not exists (select 1 from cham_cong k where k.chi_nhanh_id = l.chi_nhanh_id and k.nhan_vien_id = l.nhan_vien_id and k.ngay = l.ngay and k.ca_id = l.ca_id) order by l.ngay limit 2000`,
          [x.cn, b.tu, b.den],
        );
        await t.q('select 1 from nhan_vien where id = any($1::uuid[]) order by id for update', [ds.map((d) => d.nhan_vien_id)]);
        for (const d of ds) await chamMot(t, x, zCham.parse(d));
        if (ds.length) await nhatKy(t, x, 'cham_cong', `Chấm đủ công ${ds.length} buổi theo lịch, từ ${ngayVN(b.tu)} đến ${ngayVN(b.den)}`);
        return { cham: ds.length };
      }),
    );
  });

  // ---------------------------------------------------------------- lương
  app.post('/api/nhan-vien/:id/tam-ung', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(
      c,
      z.object({ khoa_lap: zId, so_tien: zTien.min(1, 'Chưa nhập số tiền'), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), ghi_chu: chu }),
    );
    x.khoaLenh = { khoa: b.khoa_lap, duong: `POST ${c.req.path}` };
    return c.json(
      await motLan(x, async (t) => {
        await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [b.khoa_lap]);
        const [cu] = await t.q<{ id: string; ma: string }>('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
        if (cu) return cu;
        const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
        const p = await ghiQuy(t, {
          khoaLap: b.khoa_lap,
          chiNhanh: x.cn,
          chieu: 'chi',
          soTien: b.so_tien,
          loai: 'tam_ung',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          dienGiai: b.ghi_chu || `Tạm ứng lương ${n.ten}`,
          nguoi: n.ten,
          nhanVien: n.id,
          hachToan: true,
          nguoiTao: x.nd.id,
        });
        await nhatKy(t, x, 'luong', `Tạm ứng ${n.ten} ${tien(b.so_tien)}, phiếu ${p.ma}`);
        return p;
      }),
    );
  });

  const DA_TRA = `coalesce((select sum(p.so_tien) from phieu_quy p where p.bang_luong_id = b.id and not p.da_huy and p.dao_cua_id is null), 0)::bigint`;
  app.get('/api/nhan-vien/luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const thang = zThang.parse(c.req.query('thang'));
    const chot = new Map(
      (
        await x.db.q<LuongChot>(
          `select b.*, n.ten, n.ma, n.chuc_danh, ${DA_TRA} as da_tra, (select string_agg(p.ma, ', ' order by p.ma) from phieu_quy p where p.bang_luong_id = b.id and not p.da_huy and p.dao_cua_id is null) as ma_phieu from bang_luong b join nhan_vien n on n.id = b.nhan_vien_id where b.chi_nhanh_id = $1 and b.thang = $2`,
          [x.cn, thang],
        )
      ).map((r) => [r.nhan_vien_id, r]),
    );
    const tinh = await tamTinh(x.db, x, thang);
    const coChot = (n: { id: string; ten: string }, k: LuongChot) => ({
      ...n,
      ...k,
      id: n.id,
      trang_thai: k.da_tra >= k.thuc_nhan && k.da_tra > 0 ? 'da_tra' : k.da_tra ? 'tra_mot_phan' : 'da_chot',
    });
    // Người đã chốt lương nhưng nay không còn làm ở chi nhánh.
    const roi = [...chot.values()].filter((r) => !tinh.some((n) => n.id === r.nhan_vien_id));
    return c.json([
      ...tinh.map((n) => {
        const k = chot.get(n.id);
        return k ? coChot(n, k) : { ...n, ...chotSo(n, 0, 0), da_tra: 0, trang_thai: 'tam_tinh' };
      }),
      ...roi.map((r) => coChot({ id: r.nhan_vien_id, ten: r.ten }, r)),
    ]);
  });
  const chotMot = async (t: Tx, x: NguCanh, id: string, b: { thang: string; thuong: number; phat: number }) => {
    const n = await canNguoi(t, x, id);
    // Khóa nhân viên để hai máy không cùng trừ một khoản ứng.
    await t.q('select 1 from nhan_vien where id = $1 for update', [id]);
    const [r] = await tamTinh(t, x, b.thang, id);
    if (!r) throw new Loi(404, 'Không thấy nhân viên này');
    const s = chotSo(r, b.thuong, b.phat);
    if (s.thuc_nhan < 0) throw vuong(`Phạt và giảm trừ của ${n.ten} lớn hơn lương ${tien(-s.thuc_nhan)}. Hãy sửa lại trước khi chốt`);
    const o = {
      chi_nhanh_id: x.cn,
      nhan_vien_id: id,
      thang: b.thang,
      cong: r.cong,
      gio: r.gio,
      loai_luong: r.loai_luong,
      muc_luong: r.muc_luong,
      luong_chinh: r.luong_chinh,
      lam_them: r.lam_them,
      doanh_thu: r.doanh_thu,
      hoa_hong: r.hoa_hong,
      phu_cap: r.phu_cap,
      thuong_muc: r.thuong_muc,
      giam_tru: r.giam_tru,
      chi_tiet: JSON.stringify(r.chi_tiet),
      ...s,
    };
    const k = Object.keys(o);
    const [m] = await t.q(
      `insert into bang_luong (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) on conflict (chi_nhanh_id, nhan_vien_id, thang) do nothing returning id`,
      Object.values(o),
    );
    if (!m) throw vuong(`Lương tháng này của ${n.ten} đã chốt rồi`);
    await nhatKy(t, x, 'luong', `Chốt lương ${n.ten} tháng ${thangVN(b.thang)}: ${tien(s.thuc_nhan)}`);
    return { thuc_nhan: s.thuc_nhan };
  };
  app.post('/api/nhan-vien/:id/chot-luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, z.object({ thang: zThang, thuong: zTien.default(0), phat: zTien.default(0) }));
    return c.json(await motLan(x, (t) => chotMot(t, x, zId.parse(c.req.param('id')), b)));
  });
  app.post('/api/nhan-vien/chot-het', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, z.object({ thang: zThang }));
    return c.json(
      await motLan(x, async (t) => {
        const ds = await t.q<{ id: string }>(
          'select n.id from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $1 where n.hoat_dong and not exists (select 1 from bang_luong b where b.nhan_vien_id = n.id and b.chi_nhanh_id = $1 and b.thang = $2) order by n.id',
          [x.cn, b.thang],
        );
        for (const n of ds) await chotMot(t, x, n.id, { thang: b.thang, thuong: 0, phat: 0 });
        return { chot: ds.length };
      }),
    );
  });
  const khoaLuong = async (t: Tx, x: NguCanh, id: string, thang: string) => {
    const [k] = await t.q<Omit<LuongChot, 'da_tra'>>(
      'select b.*, n.ten from bang_luong b join nhan_vien n on n.id = b.nhan_vien_id where b.chi_nhanh_id = $1 and b.nhan_vien_id = $2 and b.thang = $3 for update of b',
      [x.cn, id, thang],
    );
    if (!k) throw vuong('Lương tháng này chưa chốt');
    const [s] = await t.q<{ da_tra: number }>(`select ${DA_TRA} as da_tra from bang_luong b where b.id = $1`, [k.id]);
    return { ...k, da_tra: s!.da_tra };
  };
  app.post('/api/nhan-vien/:id/bo-chot', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, z.object({ thang: zThang }));
    await motLan(x, async (t) => {
      const k = await khoaLuong(t, x, zId.parse(c.req.param('id')), b.thang);
      if (k.da_tra) throw vuong(`Lương tháng này của ${k.ten} đã trả ${tien(k.da_tra)}. Hủy phiếu chi lương trước`);
      await t.q('delete from bang_luong where id = $1', [k.id]);
      await nhatKy(t, x, 'luong', `Bỏ chốt lương ${k.ten} tháng ${thangVN(b.thang)}`);
    });
    return c.json({ ok: true });
  });
  /** Trả một lần hoặc nhiều lần; mỗi lần sinh một phiếu chi. */
  app.post('/api/nhan-vien/:id/tra-luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(
      c,
      z.object({
        thang: zThang,
        phuong_thuc: zPt,
        tai_khoan_id: zId.nullish(),
        so_tien: zTien.min(1, 'Chưa nhập số tiền').optional(),
        khoa_lap: zId.optional(),
      }),
    );
    if (b.khoa_lap) x.khoaLenh = { khoa: b.khoa_lap, duong: `POST ${c.req.path}` };
    return c.json(
      await motLan(x, async (t) => {
        const k = await khoaLuong(t, x, zId.parse(c.req.param('id')), b.thang);
        if (b.khoa_lap) {
          const [cu] = await t.q<{ id: string; ma: string }>('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
          if (cu) return cu;
        }
        const con = k.thuc_nhan - k.da_tra;
        if (con <= 0) throw vuong(k.da_tra ? `Lương tháng này của ${k.ten} đã trả rồi` : 'Không còn tiền lương phải trả');
        const so = b.so_tien ?? con;
        if (so > con) throw vuong(`Chỉ còn phải trả ${tien(con)}`);
        const p = await ghiQuy(t, {
          khoaLap: b.khoa_lap,
          chiNhanh: x.cn,
          chieu: 'chi',
          soTien: so,
          loai: 'luong',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          dienGiai: `Trả lương ${k.ten} tháng ${thangVN(b.thang)}`,
          nguoi: k.ten,
          nhanVien: k.nhan_vien_id,
          hachToan: true,
          bangLuong: k.id,
          nguoiTao: x.nd.id,
        });
        await nhatKy(t, x, 'luong', `Trả lương ${k.ten} ${tien(so)}, phiếu ${p.ma}`);
        return p;
      }),
    );
  });
}
