// Shared pieces for the employment-contract flow: HR creates and sends the contract -> the employee signs -> HR is emailed and adds EDLS's signature -> done.
const { google } = require('googleapis');
const crypto = require('crypto');
const CONTRACTS = require('../../../contracts/contracts.js');

const SHEET_ID = () => process.env.EMPLOYEE_SHEET_ID || '1yzs54sJAEtoBWcX12PJisB9xO1M2uWp46rdBarzkBHI';
const REQ_TAB = 'ContractRequests';
const REQ_HEAD = ['Request ID', 'Created At', 'Status', 'Contract Type', 'Employee ID', 'Employee Name', 'Contract Data', 'Employee Token', 'Employer Token', 'Final Token',
  'Employee Email', 'Employee Signature', 'Employee Signed At', 'Employer Signature', 'Employer Signed At'];
const COL = { id: 0, created: 1, status: 2, type: 3, empId: 4, empName: 5, data: 6, empTok: 7, emplTok: 8, finalTok: 9, empEmail: 10, empSig: 11, empAt: 12, emplSig: 13, emplAt: 14 };
const ST = { emp: 'Waiting for Employee', empl: 'Waiting for HR', done: 'Complete', fail: 'Email failed', cancelled: 'Cancelled' };
const FONTS = ['dancing', 'vibes', 'caveat', 'sacramento'];   // must match the style choices on contracts/sign.html

const out = (code, body) => ({ statusCode: code, body: JSON.stringify(body) });
const bad = (message, code = 400) => Object.assign(new Error(message), { user: message, code });
const newToken = () => crypto.randomBytes(24).toString('hex');
const sheetsApi = () => google.sheets({ version: 'v4', auth: new google.auth.JWT(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, null,
  Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64 || '', 'base64').toString('utf8'), ['https://www.googleapis.com/auth/spreadsheets']) });

// --- HR access code: the employee list is personal data, so the HR page asks for a code (ACCESS_CODE in Netlify) ---
function requireAccess(event) {
  const want = process.env.ACCESS_CODE;
  if (!want) throw bad('ACCESS_CODE is not set in Netlify.', 500);
  const got = String((event.headers || {})['x-access-code'] || '');
  const a = crypto.createHash('sha256').update(got).digest(), b = crypto.createHash('sha256').update(want).digest();
  if (!crypto.timingSafeEqual(a, b)) throw bad('Wrong access code.', 401);
}

// --- reading the employee sheet (headings are matched loosely, so small spelling differences don't matter) ---
const norm = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, '');
function findCol(headers, ...names) {
  const h = headers.map(norm);
  for (const n of names) { const i = h.indexOf(norm(n)); if (i !== -1) return i; }
  for (const n of names) { const i = h.findIndex(x => x && x.includes(norm(n))); if (i !== -1) return i; }
  return -1;
}
async function tabTitle(s, ...wanted) {
  const meta = await s.spreadsheets.get({ spreadsheetId: SHEET_ID(), fields: 'sheets.properties.title' });
  const titles = meta.data.sheets.map(x => x.properties.title);
  for (const w of wanted) { const t = titles.find(x => norm(x) === norm(w)); if (t) return t; }
  return null;
}
async function readTab(s, title) {   // unformatted, so dates arrive as real dates and checkboxes as true/false
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET_ID(), range: `'${title}'!A1:AZ`, valueRenderOption: 'UNFORMATTED_VALUE' });
  const rows = r.data.values || [];
  return { headers: (rows[0] || []).map(x => String(x == null ? '' : x)), rows: rows.slice(1) };
}
function isoDate(v) {   // sheet date (real date or typed text, day first) -> yyyy-mm-dd, or ''
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10);
  const t = String(v == null ? '' : v).trim(), dmy = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : '';
}
const isActive = v => v === true || /^(true|yes|y|1|active)$/i.test(String(v == null ? '' : v).trim());
const validEmail = v => /^\S+@\S+\.\S+$/.test(String(v || '').trim());

