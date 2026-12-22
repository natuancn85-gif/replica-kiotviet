// Chạy trên máy Mac: đọc tin nhắn báo tiền về của ngân hàng trong ứng dụng Tin nhắn rồi đưa vào Sổ Quầy.
// Chỉ mở kho Tin nhắn ở chế độ đọc, chỉ hỏi tin của những tên ngân hàng đã khai trong app, bỏ mọi tin có mã xác nhận, không ghi nội dung tin ra tệp nào.
// Viết bằng JavaScript for Automation có sẵn trong macOS, cài-doc-tin.command đóng gói thành ứng dụng.

const NGHI = 20; // giây giữa hai lần xem
const MOC_APPLE = 978307200; // Tin nhắn đếm giờ từ 01/01/2001

// ---------------------------------------------------------------- phần tính, thử được ngoài máy Mac

/** Cùng luật với shared/tien-ve.ts: tin có mã dùng một lần không được rời khỏi máy này. */
function laOtp(tin) {
  const s = tin.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s+/g, ' ');
  const otp = '(?:otp|ma xac (?:thuc|nhan|minh)|ma kich hoat|ma giao dich mot lan|verification code|mat khau|password)';
  return new RegExp(`\\b${otp}\\b\\D{0,40}\\b\\d{4,8}\\b|\\b\\d{4,8}\\b\\s*(?:la|is)\\b.{0,30}\\b${otp}\\b`, 'i').test(s);
}

/** Bản macOS mới cất chữ trong ô attributedBody: tìm nhãn NSString, dấu cộng, độ dài, rồi tới chữ UTF-8. */
function docThan(hex) {
  const o = (hex.match(/../g) || []).map((x) => Number.parseInt(x, 16));
  const nhan = [78, 83, 83, 116, 114, 105, 110, 103];
  let i = o.findIndex((_, k) => nhan.every((c, j) => o[k + j] === c));
  if (i < 0) return '';
  i += nhan.length;
  const cong = o.indexOf(0x2b, i);
  if (cong < 0 || cong > i + 20) return '';
  i = cong + 1;
  let dai = o[i++];
  if (dai === 0x81) {
    dai = o[i] + o[i + 1] * 256;
    i += 2;
  } else if (dai === 0x82) {
    dai = o[i] + o[i + 1] * 256 + o[i + 2] * 65536;
    i += 4;
  }
  if (!(dai > 0) || i + dai > o.length) return '';
  try {
    return decodeURIComponent(o.slice(i, i + dai).map((x) => `%${x.toString(16).padStart(2, '0')}`).join('')).replace(/\ufffc/g, '');
  } catch {
    return '';
  }
}

/** Câu hỏi gửi cho kho Tin nhắn. Chỉ lấy tin SMS nhận được của đúng những tên trong danh sách. */
function cauHoi(ten, moc, batDau) {
  const ds = ten.map((t) => `'${t.replace(/\0/g, '').replace(/'/g, "''")}'`).join(',');
  return `select m.ROWID as so, coalesce(m.text, '') as chu, case when coalesce(m.text, '') = '' then hex(m.attributedBody) else '' end as than, h.id as gui, m.date / 1000000000 as luc
 from message m join handle h on h.ROWID = m.handle_id
 where m.ROWID > ${Math.floor(moc)} and m.date / 1000000000 >= ${Math.floor(batDau)} and m.is_from_me = 0 and m.service <> 'iMessage'
 and trim(lower(case instr(h.id, '(') when 0 then h.id else substr(h.id, 1, instr(h.id, '(') - 1) end)) in (${ds}) order by m.ROWID limit 50;`;
}

/**
 * Một lượt làm việc. `may` gồm: hoi(cau) trả các dòng hoặc ném lỗi có .loi, gui(goi) trả {ma, than}.
 * Mốc chỉ tiến sau khi app đã nhận, nên app tắt hay mất điện thì lần sau gửi bù; app tự bỏ tin trùng.
 */
