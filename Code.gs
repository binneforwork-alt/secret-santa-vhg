/**
 * Santa Bí Mật VHG — Google Apps Script backend
 *
 * Tab "NhanSu" (dòng 1 là tiêu đề):
 *   A Mã NV | B Họ tên | C Phòng ban | D Khóa thiết bị | E Điều ước | F Gửi lúc | G Đã bốc | H Có Santa | I Bị chọc lúc | J Số lần đổi | K Không tham gia
 * Cột D do trang tự điền khi một người gửi điều ước lần đầu (khóa tên vào trình duyệt đó).
 * Xóa ô D của ai đó để mở khóa cho họ nhận lại tên trên máy khác.
 * Tab "BocTham" (tự tạo, tự ẩn): ai bốc trúng ai.
 */

// ĐỔI MÃ NÀY trước khi gửi link cho mọi người. Dùng để mở trang Ban tổ chức.
const ADMIN_CODE = 'DOI-MA-NAY';

// ID của Google Sheet (đoạn giữa /d/ và /edit trong link Sheet).
// Để trống nếu mã được mở từ chính Sheet (Tiện ích mở rộng → Apps Script).
const SHEET_ID = '';

const SHEET = 'NhanSu';
const PAIRS = 'BocTham';
const WISH_MAX = 300;
const REDRAW_MAX = 3; // số lần mỗi người được tự bốc lại

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Ông già Noel Bí Mật VHG')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** JSON API cho trang chạy trên GitHub Pages (gửi POST, thân là JSON dạng text/plain). */
function doPost(e) {
  let req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (_) {}
  return ContentService.createTextOutput(JSON.stringify(api(req)))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Single entry point called from the page. */
function api(req) {
  try { return { ok: true, data: handle_(req || {}) }; }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

function handle_(req) {
  switch (req.op) {
    case 'load': return load_();
    case 'claim': return claim_(req);
    case 'state': { const a = auth_(req.id, req.token); return { me: meInfo_(a.v, a.i), target: targetOf_(a.v, a.id) }; }
    case 'saveWish': return saveWish_(req);
    case 'draw': return draw_(req);
    case 'redraw': return redraw_(req);
    case 'nudge': return nudge_(req);
    case 'admin': admin_(req.code); return adminList_();
    case 'adminUnlock': admin_(req.code); return adminUnlock_(req.id);
    case 'adminReset': admin_(req.code); return adminReset_(req.id);
    case 'adminExclude': admin_(req.code); return adminExclude_(req.id, !!req.on);
  }
  throw new Error('BAD_OP');
}

function ss_() {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive();
  if (!ss) throw new Error('NOT_BOUND');
  return ss;
}
function sheet_() {
  const sh = ss_().getSheetByName(SHEET);
  if (!sh) throw new Error('NO_SHEET');
  return sh;
}
function rows_() { return sheet_().getDataRange().getValues(); }
const s_ = x => String(x == null ? '' : x).trim();
function findRow_(v, id) { for (let i = 1; i < v.length; i++) if (s_(v[i][0]) === s_(id)) return i; return -1; }
const out_ = row => !!s_(row[10]); // cột K: không tham gia
const num_ = x => Number(x) || 0;
const ms_ = x => (x instanceof Date ? x.getTime() : 0);

/** A name is free until someone sends a wish; after that only the same browser token may act on it. */
/** Khóa công khai cho mỗi người (trang chỉ thấy khóa này, không thấy Mã NV). */
function keyOf_(id) {
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'vhg|' + ADMIN_CODE + '|' + s_(id), Utilities.Charset.UTF_8);
  return 'k' + Utilities.base64EncodeWebSafe(d).replace(/=+$/, '').slice(0, 14);
}
/** Tìm dòng theo khóa công khai (hoặc Mã NV, cho Ban tổ chức và phiên cũ). */
function resolveRow_(v, x) {
  x = s_(x); if (!x) return -1;
  const i = findRow_(v, x); if (i > 0) return i;
  for (let k = 1; k < v.length; k++) if (s_(v[k][0]) && keyOf_(v[k][0]) === x) return k;
  return -1;
}
const toks_ = row => s_(row[3]).split(',').map(s_).filter(Boolean);

function auth_(id, token) {
  const v = rows_();
  const i = resolveRow_(v, id);
  if (i < 0) throw new Error('NOT_FOUND');
  const lock = s_(v[i][3]);
  // Không khóa theo máy nữa (2026-12-11): chọn tên trên máy nào cũng xem được.
  if (out_(v[i])) throw new Error('EXCLUDED');
  return { v, i, id: s_(v[i][0]), claimed: !!lock };
}

function admin_(code) {
  if (!ADMIN_CODE || s_(code) !== ADMIN_CODE) { Utilities.sleep(800); throw new Error('BAD_ADMIN'); }
}

function load_() {
  const v = rows_(), out = [];
  for (let i = 1; i < v.length; i++) {
    if (!s_(v[i][0]) || !s_(v[i][1]) || out_(v[i])) continue;
    out.push({ id: keyOf_(v[i][0]), name: s_(v[i][1]), dept: s_(v[i][2]) || 'Khác', hasWish: !!s_(v[i][4]), drawn: !!s_(v[i][6]), taken: !!s_(v[i][7]), locked: !!s_(v[i][3]) });
  }
  return out;
}

function meInfo_(v, i) {
  return { id: s_(v[i][0]), name: s_(v[i][1]), dept: s_(v[i][2]), wish: s_(v[i][4]), drawn: !!s_(v[i][6]), nudgedAt: ms_(v[i][8]), redraws: num_(v[i][9]), redrawMax: REDRAW_MAX };
}

function pairsSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(PAIRS);
  if (!sh) { sh = ss.insertSheet(PAIRS); sh.appendRow(['Người bốc (Mã NV)', 'Bốc trúng (Mã NV)', 'Thời gian']); sh.hideSheet(); }
  return sh;
}

