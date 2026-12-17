// POST {t, signature}: stores a signature and passes the certificate on (HOD -> teacher -> admin).


const C = require('./lib/common');

function cleanSignature(sig) {   // a drawn signature: {w, h, strokes: [[[x, y], ...], ...]}
  if (!sig || typeof sig !== 'object' || !Array.isArray(sig.strokes)) throw C.bad('Please draw your signature first.');
  const w = Number(sig.w), h = Number(sig.h);
  if (!(w >= 50 && w <= 1000 && h >= 40 && h <= 600)) throw C.bad('The signature is not valid.');
  let points = 0;
  const strokes = sig.strokes.slice(0, 80).map(st => (Array.isArray(st) ? st : []).map(p => [Number(p[0]), Number(p[1])])
    .filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] >= -5 && p[0] <= w + 5 && p[1] >= -5 && p[1] <= h + 5)).filter(st => st.length > 1);
  strokes.forEach(st => { points += st.length; });
  if (!strokes.length || points < 8) throw C.bad('Please draw your signature first.');
  if (points > 6000) throw C.bad('The signature is too long. Please clear it and draw it again.');
  return { w: Math.round(w), h: Math.round(h), strokes: strokes.map(st => st.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10])) };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return C.out(405, { error: 'Method not allowed' });
  try {
    const body = JSON.parse(event.body || '{}'), sig = cleanSignature(body.signature), s = C.sheetsApi();
    let found = C.findByToken(await C.readRequests(s), body.t);
    if (!found) throw C.bad('This link is not valid or has expired.', 404);
    const now = new Date().toISOString();

    if (found.role === 'hod') {
      if (C.cell(found.r, 'status') !== C.ST.hod) throw C.bad('This certificate has already been signed.', 409);
      await C.setCells(s, found.r.row, [['hodSig', JSON.stringify(sig)], ['hodAt', now], ['status', C.ST.teacher]]);
      const cert = C.parseCert(found.r), campus = C.cell(found.r, 'campus');
      try {
        await C.sendMail(C.cell(found.r, 'teachEmail'), `Leaving certificate to sign: ${cert.certName} (Campus ${campus})`,
          ['The HOD has signed this School Leaving Certificate. It now needs your signature as the teacher.', ...C.summary(cert, campus)],
          C.linkFor(C.cell(found.r, 'teachTok')), 'Open the certificate and sign');
      } catch (e) {   // the signature is saved; tell the admin so the link can be forwarded by hand
        await C.sendMail(C.FINAL_EMAIL, `Could not email the teacher: ${cert.certName} (Campus ${campus})`,
          ['The HOD signed, but the email to the teacher could not be sent. Please forward this link to the teacher:', C.cell(found.r, 'teachEmail')], C.linkFor(C.cell(found.r, 'teachTok')), 'Teacher signing link').catch(() => {});
        return C.out(200, { ok: true, next: 'Your signature is saved. The email to the teacher could not be sent, so the admin has been told.' });
      }
      return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the certificate has been sent to the campus teacher.' });
    }

    if (found.role === 'teacher') {
      const status = C.cell(found.r, 'status');
      if (status === C.ST.hod) throw C.bad('This certificate is waiting for the HOD to sign first.', 409);
      if (status !== C.ST.teacher) throw C.bad('This certificate has already been signed.', 409);
      await C.setCells(s, found.r.row, [['teachSig', JSON.stringify(sig)], ['teachAt', now], ['status', C.ST.done]]);
      const cert = C.parseCert(found.r), campus = C.cell(found.r, 'campus');
      await C.sendMail(C.FINAL_EMAIL, `Signed leaving certificate ready: ${cert.certName} (Campus ${campus})`,
        ['Both signatures are in. The signed School Leaving Certificate is ready.', ...C.summary(cert, campus), `Signed by the HOD: ${C.cell(found.r, 'hodAt').slice(0, 16).replace('T', ' ')} UTC`, `Signed by the teacher: ${now.slice(0, 16).replace('T', ' ')} UTC`],
        C.linkFor(C.cell(found.r, 'finalTok')), 'Open the signed certificate and download the PDF').catch(() => {});
      return C.out(200, { ok: true, next: 'Thank you. Your signature is saved and the signed certificate has been sent back to the admin.' });
    }
    throw C.bad('This link is only for viewing the signed certificate.');
  } catch (e) {
    if (e.user) return C.out(e.code || 400, { error: e.user });
    console.error('submit-signature failed:', e); return C.out(500, { error: 'Something went wrong. Please try again.' });
  }
};