function motLuot(tt, may) {
  const goi = (b) => {
    const r = may.gui(b);
    if (r.ma === 200 && Array.isArray(r.than.nguoi_gui)) tt.ten = r.than.nguoi_gui;
    tt.app = r.ma;
    return r.ma;
  };
  if (goi(tt.loi ? { loi: tt.loi } : {}) !== 200) return tt;
  const truoc = tt.loi;
  try {
    tt.loi = '';
    const lon = may.hoi('select coalesce(max(ROWID), 0) as so from message;')[0].so;
    if (lon < tt.moc) tt.moc = 0; // kho Tin nhắn vừa được tạo lại
    for (let i = 0; tt.ten.length && i < 20; i++) {
      const ds = may.hoi(cauHoi(tt.ten, tt.moc, tt.bat_dau));
      for (const d of ds) {
        const chu = d.chu || docThan(d.than || '');
        if (chu && !laOtp(chu)) {
          const ma = goi({ tin: { nguoi_gui: d.gui, noi_dung: chu, luc: new Date((d.luc + MOC_APPLE) * 1000).toISOString() } });
          // 400 là tin app không đọc được: gửi lại cũng thế, bỏ qua để không kẹt các tin sau.
          if (ma !== 200 && ma !== 400) return tt;
        }
        tt.moc = d.so;
      }
      if (ds.length < 50) break;
    }
  } catch (e) {
    tt.loi = e.loi || 'loi';
  }
  if (tt.loi !== truoc) goi(tt.loi ? { loi: tt.loi } : {});
  return tt;
}

// ---------------------------------------------------------------- phần chạm vào máy Mac

const nha = () => ObjC.unwrap($.NSHomeDirectory());
const kho = () => `${nha()}/Library/Application Support/SoQuay`;

/** Chạy một chương trình có sẵn của macOS, đưa dữ liệu qua đường vào chuẩn để không lộ trong danh sách tiến trình. */
function chay(tep, thamSo, vao) {
  const t = $.NSTask.alloc.init;
  const ong = $.NSPipe.pipe;
  const ra = $.NSPipe.pipe;
  t.launchPath = tep;
  t.arguments = $(thamSo);
  t.standardInput = ong;
  t.standardOutput = ra;
  t.standardError = ra;
  t.launch;
  ong.fileHandleForWriting.writeData($(vao).dataUsingEncoding($.NSUTF8StringEncoding));
  ong.fileHandleForWriting.closeFile;
  const d = ra.fileHandleForReading.readDataToEndOfFile;
  t.waitUntilExit;
  return { ma: t.terminationStatus, chu: ObjC.unwrap($.NSString.alloc.initWithDataEncoding(d, $.NSUTF8StringEncoding)) || '' };
}
const MAY = {
  hoi(cau) {
    const r = chay('/usr/bin/sqlite3', ['-readonly', '-json', '-cmd', '.timeout 5000', `${nha()}/Library/Messages/chat.db`], cau);
    if (r.ma === 0 && !/^(Error|Parse error|Runtime error)/m.test(r.chu)) return r.chu.trim() ? JSON.parse(r.chu) : [];
    const e = new Error('khong doc duoc');
    e.loi = /authorization denied|unable to open|not permitted/i.test(r.chu) ? 'thieu_quyen' : 'loi';
    throw e;
  },
  gui(goi) {
    // Địa chỉ và khóa nằm trong goi.conf, chỉ tài khoản này đọc được.
    const r = chay('/usr/bin/curl', ['-K', `${kho()}/goi.conf`, '-w', '\n%{http_code}', '--data-binary', '@-'], JSON.stringify(goi));
    const i = r.chu.lastIndexOf('\n');
    try {
      return { ma: Number(r.chu.slice(i + 1)) || 0, than: JSON.parse(r.chu.slice(0, i)) };
    } catch {
      return { ma: 0, than: {} };
    }
  },
};

function docTrangThai() {
  const s = $.NSString.stringWithContentsOfFileEncodingError(`${kho()}/trang-thai.json`, $.NSUTF8StringEncoding, null);
  try {
    return JSON.parse(ObjC.unwrap(s));
  } catch {
    return { moc: 0, bat_dau: Math.floor(Date.now() / 1000) - MOC_APPLE, ten: [], loi: '', app: 0 };
  }
}

// biome-ignore lint/correctness/noUnusedVariables: macOS gọi khi ứng dụng mở
function run() {
  ObjC.import('Foundation');
}
// biome-ignore lint/correctness/noUnusedVariables: macOS gọi lặp lại, số trả về là số giây nghỉ
function idle() {
  const tt = motLuot(docTrangThai(), MAY);
  tt.luc = new Date().toISOString();
  $(JSON.stringify(tt)).writeToFileAtomicallyEncodingError(`${kho()}/trang-thai.json`, true, $.NSUTF8StringEncoding, null);
  return tt.app === 200 ? NGHI : 60;
}
