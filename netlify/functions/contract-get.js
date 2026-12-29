// GET ?t=<token>: what the employee (or HR's final link) is allowed to see and do.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-get', async (event) => {
  if (event.httpMethod !== 'GET') return C.out(405, { error: 'Method not allowed' });
  const found = C.findByToken(await C.readRequests(C.sheetsApi()), (event.queryStringParameters || {}).t);
  if (!found) return C.out(404, { error: 'This link is not valid or has expired.' });
  const { r, role } = found, status = C.cell(r, 'status'), type = C.cell(r, 'type'), def = C.CONTRACTS[type] || { fields: {} };
  const res = { role, status, type, canSign: false, editable: [], message: '', values: C.parseJson(C.cell(r, 'data')) || {}, employeeSignature: null, employerSignature: null, employeeSignedAt: '', employerSignedAt: '' };
  const showEmployer = () => { res.employerSignature = C.parseJson(C.cell(r, 'emplSig')); res.employerSignedAt = C.cell(r, 'emplAt'); };
  const showEmployee = () => { res.employeeSignature = C.parseJson(C.cell(r, 'empSig')); res.employeeSignedAt = C.cell(r, 'empAt'); };

  if (status === C.ST.cancelled || status === C.ST.fail) res.message = 'This contract is no longer active. Please contact HR.';
  else if (role === 'employee') {
    showEmployer();   // EDLS has already signed; the employee sees that signature
    res.canSign = status === C.ST.emp;
    if (res.canSign) res.editable = Object.keys(def.fields).filter(k => def.fields[k].employeeCanEdit);
    else { res.message = 'You have already signed this contract. Thank you.'; showEmployee(); }
  } else if (status !== C.ST.done) res.message = 'This contract has not been signed by the employee yet.';
  else { showEmployer(); showEmployee(); }
  res.employeeLabel = def.employeeLabel || 'Employee';
  return C.out(200, res);
});
