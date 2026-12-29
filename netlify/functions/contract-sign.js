// POST {t, signature: {name, font}, edits: {...}}: the employee's typed signature. The signed copy then goes to HR_EMAIL.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-sign', async (event) => {
  if (event.httpMethod !== 'POST') return C.out(405, { error: 'Method not allowed' });
  const body = JSON.parse(event.body || '{}'), sig = C.cleanSignature(body.signature), s = C.sheetsApi();
  const found = C.findByToken(await C.readRequests(s), body.t);
  if (!found) throw C.bad('This link is not valid or has expired.', 404);
  const { r, role } = found, status = C.cell(r, 'status'), type = C.cell(r, 'type'), def = C.CONTRACTS[type], now = new Date().toISOString();
  if (role !== 'employee') throw C.bad('This link is only for viewing the signed contract.');
  if (status !== C.ST.emp) throw C.bad('This contract has already been signed, or is no longer active.', 409);
  const pkt = iso => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) + ' PKT';

  let values = C.parseJson(C.cell(r, 'data')) || {};
  const mayEdit = Object.keys(def.fields).filter(k => def.fields[k].employeeCanEdit);   // e.g. the employee can correct their own address, nothing else
  values = { ...values, ...C.cleanValues(type, { ...values, ...(body.edits || {}) }, { only: mayEdit }) };
  C.needEnv('HR_EMAIL');
  await C.setCells(s, r.row, [['data', JSON.stringify(values)], ['empSig', JSON.stringify(sig)], ['empAt', now], ['status', C.ST.done]]);
  try {
    await C.sendMail(process.env.HR_EMAIL, `Signed employment contract ready: ${values.name} (${def.label})`,
      ['Both signatures are in. The signed employment contract is ready.', `Employee: ${values.name}`, `Signed for EDLS: ${pkt(C.cell(r, 'emplAt'))}`, `Signed by the employee: ${pkt(now)}`],
      C.linkFor(C.cell(r, 'finalTok')), 'Open the signed contract and save the PDF');
  } catch (e) {   // the signature is saved either way
    return C.out(200, { ok: true, next: 'Thank you. Your signature is saved. The email to HR could not be sent, so please let HR know that you have signed.' });
  }
  return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the signed contract has been sent back to EDLS HR.' });
});
