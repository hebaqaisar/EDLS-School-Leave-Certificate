// POST {t, signature: {name, font}, edits: {...}}: stores the typed signature (and any text the signer filled in) and passes the certificate on (HOD -> teacher -> admin).


const C = require('./lib/common');

const FONTS = ['dancing', 'vibes', 'caveat', 'sacramento'];   // must match the font choices on sign.html
const EDITABLE = ['leavingDate', 'leavingReason', 'progress', 'remarks', 'certDate'];   // the fields the HOD / teacher may fill in or change
const REQUIRED = { leavingDate: 'date of leaving', leavingReason: 'reason of leaving', certDate: 'date of issue' };

function cleanSignature(sig) {   // a typed signature: {name, font}. The page draws the name in a handwriting font.
  const name = String((sig && sig.name) || '').replace(/\s+/g, ' ').trim();
  if (name.length < 2) throw C.bad('Please type your name to sign.');
  if (name.length > 60 || /[<>{}\[\]\\\/]/.test(name)) throw C.bad('Please type your name using letters only (up to 60 characters).');
  return { name, font: FONTS.includes(sig.font) ? sig.font : FONTS[0] };
}

function applyEdits(cert, edits) {   // only the text fields are editable; names, serial no., etc. can never be changed from a signing link
  const next = { ...cert };
  for (const k of EDITABLE) {
    if (k === 'leavingDate' && cert.leavingDate) continue;   // already taken from the registration sheet: locked
    if (edits && typeof edits[k] === 'string') next[k] = edits[k].trim().slice(0, 2000);
  }
  for (const [k, label] of Object.entries(REQUIRED)) if (!next[k]) throw C.bad(`Please fill in the ${label} before signing.`);
  return next;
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
      const cert = applyEdits(C.parseCert(found.r), body.edits), campus = C.cell(found.r, 'campus');
      await C.setCells(s, found.r.row, [['data', JSON.stringify(cert)], ['hodSig', JSON.stringify(sig)], ['hodAt', now], ['status', C.ST.teacher]]);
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
      const cert = applyEdits(C.parseCert(found.r), body.edits), campus = C.cell(found.r, 'campus');
      await C.setCells(s, found.r.row, [['data', JSON.stringify(cert)], ['teachSig', JSON.stringify(sig)], ['teachAt', now], ['status', C.ST.done]]);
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