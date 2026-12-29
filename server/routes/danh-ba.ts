import type { Hono } from 'hono';
import { z } from 'zod';
import type { DieuKienKhach, NhomDieuKien } from '../../shared/kieu.ts';
import { moAnh } from '../anh.ts';
import { zTien } from '../chung-tu.ts';
import { coDu } from '../dang-dung.ts';
import type { Db, Tx } from '../db.ts';
import { canXem, cotHoSo, type DongHoSo, khoaDoiTac, luuHoSo, quyenSua, TEN_LOAI, xemDu } from '../ho-so.ts';
import { locHoSo, MAU_DIEU_KIEN, zDieuKien } from '../loc-ho-so.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { nhapHoSo } from '../nhap-ho-so.ts';
import { ghiNo, layMa } from '../so-cai.ts';
import { body, Loc, zId } from './chung.ts';

const chu = z.string().trim().max(300).default('');
const zNhomNcc = z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), ghi_chu: chu });
const zNhomDk = z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), dieu_kien: zDieuKien, ghi_chu: chu });

/** Số khách đang giao dịch của chi nhánh khớp điều kiện. Điều kiện người này không được lọc thì không báo số. */
async function demKhach(db: Db, x: NguCanh, dieuKien: unknown): Promise<number | null> {
  const dk = zDieuKien.safeParse(dieuKien);
  if (!dk.success) return null;
  const l = new Loc().them(`d.loai = 'khach' and d.chi_nhanh_id = ? and d.hoat_dong`, x.cn);
  try {
    locHoSo(l, 'khach', dk.data, xemDu(x, 'khach'));
  } catch (e) {
    if (e instanceof Loi) return null;
    throw e;
  }
  return (await db.q<{ n: number }>(`select count(*)::int as n from doi_tac d ${l.sql}`, l.ts))[0]!.n;
}

