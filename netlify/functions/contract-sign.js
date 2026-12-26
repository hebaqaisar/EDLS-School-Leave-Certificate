// POST {t, signature: {name, font}, edits: {...}}: stores a typed signature and passes the contract on (employee -> employer -> HR).
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-sign', async (event) => {
  if (event.httpMethod !== 'POST') return C.out(405, { error: 'Method not allowed' });
  const body = JSON.parse(event.body || '{}'), sig = C.cleanSignature(body.signature), s = C.sheetsApi();
  const found = C.findByToken(await C.readRequests(s), body.t);
  if (!found) throw C.bad('This link is not valid or has expired.', 404);
  const { r, role } = found, status = C.cell(r, 'status'), type = C.cell(r, 'type'), def = C.CONTRACTS[type], now = new Date().toISOString();
  let values = C.parseJson(C.cell(r, 'data')) || {};
  const pkt = iso => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) + ' PKT';

  if (role === 'employee') {
    if (status !== C.ST.emp) throw C.bad('This contract has already been signed.', 409);
    const mayEdit = Object.keys(def.fields).filter(k => def.fields[k].employeeCanEdit);   // e.g. the employee can correct their own address, nothing else
    values = { ...values, ...C.cleanValues(type, { ...values, ...(body.edits || {}) }, { only: mayEdit }) };
    C.needEnv('EMPLOYER_EMAIL', 'HR_EMAIL');
    await C.setCells(s, r.row, [['data', JSON.stringify(values)], ['empSig', JSON.stringify(sig)], ['empAt', now], ['status', C.ST.empl]]);
    try {
      await C.sendMail(process.env.EMPLOYER_EMAIL, `Employment contract to sign: ${values.name} (${def.label})`,
        [`${values.name} has signed their ${def.title}. It now needs the employer’s signature.`, `Signed by the employee: ${pkt(now)}`], C.linkFor(C.cell(r, 'emplTok')), 'Open the contract and sign');
    } catch (e) {   // the signature is saved; tell HR so the link can be forwarded by hand
      await C.sendMail(process.env.HR_EMAIL, `Could not email the employer: ${values.name} (${def.label})`,
        ['The employee signed, but the email to the employer could not be sent. Please forward this link to the employer:'], C.linkFor(C.cell(r, 'emplTok')), 'Employer signing link').catch(() => {});
      return C.out(200, { ok: true, next: 'Your signature is saved. The email to the employer could not be sent, so HR has been told.' });
    }
    return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the contract has been sent to EDLS for the employer’s signature.' });
  }

  if (role === 'employer') {
    if (status === C.ST.emp) throw C.bad('This contract is waiting for the employee to sign first.', 409);
    if (status !== C.ST.empl) throw C.bad('This contract has already been signed.', 409);
    C.needEnv('HR_EMAIL');
    await C.setCells(s, r.row, [['emplSig', JSON.stringify(sig)], ['emplAt', now], ['status', C.ST.done]]);
    await C.sendMail(process.env.HR_EMAIL, `Signed employment contract ready: ${values.name} (${def.label})`,
      ['Both signatures are in. The signed employment contract is ready.', `Employee: ${values.name}`, `Signed by the employee: ${pkt(C.cell(r, 'empAt'))}`, `Signed by the employer: ${pkt(now)}`],
      C.linkFor(C.cell(r, 'finalTok')), 'Open the signed contract and save the PDF').catch(() => {});
    return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the signed contract has been sent back to HR.' });
  }
  throw C.bad('This link is only for viewing the signed contract.');
});
