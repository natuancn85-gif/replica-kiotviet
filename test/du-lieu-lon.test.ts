// 4.3, 7.5, 7.9: dữ liệu bằng ba năm bán hàng, 12.000 mặt hàng, hơn 110.000 dòng sổ kho, 40.000 hóa đơn.
// Tìm hàng dưới 0,5 giây; mọi trang, mọi báo cáo dưới 2 giây; các lệnh chính dưới 0,5 giây. Vượt là đỏ.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '../server/db.ts';
import { dung, homNay, khoa, kiemSo, type May, tm } from './giup.ts';
import { type Bo, banMau, bo, GHI, moiDuong, XEM } from './mau-lenh.ts';

const SO_HANG = 12_000;
const SO_KHACH = 5_000;
const SO_HD = 40_000;
const TU = `${Number(homNay().slice(0, 4)) - 3}${homNay().slice(4)}`;

/** Nạp thẳng bằng SQL cho nhanh; số liệu được tính sao cho mọi sổ vẫn khớp, và được kiểm lại bằng kiemSo. */
async function napLon(t: Tx, cn: string) {
  await t.q('set local session_replication_role = replica');
  const [{ id: nguoi }] = (await t.q(`select id from nguoi_dung where ten_dang_nhap = 'chu'`)) as [{ id: string }];
  const [{ id: tk }] = (await t.q(`select id from tai_khoan_quy where loai = 'tien_mat' limit 1`)) as [{ id: string }];
  await t.q(`create temp table lh on commit drop as select i, gen_random_uuid() as id, gen_random_uuid() as dv, 1000 + (i % 500) * 10 as von, 2000 + (i % 500) * 20 as gia from generate_series(1, ${SO_HANG}) i`); // biome-ignore format: gọn
  await t.q(`create temp table lk on commit drop as select i, gen_random_uuid() as id from generate_series(1, ${SO_KHACH}) i`);
  // Mỗi hóa đơn 1 đến 4 dòng, rải đều ba năm; cứ 4 hóa đơn thì 1 hóa đơn ghi nợ cho khách quen.
  await t.q(`create temp table lc on commit drop as select i, gen_random_uuid() as id, now() - interval '3 years' + (i * interval '3 years' / ${SO_HD + 1}) as luc, i % 4 = 0 as chiu from generate_series(1, ${SO_HD}) i`); // biome-ignore format: gọn
  await t.q(`create temp table ld on commit drop as select c.i, j, gen_random_uuid() as id, 1 + ((c.i * 7919 + j * 104729) % ${SO_HANG}) as h, 1 + (c.i + j) % 3 as sl from lc c, generate_series(1, 1 + c.i % 4) j`); // biome-ignore format: gọn
  for (const x of ['create index on ld (i)', 'create index on lh (i)', 'analyze ld', 'analyze lh', 'analyze lc']) await t.q(x);
  await t.q(`insert into nhom_hang (ten) select 'Nhóm lớn ' || i from generate_series(1, 40) i`);
  await t.q(`insert into hang_hoa (id, ma, ten, ten_tim, nhom_id) select id, 'LON' || i, 'Mặt hàng số ' || i, 'mat hang so ' || i || ' lon' || i, (select id from nhom_hang where ten = 'Nhóm lớn ' || (1 + lh.i % 40)) from lh`); // biome-ignore format: gọn
  await t.q(
    `insert into don_vi_tinh (id, hang_hoa_id, ten, gia_ban, ma_vach, la_goc) select dv, id, 'cái', gia, '893' || lpad(i::text, 10, '0'), true from lh`,
  );
  await t.q(`insert into doi_tac (id, loai, chi_nhanh_id, ma, ten, ten_tim, sdt) select id, 'khach', $1, 'KL' || i, 'Khách lớn ' || i, 'khach lon ' || i || ' 07' || lpad(i::text, 8, '0'), '07' || lpad(i::text, 8, '0') from lk`, [cn]); // biome-ignore format: gọn
  // Phiếu nhập đầu kỳ: 120 phiếu, mỗi phiếu 100 mặt hàng, mỗi mặt hàng 1.000 cái, trả đủ tiền.
  await t.q(`create temp table lp on commit drop as select p, gen_random_uuid() as id, (select sum(von) * 1000 from lh where (lh.i - 1) / 100 = p)::bigint as tong from generate_series(0, ${SO_HANG / 100 - 1}) p`); // biome-ignore format: gọn
  await t.q(`insert into chung_tu (id, khoa_lap, loai, ma, trang_thai, chi_nhanh_id, nguoi_tao_id, thoi_gian, tien_hang, tong, da_tra) select id, gen_random_uuid(), 'PN', 'PNL' || p, 'hoan_thanh', $1, $2, now() - interval '1100 days', tong, tong, tong from lp`, [cn, nguoi]); // biome-ignore format: gọn
  await t.q(`insert into chung_tu_dong (id, chung_tu_id, thu_tu, hang_hoa_id, don_vi_id, ten_don_vi, quy_doi, so_luong, don_gia, thanh_tien, gia_tri_von) select gen_random_uuid(), p.id, h.i, h.id, h.dv, 'cái', 1, 1000, von, von * 1000, von * 1000 from lh h join lp p on p.p = (h.i - 1) / 100`); // biome-ignore format: gọn
  await t.q(`insert into the_kho (chi_nhanh_id, hang_hoa_id, loai, chung_tu_id, ma_chung_tu, so_luong, gia_gd, gia_von, gia_tri, ton_cuoi, thoi_gian) select $1, h.id, 'nhap', p.id, 'PNL' || p.p, 1000, von, von, von * 1000, 1000, now() - interval '1100 days' from lh h join lp p on p.p = (h.i - 1) / 100`, [cn]); // biome-ignore format: gọn
  await t.q(`insert into phieu_quy (khoa_lap, ma, chi_nhanh_id, tai_khoan_id, chieu, so_tien, loai, chung_tu_id, nguoi_tao_id, thoi_gian) select gen_random_uuid(), 'PCL' || p, $1, $2, 'chi', tong, 'nhap_hang', id, $3, now() - interval '1100 days' from lp`, [cn, tk, nguoi]); // biome-ignore format: gọn
  // Hóa đơn.
  await t.q(`create temp table lt on commit drop as select ld.i, sum(sl * gia)::bigint as tong from ld join lh on lh.i = ld.h group by 1`);
  await t.q(`insert into chung_tu (id, khoa_lap, loai, ma, trang_thai, chi_nhanh_id, doi_tac_id, nguoi_tao_id, nguoi_ban_id, thoi_gian, tao_luc, tien_hang, tong, da_tra) select c.id, gen_random_uuid(), 'HD', 'HDL' || c.i, 'hoan_thanh', $1, case when chiu then (select id from lk where lk.i = 1 + c.i % ${SO_KHACH}) end, $2, $2, luc, luc, tong, tong, case when chiu then 0 else tong end from lc c join lt on lt.i = c.i`, [cn, nguoi]); // biome-ignore format: gọn
  await t.q(`insert into chung_tu_dong (id, chung_tu_id, thu_tu, hang_hoa_id, don_vi_id, ten_don_vi, quy_doi, so_luong, don_gia, thanh_tien, gia_tri_von) select ld.id, c.id, j, h.id, h.dv, 'cái', 1, sl, gia, sl * gia, sl * von from ld join lc c on c.i = ld.i join lh h on h.i = ld.h`); // biome-ignore format: gọn
  await t.q(`insert into the_kho (chi_nhanh_id, hang_hoa_id, loai, chung_tu_id, ma_chung_tu, so_luong, gia_gd, gia_von, gia_tri, ton_cuoi, thoi_gian) select $1, h.id, 'ban', c.id, 'HDL' || c.i, -sl, gia, von, -sl * von, 1000 - sum(sl) over (partition by ld.h order by c.i, j), luc from ld join lc c on c.i = ld.i join lh h on h.i = ld.h order by c.i, j`, [cn]); // biome-ignore format: gọn
  await t.q(`insert into ton_kho (chi_nhanh_id, hang_hoa_id, so_luong, gia_tri, gia_von) select $1, h.id, 1000 - coalesce(b.sl, 0), (1000 - coalesce(b.sl, 0)) * von, von from lh h left join (select h, sum(sl) as sl from ld group by 1) b on b.h = h.i`, [cn]); // biome-ignore format: gọn
  await t.q(`insert into phieu_quy (khoa_lap, ma, chi_nhanh_id, tai_khoan_id, chieu, so_tien, loai, chung_tu_id, nguoi_tao_id, thoi_gian) select gen_random_uuid(), 'PTL' || c.i, $1, $2, 'thu', tong, 'ban_hang', c.id, $3, luc from lc c join lt on lt.i = c.i where not chiu`, [cn, tk, nguoi]); // biome-ignore format: gọn
  await t.q(`insert into so_no (doi_tac_id, loai, chung_tu_id, ma, so_tien, du_cuoi, thoi_gian) select k.id, 'ban_hang', c.id, 'HDL' || c.i, tong, sum(tong) over (partition by k.i order by c.i), luc from lc c join lt on lt.i = c.i join lk k on k.i = 1 + c.i % ${SO_KHACH} where chiu order by c.i`); // biome-ignore format: gọn
  await t.q(
    `update doi_tac d set no = s.no from (select doi_tac_id, sum(so_tien) as no from so_no where ma like 'HDL%' group by 1) s where s.doi_tac_id = d.id`,
  );
}