function pairMap_() {
  const p = pairsSheet_().getDataRange().getValues(), m = {};
  for (let k = 1; k < p.length; k++) if (s_(p[k][0])) m[s_(p[k][0])] = s_(p[k][1]);
  return m;
}

function targetOf_(v, id) {
  const t = pairMap_()[id];
  if (!t) return null;
  const j = findRow_(v, t);
  if (j < 0) return null;
  return { id: s_(v[j][0]), name: s_(v[j][1]), dept: s_(v[j][2]), wish: s_(v[j][4]) };
}

function saveWish_(req) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('BUSY');
  try {
    const tok = s_(req.token);
    if (tok.length < 16) throw new Error('LOCKED');
    const a = auth_(req.id, tok);
    const w = s_(req.wish).slice(0, WISH_MAX);
    if (!w) throw new Error('NO_WISH');
    if (s_(a.v[a.i][4])) throw new Error('WISH_FINAL'); // Khóa sửa điều ước (2026-12-17)
    sheet_().getRange(a.i + 1, 4, 1, 3).setValues([[s_(a.v[a.i][3]) || tok, w, new Date()]]);
    return true;
  } finally { lock.releaseLock(); }
}

/** Chọn một chiếc vớ cho người ở dòng a.i (không bao giờ là chính mình, không trùng vớ đã có Santa). */
function cands_(v, me, avoid) {
  const list = [];
  for (let i = 1; i < v.length; i++) if (s_(v[i][0]) && s_(v[i][1]) && !out_(v[i])) list.push({ id: s_(v[i][0]), row: i, drawn: !!s_(v[i][6]), taken: !!s_(v[i][7]) });
  // Never yourself, never a taken sock; if only one other person still has to
  // draw and their sock is free, take it so they are not left with only their own.
  let cands = list.filter(p => p.id !== me && !p.taken);
  const rem = list.filter(p => !p.drawn && p.id !== me);
  if (rem.length === 1 && cands.some(p => p.id === rem[0].id)) cands = cands.filter(p => p.id === rem[0].id);
  // Bốc lại: tránh trúng lại người cũ nếu còn lựa chọn khác.
  if (avoid && cands.length > 1) cands = cands.filter(p => p.id !== avoid);
  return cands;
}

function pick_(v, a, avoid) {
  const me = a.id, cands = cands_(v, me, avoid);
  if (!cands.length) throw new Error('NO_SOCK');
  const pick = cands[Math.floor(Math.random() * cands.length)];
  const sh = sheet_();
  pairsSheet_().appendRow([me, pick.id, new Date()]);
  sh.getRange(pick.row + 1, 8).setValue('Có');
  sh.getRange(a.i + 1, 7).setValue('Có');
  v[pick.row][7] = 'Có'; v[a.i][6] = 'Có';
  return { id: pick.id, name: s_(v[pick.row][1]), dept: s_(v[pick.row][2]), wish: s_(v[pick.row][4]) };
}

function draw_(req) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('BUSY');
  try {
    const a = auth_(req.id, req.token);
    if (!a.claimed) throw new Error('NO_WISH');
    const existing = targetOf_(a.v, a.id);
    if (existing) return existing;
    if (!s_(a.v[a.i][4])) throw new Error('NO_WISH');
    const t = pick_(a.v, a, null);
    SpreadsheetApp.flush();
    return t;
  } finally { lock.releaseLock(); }
}

