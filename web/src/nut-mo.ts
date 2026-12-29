// Bấm vào nút chính đang mờ thì app nói còn thiếu gì, rồi đưa con trỏ tới ô đó. Nút mờ mà im lặng thì người không quen máy tưởng app hỏng.
import './nut-mo.css';
import { baoLoi, dangChay } from './ui.tsx';

/**
 * Trình duyệt không gửi cú bấm cho nút mờ. nut-mo.css cho cú bấm lọt qua các nút này xuống khung chứa chúng, ở đây so chỗ bấm để biết là nút nào.
 * Vì sao mờ thì tìm theo thứ tự: ô có dấu sao còn trống; câu ghi sẵn ở nút (viSaoMo trong ui.tsx); câu nhắc đang hiện ở gần nút.
 */
const MO = '.nut.chinh:disabled, .nut[data-thieu]:disabled';
type O = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function noi(nut: HTMLElement) {
  const san = nut.dataset.thieu;
  // Bấm đúp nút Lưu thì cú thứ hai trúng nút đang mờ vì đang ghi, không phải vì thiếu gì.
  if (dangChay.so && !san) return;
  const vung = nut.closest('.khoi, dialog, form, main') ?? document;
  const trong = [...vung.querySelectorAll('.o.bat')].flatMap((o) => {
    const nhap = o.querySelector<O>('input, select, textarea');
    // Ô số để 0 là chưa gõ, trừ ô mà 0 là câu trả lời thật, như tiền đếm được khi két trống.
    const boTrong = nhap?.hasAttribute('data-nhan-0') ? /^\s*$/ : /^[\s0]*$/;
    return nhap && boTrong.test(nhap.value) ? [{ nhap, ten: o.querySelector('span')?.textContent }] : [];
  });
  const cau = [trong.length && `Còn thiếu: ${trong.map((x) => x.ten).join(', ')}`, san].filter(Boolean).join('. ');
  const nhac = cau || [...vung.querySelectorAll('.con-thieu, .loi')].find((x) => x.checkVisibility())?.textContent;
  if (nhac) baoLoi(new Error(nhac));
  trong[0]?.nhap.focus();
}

document.addEventListener('click', (e) => {
  const nut = [...document.querySelectorAll<HTMLElement>(MO)].find((n) => {
    const r = n.getBoundingClientRect();
    return (e.target as Element).contains(n) && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (nut) noi(nut);
});
// Gõ Enter trong một ô của khung `form` là bấm nút chính của khung đó. Nút đang mờ thì trình duyệt bỏ qua, nên cũng phải nói.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || !(e.target instanceof HTMLInputElement)) return;
  const nut = [...(e.target.form?.elements ?? [])].find((x) => x instanceof HTMLButtonElement && x.type === 'submit');
  if (nut?.matches(MO)) noi(nut as HTMLElement);
});
