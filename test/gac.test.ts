// 6.3: người gác báo khi app ngừng 3 phút liền hoặc quá 14 giờ chưa có bản sao lưu tốt; mỗi chuyện báo một lần, khỏi thì báo khỏi.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { saoLuuCuoi, type TinhTrang, xet } from '../server/gac.ts';

const moi = (): TinhTrang => ({ hong: 0, daBao: new Set() });
const NAY = Date.parse('2026-01-10T20:00:00+07:00');
const gioTruoc = (g: number) => NAY - g * 3600_000;

it('app hỏng 2 lượt chưa báo, lượt 3 báo đúng một lần, sống lại thì báo đã chạy', () => {
  const t = moi();
  const luot = (song: boolean) => xet(t, song, null, NAY);
  expect([luot(false), luot(false)].flat()).toEqual([]);
  expect(luot(false)).toEqual([expect.stringContaining('ngừng trả lời 3 phút')]);
  expect(luot(false)).toEqual([]);
  expect(luot(true)).toEqual([expect.stringContaining('đã chạy lại')]);
  expect([luot(true), luot(false), luot(false), luot(true), luot(false), luot(false)].flat()).toEqual([]);
});
it('sao lưu quá 14 giờ thì báo một lần, có bản mới thì báo đã lại bình thường', () => {
  const t = moi();
  expect(xet(t, true, gioTruoc(13.9), NAY)).toEqual([]);
  expect(xet(t, true, gioTruoc(14.1), NAY)).toEqual([expect.stringContaining('chưa có bản sao lưu tốt')]);
  expect(xet(t, true, gioTruoc(15), NAY)).toEqual([]);
  expect(xet(t, true, gioTruoc(0.1), NAY)).toEqual([expect.stringContaining('Sao lưu đã chạy lại')]);
});
it('đọc nhật ký: lấy bản tốt gần nhất, bỏ bản hỏng và lần thử phục hồi, giờ trong tệp là giờ Việt Nam', () => {
  const chu =
    '2026-01-10T08:00:01 | sao_luu | a | tot | 1\n2026-01-10T10:00:01 | sao_luu | b | HONG\n2026-01-10T11:00:00 | thu_phuc_hoi | a | tot | 1\n';
  expect(saoLuuCuoi(chu)).toBe(Date.parse('2026-01-10T01:00:01Z'));
  expect(saoLuuCuoi('')).toBeNull();
});

let p: ChildProcess | undefined;
let nhan: Server | undefined;
afterEach(() => {
  p?.kill('SIGKILL');
  nhan?.close();
});
it('chạy thật: bản sao lưu cũ thì gửi tin tới địa chỉ cảnh báo', async () => {
  const tin = new Promise<string>((r) => {
    nhan = createServer((q, tl) => {
      let than = '';
      q.on('data', (x) => (than += x));
      q.on('end', () => {
        tl.end('ok');
        if (q.method === 'POST') r(than);
      });
    }).listen(0);
  });
  const goc = `http://127.0.0.1:${(nhan!.address() as AddressInfo).port}`;
  const tep = join(mkdtempSync(join(tmpdir(), 'gac-')), 'nhat-ky.txt');
  writeFileSync(tep, '2020-01-01T08:00:00 | sao_luu | a | tot | 1\n');
  p = spawn(process.execPath, ['--import', 'tsx', 'server/gac.ts'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, GAC_APP: goc, GAC_SAO_LUU: tep, CANH_BAO_URL: goc },
  });
  expect(JSON.parse(await tin).text).toContain('Quá 14 giờ');
});
