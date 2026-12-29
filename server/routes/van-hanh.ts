// Việc của chủ cửa hàng: an ninh, đối soát, số đo của máy chủ, phiên bản. Kèm bản danh mục lưu trên máy quầy để bán khi mất mạng.
import type { Hono } from 'hono';
import { z } from 'zod';
import { BoDem, type DoLuong } from '../chan.ts';
import { caLech, doiSoat, kiemNhatKy } from '../doi-soat.ts';
import { ghiMay } from '../ghi-may.ts';
import { BAN_DUOC, COT_DAT, DON_MO, NANG } from '../hang.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, cheSdt, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { nhatKyThayDoi, PHIEN_BAN } from '../phien-ban.ts';
import { CHO_THU_HO } from '../quay.ts';
import { body, Loc, trang, zId } from './chung.ts';

const chiChu = (x: NguCanh) => {
  if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng xem được mục này');
};

export function routeVanHanh(app: Hono<Bien>, dem: DoLuong) {
  const demLoi = new BoDem();
  app.get('/api/phien-ban', (c) => c.json({ ban: PHIEN_BAN, thay_doi: nhatKyThayDoi() }));

  app.get('/api/an-ninh', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const l = new Loc();
    const nguoi = c.req.query('nguoi');
    if (nguoi) l.them('n.ten = ?', nguoi);
    const tu = `from su_kien s left join nguoi_dung n on n.id = s.nguoi_dung_id ${l.sql}`;
    const dong = await x.db.q(`select s.*, n.ten as nguoi ${tu} order by s.stt desc ${trang(c)}`, l.ts);
    return c.json({ dong, tong_so: (await x.db.q<{ n: number }>(`select count(*)::int as n ${tu}`, l.ts))[0]?.n ?? 0 });
  });
  app.post('/api/an-ninh/da-xem', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    await x.db.q('update su_kien set da_xem = true where not da_xem');
    return c.json({ ok: true });
  });
  /** Màn hình ở máy người dùng bị lỗi: ghi vào nhật ký kỹ thuật để biết mà sửa, không đụng sổ sách. */
  app.post('/api/loi-man', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ man: z.string().max(200), loi: z.string().max(500), vet: z.string().max(1500) }));
    // Màn hỏng gửi dồn thì chỉ ghi 30 dòng một phút cho mỗi người, để không đẩy nhật ký cũ ra khỏi máy.
    if (demLoi.them(x.nd.id, 30)) return c.json({ ok: true });
    ghiMay('canh_bao', 'loi_man', { man: b.man, loi: b.loi, vet: b.vet.split('\n').slice(0, 8), nguoi: x.nd.id, ban: PHIEN_BAN });
    return c.json({ ok: true });
  });
  app.get('/api/nhat-ky/kiem', async (c) => {
    chiChu(c.get('ctx'));
    return c.json(await kiemNhatKy(c.get('ctx').db));
  });
  app.get('/api/do-luong', (c) => {
    chiChu(c.get('ctx'));
    return c.json({ tu: dem.tu, canh_bao: dem.canhBao(), duong: dem.bang().sort((a, b) => b.p95_ms - a.p95_ms) });
  });

  /** Đối chiếu sổ với chứng từ gốc của chi nhánh, xuất ra file được. */
  app.get('/api/doi-soat', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    can(x, 'gia_von.xem', 'Bạn không có quyền xem giá vốn, lợi nhuận');
    const ngay = z.iso.date();
    const quy = await x.db.q(
      `select k.id, k.ten, coalesce(sum(case p.chieu when 'thu' then p.so_tien end), 0)::bigint as thu, coalesce(sum(case p.chieu when 'chi' then p.so_tien end), 0)::bigint as chi, coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end), 0)::bigint as ton
        from tai_khoan_quy k left join phieu_quy p on p.tai_khoan_id = k.id and p.chi_nhanh_id = $1 group by k.id order by k.loai = 'tien_mat' desc, k.ten`,
      [x.cn],
    );
    return c.json({
      muc: await doiSoat(x.db, x.cn),
      quy,
      ca: await caLech(x.db, x.cn, ngay.parse(c.req.query('tu')), ngay.parse(c.req.query('den'))),
    });
  });

  /** Khách yêu cầu xóa dữ liệu cá nhân: bỏ tên, số điện thoại, địa chỉ ở mọi nơi; giữ chứng từ vì luật kế toán buộc giữ. */
  app.post('/api/doi-tac/:id/xoa-du-lieu', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const id = zId.parse(c.req.param('id'));
    await motLan(x, async (t) => {
      const [d] = await t.q('select * from doi_tac where id = $1 for update', [id]);
      if (!d || d.chi_nhanh_id !== x.cn || d.loai !== 'khach') throw new Loi(404, 'Không thấy khách ở chi nhánh này');
      if (d.no) throw vuong('Khách còn công nợ nên chưa xóa được. Hãy thu hoặc điều chỉnh nợ về 0 trước');
      await t.q(
        `update doi_tac set ten = 'Khách đã xóa', ten_tim = lower(ma), sdt = '', dia_chi = '', email = '', ma_so_thue = '', nhom = '', ghi_chu = '', hoat_dong = false,
           sdt2 = '', ngay_sinh = null, gioi_tinh = '', facebook = '', khu_vuc = '', phuong_xa = '', loai_khach = 'ca_nhan', ten_cong_ty = '', cccd = '', anh = '', phu_trach_id = null,
           nhom_phu = '{}', xuat_hd = '{}', dia_chi_khac = '[]', cung_la_id = null where id = $1`,
        [id],
      );
      // Câu trả lời của lệnh thêm khách được giữ vài ngày để chống ghi trùng, trong đó có cả hồ sơ.
      await t.q(`delete from lenh_da_ghi where ket_qua->>'id' = $1`, [id]);
      await t.q(
        `update giao_hang set nguoi_nhan = 'Khách đã xóa', sdt = '', dia_chi = '', khu_vuc = '', phuong_xa = '', ghi_chu = '' where chung_tu_id in (select id from chung_tu where doi_tac_id = $1)`,
        [id],
      );
      // Nơi giao ghi sẵn trên đơn đặt hàng.
      await t.q('update chung_tu set giao_dat = null where doi_tac_id = $1 and giao_dat is not null', [id]);
      await t.q(`update phieu_quy set nguoi = 'Khách đã xóa' where doi_tac_id = $1 and nguoi <> 'Khách đã xóa'`, [id]);
      // Đường dẫn xem điểm hết mở được, và không còn được nhắn tin.
      await t.q('delete from zalo_khach where doi_tac_id = $1', [id]);
      await t.q(
        `update tien_ve v set noi_dung = 'Khách đã xóa' where v.noi_dung <> 'Khách đã xóa' and (
           v.id in (select k.tien_ve_id from khop_tien k join phieu_quy p on p.id = k.phieu_id where p.doi_tac_id = $1)
           or exists (select 1 from chung_tu c where c.doi_tac_id = $1 and (
             strpos(upper(regexp_replace(v.noi_dung, '\\s', '', 'g')), 'SQ' || upper(left(c.khoa_lap::text, 8))) > 0
             or upper(v.noi_dung) ~ ('(^|[^A-Z0-9])' || c.ma || '([^0-9]|$)')))
           or exists (select 1 from unnest($2::text[]) s where length(s) >= 9 and strpos(regexp_replace(v.noi_dung, '\\D', '', 'g'), s) > 0))`,
        [id, [d.sdt, d.sdt2].map((s) => String(s).replace(/\D/g, ''))],
      );
      await nhatKy(t, x, 'doi_tac', `Xóa dữ liệu cá nhân của ${d.ma} theo yêu cầu của khách`);
    });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- bản lưu trên máy quầy, chỉ những ô cần để bán
  app.get('/api/ban-luu/hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const bg = c.req.query('bang_gia');
    return c.json(
      await x.db.q(
        `select d.id as don_vi_id, h.id as hang_hoa_id, h.nhom_id, h.ma, h.ten, h.loai, h.theo_doi, h.bao_hanh, h.thue, h.anh <> '' as co_anh, d.ten as don_vi, d.quy_doi, d.la_goc, coalesce(g.gia, d.gia_ban) as gia_ban, d.ma_vach, coalesce(k.so_luong, 0) as ton,
              h.thuoc_tinh, h.mau_ghi_chu, h.tich_diem, true as ban_duoc, ${COT_DAT}, ${NANG} as trong_luong
          from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $2::uuid left join ${DON_MO} o on o.hang_hoa_id = h.id
         where h.hoat_dong and d.hoat_dong and ${BAN_DUOC} order by h.ten_tim, h.id, d.quy_doi limit 20000`,
        [x.cn, bg ? zId.parse(bg) : null],
      ),
    );
  });
  // Giá riêng của mọi bảng giá đang dùng, gửi một lần: máy quầy ghép vào danh mục, khỏi tải cả danh mục theo từng bảng giá.
  // Bảng chưa đặt giá nào vẫn có mặt, để máy quầy phân biệt với bảng nó chưa có bản lưu.
  app.get('/api/ban-luu/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    return c.json(
      await x.db.q(
        `select b.id, coalesce((select json_object_agg(g.don_vi_id, g.gia) from bang_gia_dong g join don_vi_tinh d on d.id = g.don_vi_id and d.hoat_dong where g.bang_gia_id = b.id), '{}') as gia from bang_gia b where b.hoat_dong`,
      ),
    );
  });
  app.get('/api/ban-luu/khach', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const ds = await x.db.q<{ sdt: string }>(
      `select d.id, d.ma, d.ten, d.sdt, d.no, d.diem, d.nhom, d.no_toi_da, n.giam as nhom_giam, n.bang_gia_id as nhom_bang_gia, ${CHO_THU_HO} as cho_thu_ho from doi_tac d left join nhom_khach n on n.ten = d.nhom where d.loai = 'khach' and d.hoat_dong and d.chi_nhanh_id = $1 order by d.tao_luc desc limit 5000`,
      [x.cn],
    );
    // Bản lưu nằm trên máy quầy nên luôn che số, dù người dùng có quyền xem đủ.
    return c.json({ dong: ds.map((d) => ({ ...d, sdt: cheSdt({ ...x, nd: { ...x.nd, quyen: new Set() } }, d.sdt) })) });
  });
}