/** Tự bốc lại: trả vớ cũ về túi rồi bốc chiếc khác, tối đa REDRAW_MAX lần. */
function redraw_(req) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('BUSY');
  try {
    const a = auth_(req.id, req.token);
    if (!a.claimed) throw new Error('NO_WISH');
    const v = a.v, used = num_(v[a.i][9]);
    if (used >= REDRAW_MAX) throw new Error('NO_REDRAW');
    const old = targetOf_(v, a.id);
    if (!old) throw new Error('NO_TARGET');
    // Thử trước: nếu không còn chiếc vớ nào khác thì báo, không trừ lượt.
    const j = findRow_(v, old.id);
    const sim = v.map(r => r.slice());
    if (j > 0) sim[j][7] = '';
    sim[a.i][6] = '';
    if (cands_(sim, a.id, old.id).every(p => p.id === old.id)) throw new Error('NO_OTHER');
    const sh = sheet_(), p = pairsSheet_(), pv = p.getDataRange().getValues();
    for (let k = pv.length - 1; k >= 1; k--) if (s_(pv[k][0]) === a.id) p.deleteRow(k + 1);
    if (j > 0) { sh.getRange(j + 1, 8).clearContent(); v[j][7] = ''; }
    v[a.i][6] = '';
    if (!s_(v[0][9])) sh.getRange(1, 10).setValue('Số lần đổi');
    const t = pick_(v, a, old.id);
    sh.getRange(a.i + 1, 10).setValue(used + 1);
    SpreadsheetApp.flush();
    return { target: t, redraws: used + 1 };
  } finally { lock.releaseLock(); }
}

function nudge_(req) {
  const a = auth_(req.id, req.token);
  if (!a.claimed) return false;
  const t = targetOf_(a.v, a.id);
  if (!t) return false;
  sheet_().getRange(findRow_(a.v, t.id) + 1, 9).setValue(new Date());
  return true;
}

function adminList_() {
  const v = rows_(), pm = pairMap_(), names = {}, santaOf = {};
  for (let i = 1; i < v.length; i++) names[s_(v[i][0])] = s_(v[i][1]);
  for (const d in pm) santaOf[pm[d]] = d;
  const out = [];
  for (let i = 1; i < v.length; i++) {
    const id = s_(v[i][0]); if (!id || !s_(v[i][1])) continue;
    out.push({ id, name: s_(v[i][1]), dept: s_(v[i][2]), wish: s_(v[i][4]), updated: ms_(v[i][5]), drawn: !!s_(v[i][6]), locked: !!s_(v[i][3]),
      nudged: ms_(v[i][8]), redraws: num_(v[i][9]), out: out_(v[i]), drew: pm[id] ? (names[pm[id]] || pm[id]) : '', santa: santaOf[id] ? (names[santaOf[id]] || santaOf[id]) : '' });
  }
  return out;
}

function adminUnlock_(id) {
  const v = rows_(), i = findRow_(v, id);
  if (i > 0) sheet_().getRange(i + 1, 4).clearContent();
  return true;
}

function adminReset_(id) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('BUSY');
  try {
    const sh = sheet_(), v = rows_(), p = pairsSheet_();
    const pv = p.getDataRange().getValues();
    for (let k = pv.length - 1; k >= 1; k--) {
      if (s_(pv[k][0]) === s_(id)) {
        const j = findRow_(v, s_(pv[k][1]));
        if (j > 0) sh.getRange(j + 1, 8).clearContent();
        p.deleteRow(k + 1);
      }
    }
    const i = findRow_(v, id);
    if (i > 0) sh.getRange(i + 1, 7).clearContent();
    return true;
  } finally { lock.releaseLock(); }
}

/** Loại / cho tham gia lại. Khi loại: gỡ mọi cặp liên quan, ai đã bốc trúng người này được bốc lại (không trừ lượt). */
function adminExclude_(id, on) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('BUSY');
  try {
    const sh = sheet_(), v = rows_(), i = findRow_(v, id);
    if (i < 0) throw new Error('NOT_FOUND');
    if (!s_(v[0][10])) sh.getRange(1, 11).setValue('Không tham gia');
    if (!on) { sh.getRange(i + 1, 11).clearContent(); return true; }
    const p = pairsSheet_(), pv = p.getDataRange().getValues();
    for (let k = pv.length - 1; k >= 1; k--) {
      const a = s_(pv[k][0]), b = s_(pv[k][1]);
      if (a === s_(id)) { const j = findRow_(v, b); if (j > 0) sh.getRange(j + 1, 8).clearContent(); p.deleteRow(k + 1); }
      else if (b === s_(id)) { const j = findRow_(v, a); if (j > 0) sh.getRange(j + 1, 7).clearContent(); p.deleteRow(k + 1); }
    }
    sh.getRange(i + 1, 7, 1, 2).clearContent();
    sh.getRange(i + 1, 11).setValue('Không');
    SpreadsheetApp.flush();
    return true;
  } finally { lock.releaseLock(); }
}

/** Mở lại tên trên trình duyệt khác: chọn tên là thêm trình duyệt này vào danh sách được dùng tên. */
function claim_(req) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('BUSY');
  try {
    const tok = s_(req.token);
    if (tok.length < 16) throw new Error('LOCKED');
    const v = rows_(), i = resolveRow_(v, req.id);
    if (i < 0) throw new Error('NOT_FOUND');
    if (out_(v[i])) throw new Error('EXCLUDED');
    const list = toks_(v[i]);
    if (list.indexOf(tok) < 0) list.push(tok);
    sheet_().getRange(i + 1, 4).setValue(list.slice(-6).join(','));
    v[i][3] = list.join(',');
    return { me: meInfo_(v, i), target: targetOf_(v, s_(v[i][0])) };
  } finally { lock.releaseLock(); }
}
