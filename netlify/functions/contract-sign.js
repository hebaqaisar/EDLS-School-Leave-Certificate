// POST {t, signature: {name, font}, edits: {...}}: a typed signature. Employee first, then HR adds EDLS's signature.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-sign', async (event) => {
  if (event.httpMethod !== 'POST') return C.out(405, { error: 'Method not allowed' });
  const body = JSON.parse(event.body || '{}'), sig = C.cleanSignature(body.signature), s = C.sheetsApi();
  const found = C.findByToken(await C.readRequests(s), body.t);
  if (!found) throw C.bad('This link is not valid or has expired.', 404);
  const { r, role } = found, status = C.cell(r, 'status'), type = C.cell(r, 'type'), def = C.CONTRACTS[type], now = new Date().toISOString();
  const pkt = iso => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) + ' PKT';
  let values = C.parseJson(C.cell(r, 'data')) || {};

  if (role === 'employee') {
    if (status !== C.ST.emp) throw C.bad('This contract has already been signed, or is no longer active.', 409);
    const mayEdit = Object.keys(def.fields).filter(k => def.fields[k].employeeCanEdit);   // e.g. the employee can correct their own address, nothing else
    values = { ...values, ...C.cleanValues(type, { ...values, ...(body.edits || {}) }, { only: mayEdit }) };
    C.needEnv('HR_EMAIL');
    await C.setCells(s, r.row, [['data', JSON.stringify(values)], ['empSig', JSON.stringify(sig)], ['empAt', now], ['status', C.ST.empl]]);
    try {
      await C.sendMail(process.env.HR_EMAIL, `Employment contract signed by the employee: ${values.name} (${def.label})`,
        [`${values.name} has signed their ${def.title}. It now needs EDLS’s signature.`, `Signed by the employee: ${pkt(now)}`], C.linkFor(C.cell(r, 'emplTok')), 'Open the contract and sign for EDLS');
    } catch (e) {   // the employee's signature is saved either way
      return C.out(200, { ok: true, next: 'Thank you. Your signature is saved. The email to HR could not be sent, so please let HR know that you have signed.' });
    }
    return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the contract has been sent to EDLS HR for the employer’s signature.' });
  }

  if (role === 'employer') {
    if (status === C.ST.emp) throw C.bad('This contract is waiting for the employee to sign first.', 409);
    if (status !== C.ST.empl) throw C.bad('This contract has already been signed, or is no longer active.', 409);
    await C.setCells(s, r.row, [['emplSig', JSON.stringify(sig)], ['emplAt', now], ['status', C.ST.done]]);
    return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the contract is complete. Use “Save as PDF” below.' });
  }
  throw C.bad('This link is only for viewing the signed contract.');
});