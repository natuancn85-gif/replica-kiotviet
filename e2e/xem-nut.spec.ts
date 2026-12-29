import type { Locator, Page } from '@playwright/test';
import { dsMan } from './ds-man.ts';
import { expect, goi, soiMan, test, tranNgang, vao } from './giup.ts';
import { yen } from './mo-man.ts';

// Bấm từng nút trên từng màn: nút nào làm trắng màn hình, báo lỗi máy chủ hay mở hộp thoại khó tiếp cận thì bài đỏ.
// Nút ghi thẳng xuống sổ hoặc rời khỏi app thì bỏ qua; những nút đó có bài thử riêng.
const BO = /^(Lưu|Đăng xuất|Xóa|Khóa|Mở khóa|In\b|Bật|Tắt|Đồng bộ|Đối soát ngay|Toàn màn hình|Đã xem|Đánh dấu)/;
const CAN = '#goc main button:visible:not([disabled]), .quay button:visible:not([disabled])';

/** Tín hiệu networkidle chỉ chờ được lúc tải trang; bấm nút rồi thì nó trả lời ngay, nên sau mỗi lần bấm phải dùng `yen`. Khung in tạm bị gỡ giữa chừng có thể làm tín hiệu này không bao giờ tới, nên có hạn chờ. */
const taiTrang = async (page: Page, t: string) => {
  await page.goto(t);
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
};
const song = async (page: Page, o: string, hong: string[]) => {
  const chu = (await page.locator('#goc').innerText()).trim();
  if (chu.length < 20) hong.push(`${o}: trắng màn hình`);
  if (/Trang này bị lỗi|Có lỗi xảy ra/.test(chu)) hong.push(`${o}: ${chu.slice(0, 80)}`);
};
/** Thu cửa sổ bằng màn điện thoại xem hộp đang mở có tràn ngang không, rồi trả lại như cũ. */
const tranDienThoai = async (page: Page) => {
  const cu = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await yen(page);
  const tran = await tranNgang(page);
  await page.setViewportSize(cu);
  await yen(page);
  return tran ? ['tràn ngang trên điện thoại'] : [];
};
/** Nút chính đang mờ mà bấm vào không có câu nào thì người dùng tưởng app hỏng. Playwright không chịu bấm nút mờ nên bấm bằng tọa độ. */
const bamNutMo = async (page: Page, vung: Locator, o: string, hong: string[]) => {
  for (const n of await vung.locator('.nut.chinh:disabled:visible, .duoi .nut.nguy:disabled:visible').all()) {
    const ten = (await n.innerText()).trim();
    await n.scrollIntoViewIfNeeded();
    const r = (await n.boundingBox())!;
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    const cau = page.locator('.bao [role=alert]');
    const co = await cau.waitFor({ timeout: 2000 }).then(
      () => true,
      () => false,
    );
    if (co) await cau.getByRole('button', { name: 'Tắt câu báo' }).click();
    else hong.push(`${o}: nút "${ten}" đang mờ, bấm vào không nói vì sao`);
  }
};
/** Trong hộp thoại vừa mở: soi dễ tiếp cận, xem ở màn điện thoại, rồi mở từng thẻ con. */
const soiHop = async (page: Page, o: string, hong: string[], daSoi: Set<string>) => {
  const hop = page.locator('dialog[open]').last();
  const ten = await hop.locator('h2').first().innerText();
  const khoa = ten.replace(/[A-Z]{2}\d+|\d+/g, '#');
  if (daSoi.has(khoa)) return;
  daSoi.add(khoa);
  const soi = async () => [...(await soiMan(page)), ...(await tranDienThoai(page))];
  for (const l of await soi()) hong.push(`${o} › ${ten}: ${l}`);
  await bamNutMo(page, hop, `${o} › ${ten}`, hong);
  const the = hop.getByRole('tab');
  for (let i = 0; i < (await the.count()); i++) {
    await the.nth(i).click();
    await yen(page);
    await song(page, `${o} › ${ten} › thẻ ${i + 1}`, hong);
    for (const l of await soi()) hong.push(`${o} › ${ten} › thẻ ${i + 1}: ${l}`);
  }
};
const dongHop = async (page: Page) => {
  for (let i = 0; i < 4 && (await page.locator('dialog[open]').count()); i++) await page.keyboard.press('Escape');
};

const MAN = dsMan();
const PHAN = 4;
for (let p = 0; p < PHAN; p++)
  test(`5.10 bấm mọi nút trên mọi màn, phần ${p + 1}/${PHAN}`, async ({ page }) => {
    test.setTimeout(900_000);
    page.on('dialog', (d) => void d.dismiss());
    await page.addInitScript(() => {
      window.print = () => undefined;
    });
    await vao(page);
    const { thiet_lap: cu } = await goi(page, 'get', '/api/toi');
    await goi(page, 'put', '/api/thiet-lap', { ...cu, dung_thue: true });
    const hong: string[] = [];
    const daSoi = new Set<string>();
    let soNut = 0;
    const dsNut = () => page.locator(CAN).evaluateAll((ds) => ds.map((d) => (d.getAttribute('aria-label') || d.textContent || '').trim()));
    for (const t of MAN.filter((_, i) => i % PHAN === p)) {
      await taiTrang(page, t);
      await bamNutMo(page, page.locator('main, .quay').last(), t, hong);
      const dong = page.locator('tr.bam').first();
      if (await dong.count()) {
        await dong.click();
        await yen(page);
        if (await page.locator('dialog[open]').count()) await soiHop(page, `${t} dòng đầu`, hong, daSoi);
        await dongHop(page);
      }
      const daBam = new Set<string>();
      for (let i = 0; i < 60; i++) {
        // Mỗi loại nút bấm một lần: "Sửa Cam", "Sửa Táo" là cùng một loại.
        const ten = await dsNut();
        const k = ten.findIndex((x) => !BO.test(x) && !daBam.has(x.split(' ').slice(0, 2).join(' ')));
        if (k < 0) break;
        daBam.add(ten[k]!.split(' ').slice(0, 2).join(' '));
        soNut++;
        const o = `${t} nút "${ten[k]}"`;
        try {
          await page.locator(CAN).nth(k).click({ timeout: 5000 });
        } catch {
          // Bảng vừa tải xong làm thứ tự nút đổi: tìm lại đúng tên rồi bấm lần nữa. Nút vừa tự khóa, như nút Sau khi đã tới trang cuối, thì không tính là hỏng.
          const lai = (await dsNut()).indexOf(ten[k]!);
          if (lai < 0) continue;
          const loi = await page
            .locator(CAN)
            .nth(lai)
            .click({ timeout: 5000 })
            .then(() => '', String);
          if (loi) hong.push(`${o}: bấm hai lần đều không được, ${loi.slice(0, 600)}`);
        }
        await yen(page);
        await song(page, o, hong);
        if (await page.locator('dialog[open]').count()) await soiHop(page, o, hong, daSoi);
        await dongHop(page);
        if (new URL(page.url()).pathname !== t || (await page.locator('dialog[open]').count())) await taiTrang(page, t);
      }
    }
    await goi(page, 'put', '/api/thiet-lap', cu);
    process.stdout.write(`Đã bấm ${soNut} nút, soi ${daSoi.size} hộp thoại\n`);
    expect(hong).toEqual([]);
    // Đếm nút lúc trang chưa hiện thì bài xanh mà chẳng bấm gì.
    expect(soNut).toBeGreaterThan(60);
  });
