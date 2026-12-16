// GET ?t=<token>: what a signer (or the admin's final link) is allowed to see and do.
const C = require('./lib/common');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return C.out(405, { error: 'Method not allowed' });
  try {
    const found = C.findByToken(await C.readRequests(C.sheetsApi()), (event.queryStringParameters || {}).t);
    if (!found) return C.out(404, { error: 'This link is not valid or has expired.' });
    const { r, role } = found, status = C.cell(r, 'status');
    const res = { role, status, canSign: false, message: '', campus: C.cell(r, 'campus'), cert: C.parseCert(r), hodSignature: null, teacherSignature: null };
    if (role === 'hod') {
      res.canSign = status === C.ST.hod;
      if (!res.canSign) res.message = 'You have already signed this certificate. Thank you.';
      res.hodSignature = C.parseSig(C.cell(r, 'hodSig'));
    } else if (role === 'teacher') {
      if (status === C.ST.hod) res.message = 'This certificate is waiting for the HOD to sign first. You will get another email when it is ready for you.';
      else if (status === C.ST.teacher) res.canSign = true;
      else res.message = 'You have already signed this certificate. Thank you.';
      if (status !== C.ST.hod) res.hodSignature = C.parseSig(C.cell(r, 'hodSig'));
      if (status === C.ST.done) res.teacherSignature = C.parseSig(C.cell(r, 'teachSig'));
    } else {
      if (status !== C.ST.done) res.message = 'This certificate has not been signed by everyone yet.';
      else { res.hodSignature = C.parseSig(C.cell(r, 'hodSig')); res.teacherSignature = C.parseSig(C.cell(r, 'teachSig')); }
    }
    return C.out(200, res);
  } catch (e) {
    if (e.user) return C.out(e.code || 400, { error: e.user });
    console.error('get-signing failed:', e); return C.out(500, { error: 'Could not load the certificate. Please try again.' });
  }
};