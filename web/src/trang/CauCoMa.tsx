// Câu ở Lịch sử thao tác, ghi chú, nội dung thu chi: mã nào trong câu mở được thì bấm mở ngay tại chỗ, phần còn lại giữ nguyên chữ.
import { Fragment, type ReactNode, useMemo } from 'react';
import type { MaMo } from '../../../shared/kieu-noi.ts';
import { catTen } from '../cat-ten.ts';
import { cacManh, useTimMa } from '../tim-ma.ts';
import { duongUuDai, LinkNoi, NoiDoiTac, NoiHang, NoiPhieuMa, NoiQuy, NoiSua, NoiVoucher } from './Noi.tsx';

const uuDai = (loai: 'km' | 'dot') => (t: MaMo) => <LinkNoi toi={duongUuDai(loai, { ma: t.ma, ten: '' })}>{t.ma}</LinkNoi>;
const nguoi = (t: MaMo) => <NoiDoiTac loai={t.loai} ma={t.ma} ten={t.ma} />;
const VE: Record<string, (t: MaMo) => ReactNode> = {
  quy: (t) => <NoiQuy id={t.id} ma={t.ma} />,
  sua: (t) => <NoiSua id={t.id} ma={t.ma} />,
  hang: (t) => <NoiHang ma={t.ma} ten={t.ma} />,
  km: uuDai('km'),
  dot: uuDai('dot'),
  voucher: (t) => <NoiVoucher ma={t.ma} />,
  khach: nguoi,
  ncc: nguoi,
  giao_hang: nguoi,
  nhan_vien: nguoi,
};
const phieu = (t: MaMo) => <NoiPhieuMa id={t.id} ma={t.ma} />;

/** Câu ghép từ những tên đã biết, như tên hàng được tặng: tên nào có trong `noi` thì bấm mở được. */
export const CauCoTen = ({ cau, noi }: { cau: string; noi: Map<string, ReactNode> }) =>
  catTen(cau, [...noi.keys()]).map((m, i) => <Fragment key={i}>{noi.get(m) ?? m}</Fragment>);

export function CauCoMa({ cau }: { cau: string | null | undefined }) {
  const manh = useMemo(() => cacManh(cau ?? ''), [cau]);
  const tim = useTimMa(manh);
  return manh.map((m, i) => {
    const t = m.ma && tim(m.chu);
    return <Fragment key={i}>{t ? (VE[t.loai] ?? phieu)(t) : m.chu}</Fragment>;
  });
}
