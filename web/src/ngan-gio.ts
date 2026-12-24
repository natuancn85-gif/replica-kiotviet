// Mỗi thẻ trình duyệt giữ một ngăn giỏ nháp riêng. Hai thẻ dùng chung một ngăn thì thẻ sau mở ra giỏ của khách bên thẻ trước,
// cùng một khóa lập phiếu: bán xong ở thẻ này, thẻ kia bấm Thanh toán chỉ nhận câu "đã được ghi" và hóa đơn của khách kia mất.
import { useEffect, useState } from 'react';

const SO_NGAN = 60;
const NHO = 'sq.ngan';
/** Ngăn thẻ này đang giữ, giữ cho tới khi đóng thẻ, nên ra vào quầy nhiều lần vẫn đúng giỏ cũ. */
const dangGiu = new Map<string, Promise<string>>();

/** Giữ khóa tới khi đóng thẻ. Trả về false khi thẻ khác đang giữ. */
const giu = (khoa: string, doiMs = 0) =>
  new Promise<boolean>((xong) => {
    const o = doiMs ? { signal: AbortSignal.timeout(doiMs) } : { ifAvailable: true };
    navigator.locks
      .request(khoa, o, (l) => {
        xong(!!l);
        return l ? new Promise<void>(() => undefined) : undefined;
      })
      .catch(() => xong(false));
  });

const doc = (khoa: string): { dong: unknown[] }[] => {
  try {
    return JSON.parse(localStorage.getItem(khoa) ?? '[]');
  } catch {
    return [];
  }
};

const ngu = (ms: number) => new Promise((r) => setTimeout(r, ms));
const conHang = (khoa: string) => doc(khoa).filter((h) => h.dong?.length);

/** Thẻ đã đóng mà còn giỏ dở dang thì thẻ này nhận về, không để mất. */
async function nhanGioBoLai(ngan: string, cacNgan: string[], goc: string) {
  const khac = cacNgan.filter((k) => k !== ngan);
  const coGioBoLai = async () => {
    const { held = [] } = await navigator.locks.query();
    return khac.some((k) => conHang(k).length && !held.some((l) => l.name === k));
  };
  if (!(await coGioBoLai())) return;
  // Mở lại trình duyệt thì các thẻ cũ lên lệch nhau một chút: đợi thẻ có giỏ đó kịp giữ ngăn của nó rồi hãy coi là bỏ lại.
  await ngu(1500);
  // Từng thẻ nhận một, và đợi trình duyệt báo thay đổi sang thẻ khác rồi mới nhường, kẻo hai thẻ cùng chép một giỏ.
  await navigator.locks.request(`${goc}.nhan`, async () => {
    let coNhan = false;
    for (const k of khac) {
      if (localStorage.getItem(k) === null) continue;
      await navigator.locks.request(k, { ifAvailable: true }, (l) => {
        if (!l) return;
        const them = conHang(k);
        if (them.length) localStorage.setItem(ngan, JSON.stringify([...conHang(ngan), ...them]));
        localStorage.removeItem(k);
        coNhan = true;
      });
    }
    if (coNhan) await ngu(300);
  });
}

async function chonNgan(goc: string) {
  const cacNgan = Array.from({ length: SO_NGAN }, (_, i) => (i ? `${goc}.${i + 1}` : goc));
  // Tải lại trang thì về đúng ngăn cũ; thẻ cũ có thể nhả khóa chậm một nhịp nên đợi thêm chút.
  const cu = sessionStorage.getItem(NHO);
  let ngan = cu && cacNgan.includes(cu) && (await giu(cu, 1000)) ? cu : '';
  for (const k of cacNgan) if (!ngan && (await giu(k))) ngan = k;
  if (!ngan) return `${goc}.${crypto.randomUUID()}`;
  sessionStorage.setItem(NHO, ngan);
  await nhanGioBoLai(ngan, cacNgan, goc);
  return ngan;
}

/** Chỗ cất giỏ nháp của thẻ này, null khi đang hỏi trình duyệt. Trình duyệt cũ hoặc mở bằng http thì dùng chung như trước. */
export function useNganGio(goc: string) {
  const [ngan, dat] = useState<{ goc: string; ngan: string } | null>(null);
  useEffect(() => {
    if (!navigator.locks) return;
    let con = true;
    const p = dangGiu.get(goc) ?? chonNgan(goc).catch(() => goc);
    dangGiu.set(goc, p);
    void p.then((n) => con && dat({ goc, ngan: n }));
    return () => {
      con = false;
    };
  }, [goc]);
  if (!navigator.locks) return goc;
  return ngan?.goc === goc ? ngan.ngan : null;
}
