// Cơ sở dữ liệu tự giữ mình: khóa ngoại, số không âm, sổ chỉ ghi thêm, chứng từ phải cân (2.1, 2.4, 3.4, 3.14, 3.15, 3.18), và nâng cấp khi đang có dữ liệu (3.8, 3.11).
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khoiTao, taoApp } from '../server/app.ts';
import { type Db, moDb, nangCap, type Tx, tachLenh } from '../server/db.ts';
import { doiSoat } from '../server/doi-soat.ts';
import { taoMatKhau } from '../server/mat-khau.ts';
import { CAU_HINH, cookie, dung, HUY, homNay, khoa, kiemSo, type May, MK, tm, tuMay } from './giup.ts';
import { type Bo, bo, chuanBi, GHI, XEM } from './mau-lenh.ts';

const THU_MUC = new URL('../server/migrations/', import.meta.url);
const TEP = readdirSync(THU_MUC).filter((f) => f.endsWith('.sql')).sort(); // biome-ignore format: gọn

describe('lược đồ', () => {
  let m: May;
  let b: Bo;
  beforeAll(async () => {
    m = await dung();
    b = await bo(m);
    await XEM['GET /api/lo/:id/lich-su']!(b); // có hàng theo lô
    // Mỗi lệnh ghi chạy một lần, để mọi bảng đều có dòng thật mà thử.
    for (const d of Object.keys(GHI).filter((x) => !/\/api\/(toi|doi-mat-khau)|DELETE/.test(x))) {
      const l = await chuanBi(b, d);
      await b.chu.thu(l.method, l.url, l.body);
    }
    // Một hóa đơn có cả khuyến mại lẫn voucher: 2 món 10.000 đ, giảm 10% rồi trừ voucher 1.000 đ.
    await b.chu.post('/api/khuyen-mai', {
      ten: 'Giảm 10%',
      pham_vi: 'hang',
      hang_hoa_id: b.n.hang.id,
      muc: 10,
      tu_ngay: homNay(),
      den_ngay: homNay(),
    });
    await b.chu.post('/api/voucher', { so_luong: 1, giam: 1000, den_ngay: homNay(), ma: 'THUSO' });
    await b.chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: null, giam_gia: 1000, voucher: 'THUSO', dong: [{ don_vi_id: b.n.hang.dv, so_luong: 2, don_gia: 10_000, giam_gia: 2000 }], thanh_toan: tm(17_000) }); // biome-ignore format: gọn
  });
  afterAll(() => m.don());

  it('3.14 mọi cột trỏ sang bảng khác đều có khóa ngoại', async () => {
    const r = await m.db.q<{ cot: string }>(
      `select c.table_name || '.' || c.column_name as cot from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
        where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.data_type = 'uuid' and c.column_name <> 'id'
          and not exists (select 1 from pg_constraint k where k.contype = 'f' and k.conrelid = c.table_name::regclass
                and (select attnum from pg_attribute where attrelid = k.conrelid and attname = c.column_name) = any(k.conkey)) order by 1`,
    );
    // Hai cột là mã khóa do máy gửi lên để chống ghi trùng, không trỏ vào đâu.
    const KHONG_TRO = ['chung_tu.khoa_lap', 'lenh_da_ghi.khoa', 'phieu_quy.khoa_lap'];
    expect(r.map((x) => x.cot)).toEqual(KHONG_TRO);
  });
  it('2.1 tiền là số nguyên, số lượng và giá trị kho là thập phân chính xác; không có kiểu số thực ở đâu', async () => {
    const r = await m.db.q(`select table_name || '.' || column_name as cot from information_schema.columns where table_schema = 'public' and data_type in ('real', 'double precision', 'money')`); // biome-ignore format: gọn
    expect(r).toEqual([]);
    const tien = await m.db.q(
      `select table_name || '.' || column_name as cot, data_type from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
         and column_name ~ '^(tong|da_tra|so_tien|don_gia|gia_ban|gia|no|tien_.*|khach_dua|tru_no|tru_coc|coc_con|thanh_tien|phu_phi|phi|thu_ho|thuc_nhan|luong_chinh|du_cuoi|muc_luong)$' and column_name !~ '_id$' and data_type not in ('bigint', 'numeric')`,
    );
    expect(tien).toEqual([]);
  });
  it('2.1 mã nguồn không đổi tiền sang số thực: không parseFloat, không toFixed ngoài số lượng 3 số lẻ', () => {
    const xau: string[] = [];
    const quet = (tm: string) => {
      for (const f of readdirSync(new URL(`../${tm}/`, import.meta.url), { withFileTypes: true })) {
        const p = `${tm}/${f.name}`;
        if (f.isDirectory()) quet(p);
        else if (/\.tsx?$/.test(f.name))
          readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
            .split('\n')
            .forEach((d, i) => {
              if (/parseFloat|toFixed\((?!3\))|\b(so_tien|tong|gia|thanh_tien|doanh_thu|no|gia_ban|don_gia|luong)\)?::(float|real|double)/.test(d)) xau.push(`${p}:${i + 1} ${d.trim()}`);
            }); // biome-ignore format: gọn
      }
    };
    for (const t of ['server', 'shared', 'web/src']) quet(t);
    expect(xau).toEqual([]);
  });

  /** Cột được phép âm, và vì sao. */
  const DUOC_AM: Record<string, string> = {
    'doi_tac.no': 'khách trả trước thì âm',
    'doi_tac.diem': 'hủy hóa đơn cũ sau khi khách đã tiêu điểm',
    'so_no.so_tien': 'dòng giảm nợ',
    'so_no.du_cuoi': 'theo số dư',
    'so_diem.diem': 'dòng trừ điểm',
    'so_diem.du_cuoi': 'theo số dư',
    'the_kho.so_luong': 'dòng xuất',
    'the_kho.gia_tri': 'dòng xuất',
    'the_kho.dieu_chinh': 'chênh hai chiều',
    'the_kho.ton_cuoi': 'cửa hàng bật cho bán âm',
    'the_lo.so_luong': 'dòng xuất',
    'ton_kho.so_luong': 'cửa hàng bật cho bán âm',
    'ton_kho.gia_tri': 'theo tồn âm',
    'chung_tu_dong.gia_tri_von': 'phiếu kiểm kho thiếu hàng',
    'ca_lam.tien_phai_co': 'ca chi nhiều hơn thu',
    'bang_luong.doanh_thu': 'tháng chỉ có khách trả hàng',
    'bang_luong.hoa_hong': 'theo doanh thu âm',
    'nguoi_dung.ma2_buoc': 'mốc thời gian của mã hai bước, không phải tiền',
    'chung_tu_dong.ton_luc_dem': 'số trên sổ lúc đếm có thể đang âm',
  };
  it('3.4 số tiền, số lượng không âm do cơ sở dữ liệu chặn; cột được âm phải ghi lý do', async () => {
    const r = await m.db.q<{ cot: string }>(
      `select c.table_name || '.' || c.column_name as cot from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
        where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.data_type in ('bigint', 'numeric') and c.column_name not in ('stt', 'so', 'noi')
          and not exists (select 1 from pg_constraint k where k.contype = 'c' and k.conrelid = c.table_name::regclass and pg_get_constraintdef(k.oid) ~ ('\\m' || c.column_name || '\\M\\)? *(>|>=|between)'))
        order by 1`,
    );
    expect(r.map((x) => x.cot).filter((c) => !DUOC_AM[c])).toEqual([]);
  });

  const SO = ['chung_tu', 'chung_tu_dong', 'chung_tu_tp', 'chung_tu_khuyen_mai', 'chung_tu_voucher', 'gop_don', 'the_kho', 'the_lo', 'so_no', 'so_diem', 'phieu_quy', 'nhat_ky', 'tien_ve', 'khop_tien']; // biome-ignore format: gọn
  /** Bảng nối tới sổ mà vẫn sửa, xóa được, và vì sao. */
  const KHONG_LA_SO: Record<string, string> = {
    canh_bao_da_xem: 'mỗi người tự đánh dấu cảnh báo đã xem',
    danh_dau_sao: 'dấu sao mỗi người tự đánh',
    giao_hang: 'trạng thái giao đổi theo đường đi, mỗi lần đổi có nhật ký; tiền giao nằm ở sổ nợ và sổ quỹ',
    hoa_don_dien_tu: 'số hóa đơn điện tử gõ nhầm thì sửa được, có nhật ký',
    sua_chua: 'phiếu sửa chữa còn làm dở; tiền thu nằm ở sổ quỹ',
    tin_zalo: 'hàng chờ gửi tin cho khách',
    voucher: 'còn dùng được hay không; lần dùng nào giảm bao nhiêu nằm ở chung_tu_voucher',
  };
  it('3.18 bảng nào nối tới sổ thì cũng phải là sổ, nếu không thì ghi rõ vì sao', async () => {
    const r = await m.db.q<{ bang: string }>(
      `select distinct conrelid::regclass::text as bang from pg_constraint where contype = 'f' and confrelid = any (select x::regclass from unnest($1::text[]) x) order by 1`,
      [SO],
    );
    const bang = r.map((x) => x.bang);
    expect(bang.filter((x) => !SO.includes(x) && !KHONG_LA_SO[x])).toEqual([]);
    // Bảng miễn mà không còn nối tới sổ, hoặc đã thành sổ, thì bỏ khỏi danh sách miễn.
    expect(Object.keys(KHONG_LA_SO).filter((x) => !bang.includes(x) || SO.includes(x))).toEqual([]);
  });
  /** Cột của chứng từ đã chốt được đổi sau đó, và vì sao. */
  const DOI_DUOC: Record<string, string> = {
    'chung_tu.trang_thai': 'hủy, nhận hàng, đơn đặt giao dần',
    'chung_tu.huy_luc': 'lúc hủy',
    'chung_tu.huy_boi_id': 'người hủy',
    'chung_tu.huy_ly_do': 'lý do hủy',
    'chung_tu.nhan_luc': 'lúc chi nhánh kia nhận',
    'chung_tu.nhan_boi_id': 'người nhận',
    'chung_tu.coc_con': 'cọc đã dùng',
    'chung_tu.doi_cung_id': 'nối phiếu trả với hóa đơn đổi',
    'chung_tu.bang_gia_id': 'bảng giá bị xóa',
    'chung_tu.ghi_chu': 'ghi thêm cho phiếu đã lập, có nhật ký',
    'chung_tu.nguoi_ban_id': 'chọn nhầm người bán, có nhật ký',
    'chung_tu.giao_dat': 'chỉ được bỏ trống khi khách yêu cầu xóa dữ liệu',
    'chung_tu_dong.so_da_tra': 'số đã trả lại',
    'chung_tu_dong.tien_da_tra': 'tiền đã trả lại',
    'tien_ve.tai_khoan_id': 'tài khoản khai sau khi tin tới',
    'tien_ve.bo_qua_ly_do': 'lý do bỏ qua',
    'tien_ve.bo_qua_boi_id': 'người bỏ qua',
    'tien_ve.bo_qua_luc': 'lúc bỏ qua',
    'khop_tien.go_luc': 'lúc gỡ khớp',
    'phieu_quy.da_huy': 'đánh dấu đã có phiếu đảo',
    'phieu_quy.bang_luong_id': 'gỡ khỏi bảng lương bỏ chốt',
    'phieu_quy.nguoi': 'chỉ đổi thành "Khách đã xóa" khi khách yêu cầu xóa dữ liệu',
  };
  const KIEU: [RegExp, (c: string) => string][] = [
    [/char|text/, (c) => `coalesce(${c}, '') || 'x'`],
    [/timestamp/, (c) => `coalesce(${c}, now()) + interval '1 day'`],
    [/boolean/, (c) => `not ${c}`],
    [/uuid/, () => 'gen_random_uuid()'],
    [/date/, (c) => `coalesce(${c}, now()::date) + 1`],
    [/jsonb/, () => `'{"a":1}'::jsonb`],
    [/./, (c) => `coalesce(${c}, 0) + 1`],
  ];
  /** Một giá trị chắc chắn khác giá trị đang có của cột. */
  const khac = (c: string, k: string) => KIEU.find(([r]) => r.test(k))![1](c);
  it.each(SO)('3.18 sổ %s: cơ sở dữ liệu tự chặn sửa từng cột, xóa, xóa sạch', async (bang) => {
    const xong = `select id from chung_tu where trang_thai = 'hoan_thanh'`;
    const DK: Record<string, string> = {
      chung_tu: `where trang_thai = 'hoan_thanh'`,
      chung_tu_dong: `where chung_tu_id in (${xong})`,
      chung_tu_tp: `where dong_id in (select id from chung_tu_dong where chung_tu_id in (${xong}))`,
    };
    const dk = DK[bang] ?? '';
    const khoa1 = (await m.db.q<{ k: string }>(`select a.attname as k from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0] where i.indrelid = $1::regclass and i.indisprimary`, [bang]))[0]!.k; // biome-ignore format: gọn
    const [d] = await m.db.q(`select * from ${bang} ${dk} limit 1`);
    expect(d, 'phải có dòng thật để thử').toBeTruthy();
    const chan = (sql: string) => expect(m.db.q(sql, sql.includes('$1') ? [d![khoa1]] : []), sql).rejects.toMatchObject({ code: 'P0S02' });
    await chan(`delete from ${bang} where ${khoa1} = $1`);
    await chan(`truncate ${bang} cascade`);
    const cot = await m.db.q<{ c: string; k: string }>(
      `select column_name as c, data_type as k from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER'`, // cột tính sẵn thì không câu lệnh nào ghi vào được
      [bang],
    );
    let thu = 0;
    for (const { c, k } of cot) {
      if (DOI_DUOC[`${bang}.${c}`]) continue;
      const moi = khac(c, k);
      await chan(`update ${bang} set ${c} = ${moi} where ${khoa1} = $1`);
      thu++;
    }
    expect(thu).toBeGreaterThanOrEqual(Math.min(4, cot.length));
  });
  it('2.4 hóa đơn đã chốt không đưa về tạm, đã hủy không mở lại, kể cả khi sửa thẳng trong cơ sở dữ liệu', async () => {
    const [h] = await m.db.q(`select id from chung_tu where loai = 'HD' and trang_thai = 'hoan_thanh' limit 1`);
    await expect(m.db.q(`update chung_tu set trang_thai = 'tam' where id = $1`, [h!.id])).rejects.toMatchObject({ code: 'P0S02' });
    const [x] = await m.db.q(`select id from chung_tu where loai = 'HD' and trang_thai = 'huy' limit 1`);
    await expect(m.db.q(`update chung_tu set trang_thai = 'hoan_thanh' where id = $1`, [x!.id])).rejects.toMatchObject({ code: 'P0S02' });
  });

  describe('3.18 mã chương trình ghi sai thì cơ sở dữ liệu không nhận', () => {
    const chung = async (t: Tx, o: Record<string, unknown> = {}) => {
      const d = { khoa_lap: khoa(), loai: 'HD', ma: `SAI${khoa()}`, trang_thai: 'hoan_thanh', chi_nhanh_id: b.cn, nguoi_tao_id: (await t.q('select id from nguoi_dung limit 1'))[0]!.id, tien_hang: 1000, tong: 1000, da_tra: 1000, ...o }; // biome-ignore format: gọn
      const k = Object.keys(d);
      const [r] = await t.q(
        `insert into chung_tu (${k.join(',')}) values (${k.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
        Object.values(d),
      );
      return r!.id as string;
    };
    const dongHang = (t: Tx, id: string, tien = 1000) =>
      t.q(`insert into chung_tu_dong (chung_tu_id, thu_tu, hang_hoa_id, don_vi_id, ten_don_vi, quy_doi, so_luong, don_gia, thanh_tien) values ($1, 0, $2, $3, 'cái', 1, 1, $4, $4)`, [id, b.n.hang.id, b.n.hang.dv, tien]); // biome-ignore format: gọn
    const thu = async (t: Tx, id: string, n: number) =>
      t.q(`insert into phieu_quy (khoa_lap, ma, chi_nhanh_id, tai_khoan_id, chieu, so_tien, loai, chung_tu_id, nguoi_tao_id) select $1, $2, $3, k.id, 'thu', $4, 'ban_hang', $5, n.id from tai_khoan_quy k, nguoi_dung n where k.loai = 'tien_mat' limit 1`, [khoa(), `PS${khoa()}`, b.cn, n, id]); // biome-ignore format: gọn
    const hong: [string, (t: Tx) => Promise<unknown>][] = [
      ['hóa đơn không có dòng nào', async (t) => thu(t, await chung(t), 1000)],
      ['tổng khác tổng các dòng', async (t) => { const id = await chung(t); await dongHang(t, id, 900); await thu(t, id, 1000); }],
      ['đã trả mà không có phiếu thu', async (t) => { await dongHang(t, await chung(t)); }],
      ['phiếu thu thiếu tiền', async (t) => { const id = await chung(t); await dongHang(t, id); await thu(t, id, 999); }],
      ['còn nợ mà không ghi sổ nợ', async (t) => { const id = await chung(t, { doi_tac_id: b.n.khach, da_tra: 0 }); await dongHang(t, id); }],
      ['sửa tay số tồn', (t) => t.q('update ton_kho set so_luong = so_luong + 1 where hang_hoa_id = $1', [b.n.hang.id])],
      ['sửa tay số nợ', (t) => t.q('update doi_tac set no = no + 1 where id = $1', [b.n.khach])],
      ['ghi thẻ kho mà quên cập nhật tồn', (t) => t.q(`insert into the_kho (chi_nhanh_id, hang_hoa_id, loai, so_luong, gia_von, gia_tri, ton_cuoi) values ($1, $2, 'nhap', 1, 0, 0, 1)`, [b.cn, b.n.hang.id])],
      ['ghi sổ nợ mà quên cập nhật số dư', (t) => t.q(`insert into so_no (doi_tac_id, loai, so_tien, du_cuoi) values ($1, 'dieu_chinh', 5, 5)`, [b.n.khach])],
    ]; // biome-ignore format: gọn
    it.each(hong)('%s', async (_, viec) => {
      const dem = async () => (await m.db.q('select (select count(*)::int from chung_tu) a, (select count(*)::int from phieu_quy) b, (select count(*)::int from so_no) c, (select count(*)::int from the_kho) d'))[0]; // biome-ignore format: gọn
      const truoc = await dem();
      await expect(m.db.tx(viec)).rejects.toMatchObject({ code: 'P0S03' });
      expect(await dem()).toEqual(truoc);
    });
    it('chứng từ đã ghi thì không thêm được dòng hàng, thành phần, khuyến mại, voucher, kể cả dòng 0 đồng; phiếu tạm thì vẫn sửa, xóa được', async () => {
      const tp = (t: Tx, dong: string) => t.q('insert into chung_tu_tp (dong_id, hang_hoa_id, so_luong, gia_tri) values ($1, $2, 1, 0)', [dong, b.n.hang.id]); // biome-ignore format: gọn
      for (const tt of ['hoan_thanh', 'huy']) {
        const [d] = await m.db.q(`select d.id, d.chung_tu_id as ct from chung_tu_dong d join chung_tu c on c.id = d.chung_tu_id where c.trang_thai = $1 limit 1`, [tt]); // biome-ignore format: gọn
        await expect(dongHang(m.db, d!.ct as string, 0), tt).rejects.toMatchObject({ code: 'P0S02' });
        await expect(tp(m.db, d!.id as string), tt).rejects.toMatchObject({ code: 'P0S02' });
        for (const [bang, sang] of [['chung_tu_khuyen_mai', 'khuyen_mai'], ['chung_tu_voucher', 'voucher']]) // biome-ignore format: gọn
          await expect(m.db.q(`insert into ${bang} (chung_tu_id, ${sang}_id, giam) select $1, id, 0 from ${sang} limit 1`, [d!.ct]), `${bang} ${tt}`).rejects.toMatchObject({ code: 'P0S02' }); // biome-ignore format: gọn
      }
      const id = await m.db.tx((t) => chung(t, { trang_thai: 'tam', tien_hang: 0, tong: 0, da_tra: 0 }));
      await dongHang(m.db, id, 0);
      const [d] = await m.db.q('select id from chung_tu_dong where chung_tu_id = $1', [id]);
      await tp(m.db, d!.id as string);
      await m.db.q('delete from chung_tu where id = $1', [id]);
      expect(await m.db.q('select 1 from chung_tu_tp where dong_id = $1', [d!.id])).toEqual([]);
    });
    it('ghi đúng thì nhận', async () => {
      await m.db.tx(async (t) => {
        const id = await chung(t);
        await dongHang(t, id);
        await thu(t, id, 1000);
      });
    });
  });
});

describe('3.15 migration an toàn', () => {
  const CAM: [string, RegExp][] = [
    ['xóa bảng', /\bdrop\s+table\b/i],
    ['xóa cột', /\bdrop\s+column\b/i],
    ['đổi kiểu cột', /\balter\s+column\s+\w+\s+(set\s+data\s+)?type\b/i],
    ['bắt buộc có giá trị mà không có mặc định', /\badd\s+column\s+(?![^,;]*\bdefault\b)[^,;]*\bnot\s+null\b/i],
    ['bắt buộc cột đang có', /\balter\s+column\s+\w+\s+set\s+not\s+null\b/i],
    ['xóa dữ liệu', /^\s*delete\s+from\b/im],
    ['xóa sạch bảng', /^\s*truncate\b/im],
    ['đổi tên', /\brename\s+(to|column)\b/i],
  ];
  /** Câu nguy hiểm đã qua, làm trước khi cửa hàng có dữ liệu thật. Danh sách này đóng, không thêm. */
  const DA_QUA = [
    '0003_day_du.sql: xóa cột (alter table nguoi_dung drop column luong_cong, drop column hoa_hong)',
    '0003_day_du.sql: đổi tên (alter table cham_cong rename column nguoi_dung_id to nhan_vien_id)',
    '0003_day_du.sql: đổi tên (alter table bang_luong rename column nguoi_dung_id to nhan_vien_id)',
    '0003_day_du.sql: đổi tên (alter table bang_luong rename column luong_cong to muc_luong)',
    '0003_day_du.sql: xóa cột (alter table bang_luong drop column phieu_id)',
    '0004_bao_mat.sql: xóa bảng (drop table phien)',
  ];
  const soi = (ten: string, sql: string) =>
    tachLenh(sql)
      .filter((l) => !/^create (or replace )?function/i.test(l))
      .flatMap((l) => CAM.filter(([, r]) => r.test(l)).map(([v]) => `${ten}: ${v} (${l.replace(/\s+/g, ' ').slice(0, 90)})`));
  it('không tệp nào có câu nguy hiểm ngoài sáu câu cũ', () => {
    expect(TEP.flatMap((t) => soi(t, readFileSync(new URL(t, THU_MUC), 'utf8')))).toEqual(DA_QUA);
  });
  it('bộ soi bắt được từng loại câu nguy hiểm', () => {
    const xau = [
      'drop table hang_hoa;', 'alter table a drop column b;', 'alter table a alter column b type int;', 'alter table a add column b int not null;', 'alter table a alter column b set not null;', 'delete from hang_hoa;', 'truncate so_no;', 'alter table a rename to b;',
    ]; // biome-ignore format: gọn
    for (const x of xau) expect(soi('x', x), x).toHaveLength(1);
    expect(soi('x', 'alter table a add column b int not null default 0;')).toEqual([]);
  });
  it('tệp đánh số liên tục, không trùng số', () => {
    expect(TEP.map((t) => Number(t.slice(0, 4)))).toEqual(TEP.map((_, i) => i + 1));
  });
});

describe('3.11 nâng cấp khi đang có dữ liệu', () => {
  // Dữ liệu viết theo lược đồ đầu tiên, rồi đặt vào từng phiên bản cũ và nâng lên bản mới nhất.
  const cu = async (db: Db) => {
    const mk = await taoMatKhau(MK);
    await db.tx(async (t) => {
      const q = async (sql: string, ts: unknown[] = []) => (await t.q(sql, ts))[0] as Record<string, string>;
      const cn = (await q(`insert into chi_nhanh (ten) values ('Cũ') returning id`)).id;
      await q(`insert into vai_tro (ma, ten, quyen) values ('chu', 'Chủ', '{}'), ('quan_ly', 'Quản lý', '{ban.tao}'), ('thu_ngan', 'Thu ngân', '{ban.tao}'), ('kho', 'Kho', '{}') on conflict do nothing`); // biome-ignore format: gọn
      const nd = (await q(`insert into nguoi_dung (ten_dang_nhap, ten, mat_khau, vai_tro) values ('chucu', 'Chủ cũ', $1, 'chu') returning id`, [mk]))
        .id;
      await q('insert into nguoi_dung_chi_nhanh values ($1, $2)', [nd, cn]);
      const tk = (await q(`insert into tai_khoan_quy (loai, ten) values ('tien_mat', 'Tiền mặt') returning id`)).id;
      const h = (await q(`insert into hang_hoa (ma, ten, ten_tim) values ('SP1', 'Bugi', 'bugi') returning id`)).id;
      const dv = (await q(`insert into don_vi_tinh (hang_hoa_id, ten, gia_ban, la_goc) values ($1, 'cái', 50000, true) returning id`, [h])).id;
      const kh = (await q(`insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, no) values ('khach', $1, 'KH1', 'Anh Ba', 'anh ba', 30000) returning id`, [cn])).id; // biome-ignore format: gọn
      const hd = (await q(`insert into chung_tu (khoa_lap, loai, ma, trang_thai, chi_nhanh_id, doi_tac_id, nguoi_tao_id, nguoi_ban_id, tien_hang, tong, da_tra, khach_dua, thoi_gian) values (gen_random_uuid(), 'HD', 'HD000001', 'hoan_thanh', $1, $2, $3, $3, 100000, 100000, 70000, 70000, now() - interval '2 days') returning id`, [cn, kh, nd])).id; // biome-ignore format: gọn
      await q(`insert into chung_tu_dong (chung_tu_id, thu_tu, hang_hoa_id, don_vi_id, ten_don_vi, quy_doi, so_luong, don_gia, thanh_tien, gia_tri_von) values ($1, 0, $2, $3, 'cái', 1, 2, 50000, 100000, 60000)`, [hd, h, dv]); // biome-ignore format: gọn
      await q('insert into ton_kho values ($1, $2, 8, 240000, 30000)', [cn, h]);
      await q(`insert into the_kho (chi_nhanh_id, hang_hoa_id, loai, so_luong, gia_von, gia_tri, ton_cuoi) values ($1, $2, 'dau_ky', 10, 30000, 300000, 10)`, [cn, h]); // biome-ignore format: gọn
      await q(`insert into the_kho (chi_nhanh_id, hang_hoa_id, loai, chung_tu_id, ma_chung_tu, so_luong, gia_gd, gia_von, gia_tri, ton_cuoi) values ($1, $2, 'ban', $3, 'HD000001', -2, 50000, 30000, -60000, 8)`, [cn, h, hd]); // biome-ignore format: gọn
      await q(`insert into phieu_quy (khoa_lap, ma, chi_nhanh_id, tai_khoan_id, chieu, so_tien, loai, doi_tac_id, chung_tu_id, nguoi_tao_id) values (gen_random_uuid(), 'PT000001', $1, $2, 'thu', 70000, 'ban_hang', $3, $4, $5)`, [cn, tk, kh, hd, nd]); // biome-ignore format: gọn
      await q(`insert into so_no (doi_tac_id, loai, chung_tu_id, ma, so_tien, du_cuoi) values ($1, 'ban_hang', $2, 'HD000001', 30000, 30000)`, [
        kh,
        hd,
      ]);
      await q(`insert into bo_dem values ('HD', 1), ('PT', 1), ('SP', 1), ('KH', 1)`);
      await q(`insert into nhat_ky (nguoi_dung_id, chi_nhanh_id, viec, mo_ta, chung_tu_id) values ($1, $2, 'ban_hang', 'Bán hóa đơn HD000001', $3)`, [
        nd,
        cn,
        hd,
      ]);
    });
  };
  const BANG = ['chi_nhanh', 'nguoi_dung', 'hang_hoa', 'don_vi_tinh', 'doi_tac', 'chung_tu', 'chung_tu_dong', 'ton_kho', 'the_kho', 'phieu_quy', 'so_no', 'nhat_ky', 'bo_dem', 'tai_khoan_quy']; // biome-ignore format: gọn
  const chup = async (db: Db) => Object.fromEntries(await Promise.all(BANG.map(async (b) => [b, (await db.q<{ d: Record<string, unknown> }>(`select to_jsonb(x) as d from ${b} x`)).map((r) => r.d)] as const))); // biome-ignore format: gọn

  it.each(TEP.slice(0, -1).map((t) => t.slice(0, 4)))(
    'từ bản %s lên bản mới nhất: dữ liệu cũ còn nguyên, sổ khớp, hóa đơn cũ hủy được',
    async (ban) => {
      const db = await moDb({ toi: ban });
      try {
        await cu(db);
        const truoc = await chup(db);
        await nangCap(db);
        const sau = await chup(db);
        for (const b of BANG) {
          if (b === 'bo_dem')
            expect(sau[b], b).toEqual(expect.arrayContaining(truoc[b]!)); // bản mới thêm bộ đếm mới
          else expect(sau[b]!.length, b).toBe(truoc[b]!.length);
          if (b === 'bo_dem') continue;
          truoc[b]!.forEach((d: Record<string, unknown>, i: number) => {
            const moi = sau[b]![i] as Record<string, unknown>;
            const chung = Object.keys(d).filter((k) => k in moi);
            expect(Object.fromEntries(chung.map((k) => [k, moi[k]])), b).toEqual(Object.fromEntries(chung.map((k) => [k, d[k]])));
          });
        }
        await khoiTao(db);
        await kiemSo(db);
        expect((await doiSoat(db)).flatMap((x) => x.lech)).toEqual([]);
        const app = taoApp(db, { cauHinh: CAU_HINH });
        const dau = { 'x-ung-dung': '1', 'content-type': 'application/json' };
        const v = await app.request('/api/dang-nhap', { method: 'POST', headers: dau, body: JSON.stringify({ ten_dang_nhap: 'chucu', mat_khau: MK }) }, tuMay('10.9.9.9')); // biome-ignore format: gọn
        expect(v.status).toBe(200);
        const [cn] = await db.q<{ id: string }>('select id from chi_nhanh');
        const goi = (url: string, body?: unknown) => app.request(url, { method: body ? 'POST' : 'GET', headers: { ...dau, cookie: cookie(v), 'x-chi-nhanh': cn!.id }, body: body ? JSON.stringify(body) : undefined }); // biome-ignore format: gọn
        const hd = truoc.chung_tu![0] as { id: string };
        expect((await goi(`/api/chung-tu/${hd.id}`)).status).toBe(200);
        const huy = await goi(`/api/chung-tu/${hd.id}/huy`, HUY);
        expect([huy.status, await huy.json()]).toEqual([200, expect.anything()]);
        const [k] = await db.q('select k.so_luong, d.no from ton_kho k, doi_tac d');
        expect([Number(k!.so_luong), k!.no]).toEqual([10, 0]);
        await kiemSo(db);
      } finally {
        await db.dong();
      }
    },
  );
});
