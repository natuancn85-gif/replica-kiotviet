import { readFileSync } from 'node:fs';

const doc = (ten: string) => readFileSync(new URL(`../${ten}`, import.meta.url), 'utf8');
export const PHIEN_BAN = (JSON.parse(doc('package.json')) as { version: string }).version;
/** Màn phiên bản hiện cho người bán đọc: bỏ dấu định dạng, bỏ câu chỉ sang tệp tài liệu. */
const gonDong = (d: string) =>
  d
    .split(/(?<=\.) /)
    .filter((c) => !/\.md\b/.test(c))
    .join(' ')
    .replace(/\*\*|`/g, '');
/** Mục đầu của CHANGELOG.md: những gì mới ở bản đang chạy. */
export function nhatKyThayDoi(): { ban: string; dong: string[] }[] {
  return doc('CHANGELOG.md')
    .split(/^## /m)
    .slice(1, 6)
    .map((m) => {
      const [ban = '', ...con] = m.trim().split('\n');
      // Đang chạy ở đây tức là đã phát hành, dù lúc viết mục này thì chưa.
      return { ban: ban.replace(' (chưa phát hành)', ''), dong: con.filter((d) => d.startsWith('- ')).map((d) => gonDong(d.slice(2))) };
    });
}