describe.skipIf(!process.env.TEST_DATABASE_URL)('dữ liệu ba năm', () => {
  let m: May;
  let b: Bo;
  beforeAll(async () => {
    m = await dung();
    b = await bo(m);
    await m.db.tx((t) => napLon(t, m.a));
    await m.db.q('analyze');
  }, 300_000);
  afterAll(() => m.don());

  /** Trung vị của 5 lần, bỏ nhiễu do máy bận. */
  const do_ = async (lam: () => Promise<unknown>) => {
    const ds: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      await lam();
      ds.push(performance.now() - t);
    }
    return Math.round(ds.sort((x, y) => x - y)[2]!);
  };

  it('đủ cỡ và mọi sổ khớp nhau', async () => {
    const [r] = await m.db.q(
      'select (select count(*) from hang_hoa)::int as hang, (select count(*) from the_kho)::int as so, (select count(*) from chung_tu)::int as phieu',
    );
    expect(r!.hang).toBeGreaterThanOrEqual(10_000);
    expect(r!.so).toBeGreaterThanOrEqual(100_000);
    expect(r!.phieu).toBeGreaterThanOrEqual(SO_HD);
    await kiemSo(m.db);
  });

  it('tìm hàng dưới 0,5 giây với mọi kiểu gõ', async () => {
    const lau: string[] = [];
    for (const q of ['mat hang', 'mặt hàng số 11', '9999', 'LON777', '8930000005000', 'khong co gi', 'm', 'so 1 2 3', '%', ''])
      for (const u of [`/api/hang-hoa/tim?q=${encodeURIComponent(q)}`, `/api/hang-hoa?q=${encodeURIComponent(q)}`]) {
        const ms = await do_(() => b.chu.get(u));
        if (ms >= 500) lau.push(`${u}: ${ms} ms`);
      }
    expect(lau).toEqual([]);
  });

  it('mọi đường xem, kể cả báo cáo cả ba năm, dưới 2 giây', async () => {
    const lau: string[] = [];
    const bang: [string, number][] = [];
    for (const d of moiDuong(m.app).filter((x) => x.startsWith('GET ') && XEM[x])) {
      let u = await XEM[d]!(b);
      if (u.includes('tu=')) u = u.replace(/tu=[^&]*/, `tu=${TU}`);
      // Lịch làm chỉ xem được tối đa vài tuần một lần.
      if (d.endsWith('/lich-lam') || d.endsWith('/lich-lam/du-kien')) u = `${d.slice(4)}?tu=${homNay()}&den=${homNay()}`;
      const ms = await do_(() => b.chu.get(u));
      bang.push([d, ms]);
      if (ms >= 2000) lau.push(`${u}: ${ms} ms`);
    }
    const BAO_CAO = [
      ...['ngay', 'thang', 'hang', 'nhom', 'nhan_vien', 'khach'].map((theo) => `ban-hang?theo=${theo}`),
      ...['khach', 'nhan_vien'].flatMap((theo) => ['hang', 'nguoi'].map((xep) => `hang-ban?theo=${theo}&xep=${xep}`)),
      'hang-ban?theo=khach&q=so 11&gop=1&bang_gia=chung&kieu_ban=tai_quay&phuong_thuc=tien_mat',
      'phieu-ban?loai=HD&kieu_ban=tai_quay&bang_gia=chung',
      'cuoi-ngay?phuong_thuc=tien_mat&kieu_ban=tai_quay',
      'hang-nhap?xep=hang&gop=1',
      'kho-chi-tiet?q=mat hang&gop=1',
      'gia-tri-kho?gop=1',
      'dat-hang?theo=don',
    ];
    for (const b1 of BAO_CAO) {
      const u = `/api/bao-cao/${b1}&tu=${TU}&den=${homNay()}`;
      const r = await b.chu.thu('GET', u);
      if (r.status !== 200) continue;
      const ms = await do_(() => b.chu.get(u));
      bang.push([u, ms]);
      if (ms >= 2000) lau.push(`${u}: ${ms} ms`);
    }
    if (process.env.IN_THOI_GIAN) process.stderr.write(`${bang.sort((x, y) => y[1] - x[1]).slice(0, 15).map(([d, ms]) => `${ms} ms  ${d}`).join('\n')}\n`); // biome-ignore format: gọn
    expect(bang.length).toBeGreaterThan(55);
    expect(lau).toEqual([]);
  }, 300_000);

  it('bảng kê thuế quá dài thì nói rõ là bị cắt, còn bảng tổng vẫn tính đủ', async () => {
    const ke = (tu: string) => b.chu.get(`/api/thue/bang-ke?tu=${tu}&den=${homNay()}`);
    const dai = await ke(TU);
    const cong = (r: { dong: { tong: number }[] }) => r.dong.reduce((a, d) => a + d.tong, 0);
    expect([dai.dong.length, dai.con_nua]).toEqual([20_000, true]);
    expect(cong(dai)).toBeLessThan(dai.tong.tong);
    const ngan = await ke(new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10));
    expect(ngan.con_nua).toBe(false);
    expect(cong(ngan)).toBe(ngan.tong.tong);
  });

  it('báo cáo cả ba năm không mượn bộ nhớ dùng chung của máy chủ dữ liệu, nên nhiều người mở cùng lúc không bị lỗi', async () => {
    const goc = m.db.q;
    const cau: [string, unknown[] | undefined][] = [];
    m.db.q = (x, t) => {
      cau.push([x, t]);
      return goc.call(m.db, x, t) as Promise<never[]>;
    };
    try {
      for (const u of ['bao-cao/tong-quan', 'bao-cao/cuoi-ngay', 'phan-tich/kinh-doanh']) await b.chu.get(`/api/${u}?tu=${TU}&den=${homNay()}`);
    } finally {
      m.db.q = goc;
    }
    const doc = cau.filter(([x]) => /^\s*(select|with)\b/i.test(x));
    expect(doc.length).toBeGreaterThan(5);
    for (const [x, t] of doc) expect(JSON.stringify(await m.db.q(`explain ${x}`, t)), x).not.toContain('Gather');
  });

  it('danh sách luôn chia trang: không đường nào trả quá 200 dòng khi không xin thêm', async () => {
    const nhieu: string[] = [];
    // Ba bản lưu cho lúc mất mạng cố ý lấy hết; bảng giá theo hàng có trang riêng.
    const HET = ['GET /api/ban-luu/gia', 'GET /api/ban-luu/hang', 'GET /api/ban-luu/khach'];
    const dem = (x: unknown): number => (Array.isArray(x) ? x.length : x && typeof x === 'object' ? Math.max(0, ...Object.values(x).map(dem)) : 0);
    for (const d of moiDuong(m.app).filter((x) => x.startsWith('GET ') && XEM[x] && !HET.includes(x))) {
      const n = dem(await b.chu.get(await XEM[d]!(b)));
      if (n > 200) nhieu.push(`${d}: ${n} dòng`);
    }
    expect(nhieu).toEqual([]);
  });

  it('bán, nhập, trả, thu nợ dưới 0,5 giây', async () => {
    const [h] = await m.db.q(`select d.id from don_vi_tinh d where ma_vach = '8930000005000'`);
    const [k] = await m.db.q(`select id from doi_tac where ma = 'KL5'`);
    const dong = [{ don_vi_id: h!.id, so_luong: 1, don_gia: 5000 }];
    const lenh: Record<string, () => Promise<unknown>> = {
      'bán hàng': () => b.chu.post('/api/ban-hang', { khoa_lap: khoa(), dong, thanh_toan: tm(5000) }),
      'nhập hàng': () => b.chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: b.n.ncc, dong }),
      'trả hàng': async () => {
        const l = await GHI['POST /api/tra-hang']!(b);
        return b.chu.post(l.url, l.body);
      },
      'thu nợ': async () => {
        const l = await GHI['POST /api/doi-tac/:id/thanh-toan']!(b);
        return b.chu.post(l.url, l.body);
      },
      'tính thử nợ khách lớn': () => b.chu.get(`/api/doi-tac/${k!.id}/so-no`),
    };
    const ra: Record<string, number> = {};
    for (const [ten, lam] of Object.entries(lenh)) ra[ten] = await do_(lam);
    expect(Object.entries(ra).filter(([, ms]) => ms >= 500)).toEqual([]);
  });

  it('gõ đủ mã phiếu và sửa hóa đơn tìm thẳng theo mã gốc, không đọc hết 40.000 hóa đơn', async () => {
    const hd = await b.chu.post('/api/ban-hang', banMau(b));
    const { q, tx } = m.db;
    const cau: [string, unknown[]][] = [];
    const nho = (x: string, t?: unknown[]) => {
      if (x.includes('split_part')) cau.push([x, [...(t ?? [])]]);
    };
    m.db.q = (x, t) => {
      nho(x, t);
      return q.call(m.db, x, t) as Promise<never[]>;
    };
    m.db.tx = (viec) =>
      tx.call(m.db, (k) =>
        viec({
          q: (x, t) => {
            nho(x, t);
            return k.q(x, t) as Promise<never[]>;
          },
        }),
      ) as Promise<never>;
    try {
      expect((await b.chu.post('/api/ban-hang', banMau(b, { thay_cho_id: hd.id }))).ma).toBe(`${hd.ma}.01`);
      const ds = await b.chu.get(`/api/chung-tu?loai=HD&tu=${TU}&den=${TU}&q=${hd.ma}`);
      expect(ds.dong.map((d: { ma: string }) => d.ma)).toEqual([`${hd.ma}.01`, hd.ma]);
    } finally {
      Object.assign(m.db, { q, tx });
    }
    expect(cau.length).toBeGreaterThanOrEqual(2);
    for (const [x, t] of cau) expect(JSON.stringify(await m.db.q(`explain ${x}`, t)), x).toContain('Index Cond: (split_part(');
  });

  it('báo cáo nặng không làm treo quầy: đang chạy 6 báo cáo ba năm vẫn bán được dưới 1 giây', async () => {
    const [h] = await m.db.q(`select d.id from don_vi_tinh d where ma_vach = '8930000005000'`);
    const nang = Promise.all(
      ['ban-hang?theo=hang&', 'kho?', 'tai-chinh?', 'cong-no?', 'tong-quan?', 'cuoi-ngay?'].map((x) =>
        b.chu.get(`/api/bao-cao/${x}tu=${TU}&den=${homNay()}`),
      ),
    );
    const t = performance.now();
    await b.chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h!.id, so_luong: 1, don_gia: 5000 }], thanh_toan: tm(5000) });
    const ms = performance.now() - t;
    await nang;
    expect(ms).toBeLessThan(1000);
  });

  it('cột dùng để tìm, lọc và nối đều có chỉ mục: mọi khóa ngoại của bảng lớn', async () => {
    const thieu = await m.db.q(`
      select c.conrelid::regclass::text || '.' || a.attname as cot from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.conrelid::regclass::text in ('chung_tu','chung_tu_dong','the_kho','so_no','phieu_quy','so_diem','the_lo','hang_hoa','don_vi_tinh')
        and a.attname in ('chung_tu_id','hang_hoa_id','doi_tac_id','goc_id','dong_goc_id','dong_id','nhom_id','lo_id')
        and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey[0] = a.attnum or (i.indkey[1] = a.attnum)))`);
    expect(thieu.map((x) => x.cot)).toEqual([]);
  });
});
