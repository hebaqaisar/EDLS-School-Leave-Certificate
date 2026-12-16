// Shared pieces for the certificate signing flow (HOD -> campus teacher -> back to the admin).
const { google } = require('googleapis');
const crypto = require('crypto');

const REQ_TAB = 'CertificateRequests';
const TEACH_TAB = 'CampusTeachers';
const HOD_EMAIL = process.env.HOD_EMAIL || 'darakhshanmasood@edlseducation.org';
const FINAL_EMAIL = process.env.FINAL_EMAIL || 'edlsgallery@edlseducation.org';
const REQ_HEAD = ['Request ID', 'Created At', 'Status', 'Serial', 'Campus', 'EDLS ID', 'Student Name', 'Certificate Data', 'HOD Token', 'Teacher Token', 'Final Token',
  'Teacher Email', 'HOD Signature', 'HOD Signed At', 'Teacher Signature', 'Teacher Signed At'];
const COL = { id: 0, created: 1, status: 2, serial: 3, campus: 4, edls: 5, name: 6, data: 7, hodTok: 8, teachTok: 9, finalTok: 10, teachEmail: 11, hodSig: 12, hodAt: 13, teachSig: 14, teachAt: 15 };
const ST = { hod: 'Waiting for HOD', teacher: 'Waiting for Teacher', done: 'Complete', fail: 'Email failed' };
const CERT_FIELDS = ['serialNo', 'regNo', 'certName', 'fatherName', 'dob', 'religion', 'admissionDate', 'gradeAdmitted', 'currentGrade', 'leavingDate', 'leavingReason', 'progress', 'remarks', 'certDate'];

const out = (code, body) => ({ statusCode: code, body: JSON.stringify(body) });
const bad = (message, code = 400) => Object.assign(new Error(message), { user: message, code });
const newToken = () => crypto.randomBytes(24).toString('hex');
const campusKey = c => String(parseInt(String(c ?? '').replace(/\D/g, ''), 10) || '');   // "C01", "01", 1 -> "1"
const sheetsApi = () => google.sheets({ version: 'v4', auth: new google.auth.JWT(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, null,
  Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64 || '', 'base64').toString('utf8'), ['https://www.googleapis.com/auth/spreadsheets']) });
const SID = () => { if (!process.env.SERIAL_SHEET_ID) throw bad('SERIAL_SHEET_ID is not set.', 500); return process.env.SERIAL_SHEET_ID; };

async function ensureTab(s, title, head, seed = []) {
  const meta = await s.spreadsheets.get({ spreadsheetId: SID(), fields: 'sheets.properties.title' });
  if (meta.data.sheets.some(x => x.properties.title === title)) return;
  await s.spreadsheets.batchUpdate({ spreadsheetId: SID(), requestBody: { requests: [{ addSheet: { properties: { title } } }] } });
  await s.spreadsheets.values.update({ spreadsheetId: SID(), range: `'${title}'!A1`, valueInputOption: 'RAW', requestBody: { values: [head, ...seed] } });
}
async function readRequests(s) {
  await ensureTab(s, REQ_TAB, REQ_HEAD);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SID(), range: `'${REQ_TAB}'!A2:P` });
  return (r.data.values || []).map((row, i) => ({ row: i + 2, v: row }));
}
const cell = (r, k) => (r.v[COL[k]] === undefined ? '' : String(r.v[COL[k]]));
const setCells = (s, row, pairs) => s.spreadsheets.values.batchUpdate({ spreadsheetId: SID(), requestBody: { valueInputOption: 'RAW',
  data: pairs.map(([k, v]) => { const L = String.fromCharCode(65 + COL[k]); return { range: `'${REQ_TAB}'!${L}${row}`, values: [[v]] }; }) } });
function findByToken(rows, t) {
  t = String(t || '').trim(); if (t.length < 20) return null;
  for (const r of rows) {
    if (cell(r, 'hodTok') === t) return { r, role: 'hod' };
    if (cell(r, 'teachTok') === t) return { r, role: 'teacher' };
    if (cell(r, 'finalTok') === t) return { r, role: 'final' };
  }
  return null;
}
const parseCert = r => { try { return JSON.parse(cell(r, 'data')); } catch { return {}; } };
const parseSig = v => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

// Mail goes through the same small Google Apps Script web app as the registration emails (NOTIFY_URL + NOTIFY_SECRET).
async function sendMail(to, subject, lines, link, linkText) {
  const url = process.env.NOTIFY_URL; if (!url) throw bad('Email is not set up yet (NOTIFY_URL is missing in Netlify).', 500);
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const text = [...lines, link ? `${linkText || 'Open'}: ${link}` : ''].filter(Boolean).join('\n');
  const html = `<p>${lines.map(esc).join('<br>')}</p>` + (link ? `<p><a href="${esc(link)}">${esc(linkText || 'Open')}</a></p>` : '');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ctl.signal,
      body: JSON.stringify({ secret: process.env.NOTIFY_SECRET || '', to, subject, text, html }) });
    const reply = (await res.text().catch(() => '')).trim().toLowerCase();
    if (!res.ok || reply === 'forbidden' || reply === 'error') throw new Error(`mail service said "${reply || res.status}"`);
  } catch (e) { console.error('sendMail failed:', e.message); throw bad('The email could not be sent. Please try again.', 502); }
  finally { clearTimeout(timer); }
}
const siteUrl = () => (process.env.URL || '').replace(/\/$/, '');
const linkFor = t => `${siteUrl()}/sign.html?t=${t}`;
const summary = (c, campus) => [`Student: ${c.certName}`, `Serial No.: ${c.serialNo}`, `EDLS ID: ${c.regNo}`, `Campus: ${campus}`, c.currentGrade ? `Grade: ${c.currentGrade}` : '',
  c.leavingDate ? `Date of leaving: ${c.leavingDate}` : '', c.leavingReason ? `Reason: ${c.leavingReason}` : ''].filter(Boolean);

module.exports = { REQ_TAB, TEACH_TAB, HOD_EMAIL, FINAL_EMAIL, REQ_HEAD, COL, ST, CERT_FIELDS, out, bad, newToken, campusKey, sheetsApi, SID, ensureTab,
  readRequests, cell, setCells, findByToken, parseCert, parseSig, sendMail, linkFor, summary };