import { readFileSync } from 'node:fs';

const doc = (ten: string) => readFileSync(new URL(`../${ten}`, import.meta.url), 'utf8');
export const PHIEN_BAN = (JSON.parse(doc('package.json')) as { version: string }).version;
/** Mục đầu của CHANGELOG.md: những gì mới ở bản đang chạy. */
export function nhatKyThayDoi(): { ban: string; dong: string[] }[] {
  return doc('CHANGELOG.md')
    .split(/^## /m)
    .slice(1, 6)
    .map((m) => {
      const [ban = '', ...con] = m.trim().split('\n');
      return { ban, dong: con.filter((d) => d.startsWith('- ')).map((d) => d.slice(2)) };
    });
}