// --- the ContractRequests tab (created on first use) ---
async function ensureReqTab(s) {
  if (await tabTitle(s, REQ_TAB)) return;
  await s.spreadsheets.batchUpdate({ spreadsheetId: SHEET_ID(), requestBody: { requests: [{ addSheet: { properties: { title: REQ_TAB } } }] } });
  await s.spreadsheets.values.update({ spreadsheetId: SHEET_ID(), range: `'${REQ_TAB}'!A1`, valueInputOption: 'RAW', requestBody: { values: [REQ_HEAD] } });
}
async function readRequests(s) {
  await ensureReqTab(s);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET_ID(), range: `'${REQ_TAB}'!A2:O` });
  return (r.data.values || []).map((row, i) => ({ row: i + 2, v: row }));
}
const cell = (r, k) => (r.v[COL[k]] === undefined ? '' : String(r.v[COL[k]]));
const setCells = (s, row, pairs) => s.spreadsheets.values.batchUpdate({ spreadsheetId: SHEET_ID(), requestBody: { valueInputOption: 'RAW',
  data: pairs.map(([k, v]) => ({ range: `'${REQ_TAB}'!${String.fromCharCode(65 + COL[k])}${row}`, values: [[v]] })) } });
function findByToken(rows, t) {
  t = String(t || '').trim(); if (t.length < 20) return null;
  for (const r of rows) {
    if (cell(r, 'empTok') === t) return { r, role: 'employee' };
    if (cell(r, 'emplTok') === t) return { r, role: 'employer' };   // HR's link to add EDLS's signature
    if (cell(r, 'finalTok') === t) return { r, role: 'final' };
  }
  return null;
}
const parseJson = v => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

// --- contract values: only the fields of that contract type, trimmed, required ones present, dates valid ---
function cleanValues(type, raw, { only } = {}) {
  const def = CONTRACTS[type]; if (!def) throw bad('Please choose which contract this is.');
  const vals = {};
  for (const [k, f] of Object.entries(def.fields)) {
    if (only && !only.includes(k)) continue;
    const v = String((raw || {})[k] == null ? '' : raw[k]).replace(/\s+/g, ' ').trim().slice(0, 200);
    if (f.required && !v) throw bad(`Please fill in: ${f.label}.`);
    if (v && f.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)))) throw bad(`${f.label} is not a valid date.`);
    if (v && f.type === 'amount') {   // an amount like "5000" or "5,000" is stored as "5,000"
      const digits = v.replace(/[,\s]/g, '');
      if (!/^\d{1,9}$/.test(digits)) throw bad(`${f.label} must be a number, for example 5,000.`);
      vals[k] = Number(digits).toLocaleString('en-US'); continue;
    }
    vals[k] = v;
  }
  return vals;
}
function cleanSignature(sig) {   // typed signature {name, font}: the page draws the name in a handwriting font
  const name = String((sig && sig.name) || '').replace(/\s+/g, ' ').trim();
  if (name.length < 2) throw bad('Please type your name to sign.');
  if (name.length > 60 || /[<>{}\[\]\\\/]/.test(name)) throw bad('Please type your name using letters only (up to 60 characters).');
  return { name, font: FONTS.includes(sig.font) ? sig.font : FONTS[0] };
}

// --- email: same Google Apps Script web app as the other EDLS emails (NOTIFY_URL + NOTIFY_SECRET) ---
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
const linkFor = t => `${(process.env.URL || '').replace(/\/$/, '')}/contracts/sign.html?t=${t}`;
const needEnv = (...names) => { for (const n of names) if (!process.env[n]) throw bad(`${n} is not set in Netlify.`, 500); };
const handle = (name, fn) => async (event) => {
  try { return await fn(event); }
  catch (e) { if (e.user) return out(e.code || 400, { error: e.user }); console.error(`${name} failed:`, e); return out(500, { error: 'Something went wrong. Please try again.' }); }
};

module.exports = { CONTRACTS, SHEET_ID, REQ_TAB, COL, ST, out, bad, newToken, sheetsApi, requireAccess, norm, findCol, tabTitle, readTab, isoDate, isActive, validEmail,
  readRequests, cell, setCells, findByToken, parseJson, cleanValues, cleanSignature, sendMail, linkFor, needEnv, handle };