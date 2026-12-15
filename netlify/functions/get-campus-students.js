const { google } = require('googleapis');

// Lists EVERY student at a campus (active and left) straight from the registration sheet.
//
// Env vars (same names as before, now pointing at the registration sheet):
//   GOOGLE_SERVICE_ACCOUNT_EMAIL
//   GOOGLE_PRIVATE_KEY_B64
//   STUDENTS_SHEET_ID    - the registration spreadsheet ID
//   STUDENTS_SHEET_TAB   - "CurrentRegistrations" (also the default)
//
// Columns are found by their heading: FULL NAME, STUDENT EDLS NO., MASTER_EDLS_ID, CAMPUS NO.,
// STUDENT CURRENT CATEGORY (falls back to STUDENT REGISTERED FOR), REGISTRATION STATUS, DATE OF LEAVING.
// A student who was registered more than once appears once: their Active row if they have one, otherwise their latest row.
// "category" doubles as both "Grade to which Admitted" and "Current Grade" on the certificate, as before.

const norm = c => /^o/i.test(String(c ?? '').trim()) ? 'off' : String(parseInt(String(c ?? '').replace(/\D/g, ''), 10) || '');   // "C01", "01" and 1 all match
const clean = h => String(h || '').replace(/\s+/g, ' ').trim().toLowerCase();
const iso = v => typeof v === 'number' ? new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10) : String(v || '').trim();

function findCol(headers, ...names){
  const lower = headers.map(clean);
  for (const n of names){ const i = lower.indexOf(n); if (i !== -1) return i; }
  return -1;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const { campus } = event.queryStringParameters || {};
  if (!campus) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing campus' }) };
  }

  try {
    const auth = new google.auth.JWT(
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      null,
      Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64 || '', 'base64').toString('utf8'),
      ['https://www.googleapis.com/auth/spreadsheets.readonly']
    );

    const sheets = google.sheets({ version: 'v4', auth });
    const tab = process.env.REGISTRATIONS_SHEET_TAB || 'CurrentRegistrations';

    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.REGISTRATIONS_SHEET_ID,
      range: `${tab}!A1:AZ`,
      valueRenderOption: 'UNFORMATTED_VALUE',
      dateTimeRenderOption: 'SERIAL_NUMBER'
    });

    const rows = result.data.values || [];
    if (rows.length < 2) {
      return { statusCode: 200, body: JSON.stringify({ students: [] }) };
    }

    const h = rows[0];
    const ix = {
      name: findCol(h, 'full name'),
      edls: findCol(h, 'student edls no.'),
      campus: findCol(h, 'campus no.'),
      status: findCol(h, 'registration status'),
      category: findCol(h, 'student current category'),
      reg: findCol(h, 'student registered for'),
      master: findCol(h, 'master_edls_id'),
      leaving: findCol(h, 'date of leaving')
    };
    const missing = Object.entries(ix).filter(([k, v]) => v === -1 && !['category', 'master', 'leaving'].includes(k)).map(([k]) => k);
    if (missing.length){
      console.error('get-campus-students: columns not found:', missing.join(', '));
      return { statusCode: 500, body: JSON.stringify({ error: 'Could not find expected columns in the registration sheet' }) };
    }

    const wanted = norm(campus);
    const cell = (row, i) => (i === -1 ? '' : row[i]);
    const byStudent = new Map(); // one entry per EDLS ID: an Active row wins, otherwise the latest row

    rows.slice(1).forEach(row => {
      const edlsId = String(cell(row, ix.edls) || '').trim();
      const name = String(cell(row, ix.name) || '').trim();
      if (!edlsId || !name || norm(cell(row, ix.campus)) !== wanted) return;

      const active = String(cell(row, ix.status) || '').trim().toLowerCase() === 'active';
      const previous = byStudent.get(edlsId);
      if (previous && previous.active && !active) return;
      byStudent.set(edlsId, {
        active,
        student: {
          name,
          edlsId,
          masterId: String(cell(row, ix.master) || '').trim(),
          category: String(cell(row, ix.category) || '').trim() || String(cell(row, ix.reg) || '').trim(),
          status: active ? 'Active' : 'Left',
          left: !active,
          leavingDate: active ? '' : iso(cell(row, ix.leaving))
        }
      });
    });

    const students = [...byStudent.values()].map(v => v.student).sort((a, b) => a.name.localeCompare(b.name));
    return { statusCode: 200, body: JSON.stringify({ students }) };
  } catch (err) {
    console.error('get-campus-students failed:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Could not load student list. Please try again.' })
    };
  }
};