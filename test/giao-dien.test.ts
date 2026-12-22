import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('T030 màu trong app.css khớp tokens.json, không có mã màu thô ngoài khối biến', () => {
  const { color } = JSON.parse(readFileSync('replica/design/tokens.json', 'utf8')) as { color: Record<string, string> };
  const css = readFileSync('web/src/app.css', 'utf8');
  for (const [k, v] of Object.entries(color)) expect(css).toContain(`--${k}: ${v};`);
  const ngoai = css.slice(css.indexOf('}') + 1).replace(/@media print[\s\S]*$/, '');
  expect(ngoai.match(/#[0-9a-f]{3,8}\b(?=[; )])/gi)).toBeNull();
});
