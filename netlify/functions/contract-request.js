// POST (HR access code) {type, employeeId, email, values, signature: {name, font}}:
// HR signs for EDLS right here (no email needed for that), then the employee is emailed to sign.
// When the employee signs, the signed copy is emailed to HR_EMAIL.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-request', async (event) => {
  if (event.httpMethod !== 'POST') return C.out(405, { error: 'Method not allowed' });
  C.requireAccess(event);
  C.needEnv('HR_EMAIL');
  const body = JSON.parse(event.body || '{}'), type = String(body.type || ''), employeeId = String(body.employeeId || '').trim().slice(0, 60);
  const values = C.cleanValues(type, body.values), email = String(body.email || '').trim(), def = C.CONTRACTS[type];
  if (!employeeId) throw C.bad('Please choose an employee first.');
  if (!C.validEmail(email)) throw C.bad('Please enter the employee’s email address. The contract is sent there to be signed.');
  const sig = C.cleanSignature(body.signature);   // the employer's (HR's) typed signature

  const s = C.sheetsApi(), rows = await C.readRequests(s);
  const dupe = rows.find(r => C.cell(r, 'empId') === employeeId && C.cell(r, 'type') === type && ![C.ST.fail, C.ST.cancelled].includes(C.cell(r, 'status')));
  if (dupe) throw C.bad(`A ${def.label} contract for this employee has already been sent (${C.cell(dupe, 'status')}). To send a new one, set that row's Status to "${C.ST.cancelled}" in the ${C.REQ_TAB} tab first.`, 409);

  const id = 'EC' + Date.now().toString(36).toUpperCase(), empTok = C.newToken(), finalTok = C.newToken(), now = new Date().toISOString();
  await s.spreadsheets.values.append({ spreadsheetId: C.SHEET_ID(), range: `'${C.REQ_TAB}'!A:O`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[id, now, C.ST.emp, type, employeeId, values.name, JSON.stringify(values), empTok, '', finalTok, email, '', '', JSON.stringify(sig), now]] } });
  try {
    await C.sendMail(email, `Your EDLS ${def.label} employment contract: please review and sign`,
      [`Dear ${values.name},`, `Your ${def.title} with EDvantage Digital Learning System (EDLS) has been prepared and signed for EDLS by ${sig.name}.`, 'Please read it and add your digital signature. Once you sign, the signed copy is sent back to EDLS HR.'],
      C.linkFor(empTok), 'Open the contract and sign');
  } catch (e) {
    const mine = (await C.readRequests(s)).find(r => C.cell(r, 'id') === id);
    if (mine) await C.setCells(s, mine.row, [['status', C.ST.fail]]);
    throw e;
  }
  return C.out(200, { ok: true, sentTo: email });
});