export function routeDanhBa(app: Hono<Bien>) {
  app.get('/api/doi-tac/:id/anh', async (c) => {
    const x = c.get('ctx');
    const [a] = await x.db.q<{ loai: string; anh: string; chi_nhanh_id: string }>('select loai, anh, chi_nhanh_id from doi_tac where id = $1', [
      zId.parse(c.req.param('id')),
    ]);
    // Trình duyệt tải ảnh mà không nói đang làm ở chi nhánh nào: xét theo quyền của người này tại chi nhánh có hồ sơ.
    const cn = c.req.header('x-chi-nhanh') ? x.cn : a?.chi_nhanh_id;
    const o = x.nd.chiNhanh.find((n) => n.id === cn);
    if (!a || !o || a.chi_nhanh_id !== cn) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
    const taiDo = { ...x, cn, nd: { ...x.nd, quyen: new Set(o.quyen ?? []) } };
    canXem(taiDo, a.loai);
    if (!xemDu(taiDo, a.loai)) throw new Loi(403, 'Bạn không có quyền xem ảnh này');
    const m = moAnh(a.anh);
    if (!m) throw new Loi(404, 'Hồ sơ này chưa có ảnh');
    return c.body(m.than, 200, m.dau);
  });

  /** Thử trước thì không ghi gì; có một dòng lỗi thì không ghi dòng nào. */
  app.post('/api/doi-tac/nhap-file', async (c) => {
    const x = c.get('ctx');
    const b = await body(
      c,
      z.object({
        loai: z.enum(['khach', 'ncc']),
        thu: z.boolean(),
        trung: z.enum(['cap_nhat', 'bo_qua']).default('cap_nhat'),
        dong: z.array(z.record(z.string(), z.unknown())).min(1, 'File không có dòng nào').max(5000, 'Mỗi lần nhập tối đa 5.000 dòng'),
      }),
    );
    can(x, quyenSua(b.loai));
    return c.json(
      await motLan(x, async (t) => {
        const kq = await nhapHoSo(t, x, b);
        if (kq.da_ghi)
          await nhatKy(t, x, 'doi_tac', `Nhập file ${TEN_LOAI[b.loai]}: thêm ${kq.moi}, sửa ${kq.sua}${kq.bo_qua ? `, bỏ qua ${kq.bo_qua}` : ''}`);
        return kq;
      }),
    );
  });

  // ---------------------------------------------------------------- khách cũng là nhà cung cấp
  /** Nối hồ sơ khách với nhà cung cấp có sẵn, tạo nhà cung cấp mới từ hồ sơ khách, hoặc gỡ nối (không gửi gì). */
  app.post('/api/doi-tac/:id/cung-la', async (c) => {
    const x = c.get('ctx');
    can(x, 'khach.sua');
    can(x, 'ncc.sua', 'Bạn không có quyền sửa nhà cung cấp');
    const b = await body(c, z.object({ ncc_id: zId.nullish(), tao_moi: z.boolean().default(false) }));
    return c.json(
      await motLan(x, async (t) => {
        const k = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
        if (k.loai !== 'khach') throw new Loi(400, 'Chỉ nối từ hồ sơ khách sang nhà cung cấp');
        let id = b.ncc_id ?? null;
        if (b.tao_moi) {
          if (k.cung_la_id) throw vuong('Khách này đã nối với một nhà cung cấp. Hãy gỡ nối trước');
          const { ten, sdt, sdt2, dia_chi, khu_vuc, phuong_xa, email, ma_so_thue, ten_cong_ty, cccd } = k;
          const moi = await luuHoSo(t, x, { loai: 'ncc', ma: '', nhom: '', ghi_chu: '', no_toi_da: 0, ten, sdt, sdt2, dia_chi, khu_vuc, phuong_xa, email, ma_so_thue, ten_cong_ty, cccd }); // biome-ignore format: gọn
          await nhatKy(t, x, 'doi_tac', `Thêm nhà cung cấp ${moi.ma}`);
          id = moi.id;
        }
        const ncc = id ? await khoaDoiTac(t, x, id) : null;
        if (ncc && ncc.loai !== 'ncc') throw new Loi(400, 'Hồ sơ được chọn không phải nhà cung cấp');
        await t.q('update doi_tac set cung_la_id = $2 where id = $1', [k.id, id]);
        await nhatKy(t, x, 'doi_tac', ncc ? `Nối khách ${k.ma} với nhà cung cấp ${ncc.ma}` : `Gỡ nối khách ${k.ma} với nhà cung cấp`);
        return ncc ? { id: ncc.id, ma: ncc.ma } : { id: null, ma: null };
      }),
    );
  });

  /** Trừ thẳng phần khách nợ mình vào phần mình nợ họ. Không có tiền đi qua quỹ. */
  app.post('/api/doi-tac/:id/can-tru', async (c) => {
    const x = c.get('ctx');
    can(x, 'khach.no');
    can(x, 'no.dieu_chinh');
    const b = await body(c, z.object({ so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'), ghi_chu: chu }));
    return c.json(
      await motLan(x, async (t) => {
        const id = zId.parse(c.req.param('id'));
        // Khóa hai hồ sơ một lượt theo thứ tự mã số, để không kẹt với lệnh bán, nhập đang khóa một trong hai.
        const ds = await t.q<DongHoSo>(
          `select ${cotHoSo('d')} from doi_tac d where d.chi_nhanh_id = $2 and (d.id = $1 or d.id = (select k.cung_la_id from doi_tac k where k.id = $1)) order by d.id for update`,
          [id, x.cn],
        );
        const k = ds.find((d) => d.id === id);
        if (!k) throw new Loi(404, 'Không thấy khách ở chi nhánh này');
        const ncc = ds.find((d) => d.id === k.cung_la_id);
        if (k.loai !== 'khach' || !ncc) throw vuong('Khách này chưa nối với nhà cung cấp nào');
        const toiDa = Math.max(0, Math.min(k.no, ncc.no));
        if (b.so_tien > toiDa) throw vuong(`Khách nợ ${tien(k.no)}, cửa hàng nợ ${tien(ncc.no)}. Chỉ cấn trừ được nhiều nhất ${tien(toiDa)}`);
        const ma = await layMa(t, 'CTN');
        await ghiNo(t, { doiTac: k.id, loai: 'can_tru', soTien: -b.so_tien, ma, ghiChu: b.ghi_chu || `Cấn trừ với ${ncc.ma}` });
        await ghiNo(t, { doiTac: ncc.id, loai: 'can_tru', soTien: -b.so_tien, ma, ghiChu: b.ghi_chu || `Cấn trừ với ${k.ma}` });
        await nhatKy(t, x, 'cong_no', `Cấn trừ nợ ${ma}: khách ${k.ma} với nhà cung cấp ${ncc.ma}, ${tien(b.so_tien)}`);
        return { ma, no_khach: k.no - b.so_tien, no_ncc: ncc.no - b.so_tien };
      }),
    );
  });

  // ---------------------------------------------------------------- nhóm nhà cung cấp
  app.get('/api/nhom-ncc', async (c) => {
    const x = c.get('ctx');
    canXem(x, 'ncc');
    return c.json(
      await x.db.q(
        `select n.id, n.ten, n.ghi_chu, (select count(*)::int from doi_tac d where d.loai = 'ncc' and d.nhom = n.ten and d.chi_nhanh_id = $1) as so_ncc from nhom_ncc n order by n.ten`,
        [x.cn],
      ),
    );
  });
  app.post('/api/nhom-ncc', async (c) => {
    const x = c.get('ctx');
    can(x, 'ncc.sua');
    const b = await body(c, zNhomNcc);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into nhom_ncc (ten, ghi_chu) values ($1, $2) returning id', [b.ten, b.ghi_chu]);
        await nhatKy(t, x, 'doi_tac', `Thêm nhóm nhà cung cấp ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/nhom-ncc/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'ncc.sua');
    const b = await body(c, zNhomNcc);
    await motLan(x, async (t) => {
      const id = zId.parse(c.req.param('id'));
      const [cu] = await t.q('select ten from nhom_ncc where id = $1 for update', [id]);
      if (!cu) throw new Loi(404, 'Không thấy nhóm này');
      await t.q('update nhom_ncc set ten = $2, ghi_chu = $3 where id = $1', [id, b.ten, b.ghi_chu]);
      if (cu.ten !== b.ten) await t.q(`update doi_tac set nhom = $2 where loai = 'ncc' and nhom = $1`, [cu.ten, b.ten]);
      await nhatKy(t, x, 'doi_tac', `Sửa nhóm nhà cung cấp ${cu.ten}${cu.ten === b.ten ? '' : ` thành ${b.ten}`}`);
    });
    return c.json({ ok: true });
  });
  app.delete('/api/nhom-ncc/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'ncc.sua');
    await motLan(x, async (t) => {
      const [r] = await t.q('delete from nhom_ncc where id = $1 returning ten', [zId.parse(c.req.param('id'))]);
      if (!r) throw new Loi(404, 'Không thấy nhóm này');
      await t.q(`update doi_tac set nhom = '' where loai = 'ncc' and nhom = $1`, [r.ten]);
      await nhatKy(t, x, 'doi_tac', `Xóa nhóm nhà cung cấp ${r.ten}`);
    });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- nhóm khách theo điều kiện: chỉ để lọc, không đổi giá
  app.get('/api/nhom-dieu-kien', async (c) => {
    const x = c.get('ctx');
    canXem(x, 'khach');
    const tuTao = await x.db.q<Omit<NhomDieuKien, 'mau' | 'so_khach'>>('select id, ten, dieu_kien, ghi_chu from nhom_dieu_kien order by ten');
    const ds = [...MAU_DIEU_KIEN.map((n) => ({ ...n, mau: true })), ...tuTao.map((n) => ({ ...n, mau: false }))];
    const kq: NhomDieuKien[] = [];
    for (const n of ds) kq.push({ ...n, so_khach: c.req.query('dem') ? await demKhach(x.db, x, n.dieu_kien) : null });
    return c.json(kq);
  });
  /** Điều kiện nhớ nhóm khách bằng tên, nhớ người bằng mã. Lưu một thứ đã xóa thì nhóm này không bao giờ có khách nào. */
  const soatDieuKien = async (t: Tx, d: DieuKienKhach) => {
    await coDu(t, 'nhom_khach', 'ten', d.nhom ? [d.nhom] : [], 'Nhóm khách đã chọn không còn. Hãy chọn nhóm khác');
    await coDu(
      t,
      'nguoi_dung',
      'id',
      [d.phu_trach, d.nguoi_tao].flatMap((n) => n ?? []),
      'Người phụ trách hoặc người tạo đã chọn không còn. Hãy chọn người khác',
    );
  };
  app.post('/api/nhom-dieu-kien', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zNhomDk);
    return c.json(
      await motLan(x, async (t) => {
        await soatDieuKien(t, b.dieu_kien);
        const [s] = await t.q<{ n: number }>('select count(*)::int as n from nhom_dieu_kien');
        if (s!.n >= 50) throw vuong('Đã có 50 nhóm theo điều kiện. Hãy xóa bớt nhóm không dùng');
        const [r] = await t.q('insert into nhom_dieu_kien (ten, dieu_kien, ghi_chu) values ($1, $2::jsonb, $3) returning id', [
          b.ten,
          JSON.stringify(b.dieu_kien),
          b.ghi_chu,
        ]);
        await nhatKy(t, x, 'doi_tac', `Thêm nhóm khách theo điều kiện ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/nhom-dieu-kien/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zNhomDk);
    await motLan(x, async (t) => {
      await soatDieuKien(t, b.dieu_kien);
      const [r] = await t.q('update nhom_dieu_kien set ten = $2, dieu_kien = $3::jsonb, ghi_chu = $4 where id = $1 returning id', [
        zId.parse(c.req.param('id')),
        b.ten,
        JSON.stringify(b.dieu_kien),
        b.ghi_chu,
      ]);
      if (!r) throw new Loi(404, 'Không thấy nhóm này');
      await nhatKy(t, x, 'doi_tac', `Sửa nhóm khách theo điều kiện ${b.ten}`);
    });
    return c.json({ ok: true });
  });
  app.delete('/api/nhom-dieu-kien/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    await motLan(x, async (t) => {
      const [r] = await t.q('delete from nhom_dieu_kien where id = $1 returning ten', [zId.parse(c.req.param('id'))]);
      if (!r) throw new Loi(404, 'Không thấy nhóm này');
      await nhatKy(t, x, 'doi_tac', `Xóa nhóm khách theo điều kiện ${r.ten}`);
    });
    return c.json({ ok: true });
  });
}
