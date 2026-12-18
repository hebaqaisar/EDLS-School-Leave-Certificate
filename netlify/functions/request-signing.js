// POST: the admin sends a finished certificate for signing. HOD signs first, then the campus teacher; the signed copy comes back to FINAL_EMAIL.
const C = require('./lib/common');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return C.out(405, { error: 'Method not allowed' });
  try {
    const body = JSON.parse(event.body || '{}'), raw = body.cert || {}, campus = String(body.campus || '').trim();
    const cert = Object.fromEntries(C.CERT_FIELDS.map(k => [k, String(raw[k] ?? '').trim().slice(0, 2000)]));
    if (!campus || !cert.serialNo || !cert.certName || !cert.regNo) throw C.bad('The certificate is incomplete. Generate it again first.');
    // leaving date / reason / progress / remarks / issue date can be left blank here: the HOD and the teacher fill them in when they sign.

    const s = C.sheetsApi();
    await C.ensureTab(s, C.TEACH_TAB, ['Campus', 'Teacher Name', 'Teacher Email'], [['01', '', 'zobianadeem51@gmail.com']]);
    const teachers = (await s.spreadsheets.values.get({ spreadsheetId: C.SID(), range: `'${C.TEACH_TAB}'!A2:C` })).data.values || [];
    const t = teachers.find(r => C.campusKey(r[0]) === C.campusKey(campus) && /^\S+@\S+\.\S+$/.test(String(r[2] || '').trim()));
    if (!t) throw C.bad(`No teacher email is set for campus ${campus}. Add it in the "${C.TEACH_TAB}" tab of the certificate spreadsheet, then try again.`);
    const teacherEmail = String(t[2]).trim();

    const rows = await C.readRequests(s);
    const existing = rows.find(r => C.cell(r, 'serial') === cert.serialNo && C.cell(r, 'status') !== C.ST.fail);
    if (existing) throw C.bad('This certificate has already been sent for signing.', 409);

    const id = 'CR' + Date.now().toString(36).toUpperCase(), hodTok = C.newToken(), teachTok = C.newToken(), finalTok = C.newToken();
    await s.spreadsheets.values.append({ spreadsheetId: C.SID(), range: `'${C.REQ_TAB}'!A:P`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [[id, new Date().toISOString(), C.ST.hod, cert.serialNo, campus, cert.regNo, cert.certName, JSON.stringify(cert), hodTok, teachTok, finalTok, teacherEmail, '', '', '', '']] } });

    try {
      await C.sendMail(C.HOD_EMAIL, `Leaving certificate to sign: ${cert.certName} (Campus ${campus})`,
        ['A School Leaving Certificate is waiting for your signature as Headmistress / HOD.', ...C.summary(cert, campus), 'After you sign, it goes to the campus teacher.'],
        C.linkFor(hodTok), 'Open the certificate and sign');
    } catch (e) {
      const after = await C.readRequests(s), mine = after.find(r => C.cell(r, 'id') === id);
      if (mine) await C.setCells(s, mine.row, [['status', C.ST.fail]]);
      throw e;
    }
    return C.out(200, { ok: true, hod: C.HOD_EMAIL, teacher: teacherEmail, final: C.FINAL_EMAIL });
  } catch (e) {
    if (e.user) return C.out(e.code || 400, { error: e.user });
    console.error('request-signing failed:', e); return C.out(500, { error: 'Something went wrong. Please try again.' });
  }
};