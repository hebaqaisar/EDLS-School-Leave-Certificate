// GET ?t=<token>: what the employee, HR (adding EDLS's signature), or the final link is allowed to see and do.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-get', async (event) => {
  if (event.httpMethod !== 'GET') return C.out(405, { error: 'Method not allowed' });
  const found = C.findByToken(await C.readRequests(C.sheetsApi()), (event.queryStringParameters || {}).t);
  if (!found) return C.out(404, { error: 'This link is not valid or has expired.' });
  const { r, role } = found, status = C.cell(r, 'status'), type = C.cell(r, 'type'), def = C.CONTRACTS[type] || { fields: {} };
  const res = { role, status, type, canSign: false, editable: [], message: '', values: C.parseJson(C.cell(r, 'data')) || {}, employeeSignature: null, employerSignature: null, employeeSignedAt: '', employerSignedAt: '' };
  const showEmployee = () => { res.employeeSignature = C.parseJson(C.cell(r, 'empSig')); res.employeeSignedAt = C.cell(r, 'empAt'); };
  const showEmployer = () => { res.employerSignature = C.parseJson(C.cell(r, 'emplSig')); res.employerSignedAt = C.cell(r, 'emplAt'); };

  if (status === C.ST.cancelled || status === C.ST.fail) res.message = 'This contract is no longer active. Please contact HR.';
  else if (role === 'employee') {
    res.canSign = status === C.ST.emp;
    if (res.canSign) res.editable = Object.keys(def.fields).filter(k => def.fields[k].employeeCanEdit);
    else { res.message = 'You have already signed this contract. Thank you.'; showEmployee(); if (status === C.ST.done) showEmployer(); }
  } else if (role === 'employer') {
    if (status === C.ST.emp) res.message = 'This contract is waiting for the employee to sign first. You will get an email when it is ready for you.';
    else { showEmployee(); if (status === C.ST.empl) res.canSign = true; else { res.message = 'The contract is complete: both parties have signed.'; showEmployer(); } }
  } else if (status !== C.ST.done) res.message = 'This contract has not been signed by both parties yet.';
  else { showEmployee(); showEmployer(); }
  res.employeeLabel = def.employeeLabel || 'Employee';
  return C.out(200, res);
});