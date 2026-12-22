import type { Page } from '@playwright/test';
import { dsMan } from './ds-man.ts';
import { expect, goi, soiMan, test, vao } from './giup.ts';

// Bấm từng nút trên từng màn: nút nào làm trắng màn hình, báo lỗi máy chủ hay mở hộp thoại khó tiếp cận thì bài đỏ.
// Nút ghi thẳng xuống sổ hoặc rời khỏi app thì bỏ qua; những nút đó có bài thử riêng.
const BO = /^(Lưu|Đăng xuất|Xóa|Khóa|Mở khóa|In\b|Bật|Tắt|Đồng bộ|Đối soát ngay|Toàn màn hình|Đã xem|Đánh dấu)/;
const CAN = '#goc main button:visible:not([disabled]), .quay button:visible:not([disabled])';

/** Chờ trang tải xong. Khung in tạm bị gỡ giữa chừng có thể làm tín hiệu này không bao giờ tới, nên có hạn chờ. */
const yen = (page: Page) => page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
const song = async (page: Page, o: string, hong: string[]) => {
  const chu = (await page.locator('#goc').innerText()).trim();
  if (chu.length < 20) hong.push(`${o}: trắng màn hình`);
  if (/Trang này bị lỗi|Có lỗi xảy ra/.test(chu)) hong.push(`${o}: ${chu.slice(0, 80)}`);
};
/** Trong hộp thoại vừa mở: soi dễ tiếp cận, rồi mở từng thẻ con. */
const soiHop = async (page: Page, o: string, hong: string[], daSoi: Set<string>) => {
  const hop = page.locator('dialog[open]').last();
  const ten = await hop.locator('h2').first().innerText();
  const khoa = ten.replace(/[A-Z]{2}\d+|\d+/g, '#');
  if (daSoi.has(khoa)) return;
  daSoi.add(khoa);
  for (const l of await soiMan(page)) hong.push(`${o} › ${ten}: ${l}`);
  const the = hop.getByRole('tab');
  for (let i = 0; i < (await the.count()); i++) {
    await the.nth(i).click();
    await yen(page);
    await song(page, `${o} › ${ten} › thẻ ${i + 1}`, hong);
    for (const l of await soiMan(page)) hong.push(`${o} › ${ten} › thẻ ${i + 1}: ${l}`);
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
      const mo = async () => {
        await page.goto(t);
        await yen(page);
      };
      await mo();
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
        if (new URL(page.url()).pathname !== t || (await page.locator('dialog[open]').count())) await mo();
      }
    }
    await goi(page, 'put', '/api/thiet-lap', cu);
    process.stdout.write(`Đã bấm ${soNut} nút, soi ${daSoi.size} hộp thoại\n`);
    expect(hong).toEqual([]);
  });
