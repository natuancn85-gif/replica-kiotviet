// Đang làm dở mà rời trang: hỏi trước, để bấm nhầm một cái không mất việc đang gõ. Đổi chi nhánh và đăng xuất cũng là rời trang.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doiChiNhanh, gui, layChiNhanh } from './api.ts';
import { demCho, xoaNho } from './mat-mang.ts';
import { baoLoi, XacNhan, xinRoi } from './ui.tsx';

/** Đổi chi nhánh đang làm. Cả app đang giữ số của chi nhánh cũ nên phải tải lại trang. */
export const sangChiNhanh = (id: string) =>
  void xinRoi(() => {
    doiChiNhanh(id);
    location.reload();
  });

/** Đăng xuất. Hóa đơn bán lúc mất mạng chỉ nằm trên máy này và chỉ người bán gửi được, nên phải gửi xong trước. */
export function dangXuat(toi: string) {
  const con = demCho(toi);
  if (!con)
    return void xinRoi(() =>
      gui('/api/dang-xuat')
        .then(xoaNho)
        .then(() => location.assign('/dang-nhap')),
    ).catch(baoLoi);
  const noiKhac = demCho(toi, layChiNhanh()) ? 'chuyển sang chi nhánh đã bán, ' : '';
  baoLoi(new Error(`Còn ${con} hóa đơn bán lúc mất mạng chưa gửi lên máy chủ. Hãy ${noiKhac}mở màn Bán hàng, đợi gửi xong rồi mới đăng xuất`));
}

/** Đường dẫn trong app mà lần bấm này sẽ mở ngay ở thẻ đang xem. Tải tệp, mở thẻ mới, gọi điện thì trang đang làm dở vẫn còn. */
function noiSang(e: MouseEvent): string {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (!a || a.target || a.hasAttribute('download') || e.ctrlKey || e.metaKey || e.shiftKey) return '';
  const sang = a.protocol.startsWith('http') && a.origin === location.origin ? a.pathname + a.search : '';
  return sang === location.pathname ? '' : sang;
}

/** `ban`: đang có thay đổi chưa lưu. Khi đó bấm sang trang khác, đổi chi nhánh, đăng xuất hay đóng thẻ thì hỏi trước. Trả về hộp hỏi. */
export function useGiuTrang(ban: boolean, cau: string) {
  const di = useNavigate();
  const [roi, datRoi] = useState<{ lam: () => unknown } | null>(null);
  // Đã đồng ý bỏ rồi thì trình duyệt khỏi hỏi thêm lần nữa.
  const daBo = useRef(false);
  useEffect(() => {
    if (!ban) return;
    const dong = (e: BeforeUnloadEvent) => {
      if (!daBo.current) e.preventDefault();
    };
    // Bắt ở document trước khi React Router nhận được.
    const bam = (e: MouseEvent) => {
      const sang = noiSang(e);
      if (!sang) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      datRoi({ lam: () => di(sang) });
    };
    // Đổi chi nhánh phải hỏi ở đây: đợi tới lúc trình duyệt hỏi thì app đã sang chi nhánh mới, bấm ở lại trang là phiếu ghi vào nhầm chi nhánh.
    const xin = (e: Event) => {
      e.preventDefault();
      datRoi({ lam: (e as CustomEvent<() => unknown>).detail });
    };
    window.addEventListener('beforeunload', dong);
    window.addEventListener('roi-trang', xin);
    document.addEventListener('click', bam, true);
    return () => {
      window.removeEventListener('beforeunload', dong);
      window.removeEventListener('roi-trang', xin);
      document.removeEventListener('click', bam, true);
    };
  }, [ban, di]);
  const lam = async () => {
    daBo.current = true;
    try {
      await roi?.lam();
    } catch (e) {
      daBo.current = false;
      throw e;
    }
  };
  return roi && <XacNhan cau={cau} nut="Rời trang, không lưu" dong={() => datRoi(null)} lam={lam} />;
}
