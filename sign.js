// Signing page for the HOD, the campus teacher, and the admin's final copy.
// The link carries a private token (?t=...); the server decides what that token may do.
const token = new URLSearchParams(location.search).get('t') || '';
const $ = id => document.getElementById(id);
const EDITABLE = ['leavingDate', 'leavingReason', 'progress', 'remarks', 'certDate'];
const FIELD_IDS = { serialNo: 'serialNo', regNo: 'regNo', certName: 'certName', fatherName: 'fatherName', dob: 'dob', religion: 'religion',
  admissionDate: 'admissionDate', gradeAdmitted: 'gradeAdmitted', currentGrade: 'currentGrade', leavingDate: 'leavingDate',
  leavingReason: 'leavingReason', progress: 'progress', remarks: 'remarks', certDate: 'certDate' };
const ROLE_LABEL = { hod: 'HOD', teacher: 'TEACHER', final: 'SIGNED COPY' };

let state = null;

function showNotice(text, kind){
  const n = $('notice');
  n.textContent = text;
  n.className = 'notice no-print' + (kind ? ' ' + kind : '');
  n.style.display = text ? 'block' : 'none';
}

function formatDateForPrint(iso){
  const [y, m, d] = String(iso || '').split('-');
  if (!y || !m || !d) return iso || '';
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1]} ${y}`;
}
function fillPrintDateSpans(){
  $('leavingDatePrint').textContent = formatDateForPrint($('leavingDate').value);
  $('certDatePrint').textContent = formatDateForPrint($('certDate').value);
}

function renderSignature(box, sig){
  box.innerHTML = '';
  box.classList.remove('empty');
  if (!sig || !sig.name){
    box.innerHTML = '<span class="sig-hint">Awaiting signature</span>';
    box.classList.add('empty');
    return;
  }
  const span = document.createElement('span');
  span.className = 'typed-sig font-' + (sig.font || 'dancing');
  span.textContent = sig.name;   // textContent: a typed name can never inject HTML
  box.appendChild(span);
}

function fillCert(cert, editable){
  Object.entries(FIELD_IDS).forEach(([key, id]) => { if ($(id)) $(id).value = cert[key] || ''; });
  EDITABLE.forEach(id => {
    const el = $(id);
    const canEdit = editable && !(id === 'leavingDate' && cert.leavingDate);   // a leaving date from the registration sheet is locked
    el.readOnly = !canEdit;
    if (el.tagName === 'INPUT' && el.type === 'date') el.disabled = !canEdit;
  });
  growAll();
}

function autoGrow(t){ t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }   // height follows the text
function growAll(){ document.querySelectorAll('.cert-field textarea').forEach(autoGrow); }

function currentFont(){ return document.querySelector('input[name="sigFont"]:checked').value; }

function updateLivePreview(){
  if (!state || !state.canSign) return;
  const box = state.role === 'hod' ? $('headSigBox') : $('teacherSigBox');
  const name = $('signName').value.trim();
  renderSignature(box, name ? { name, font: currentFont() } : null);
  document.querySelectorAll('#fontChoices .typed-sig').forEach(s => { s.textContent = name || 'Your Name'; });
}

async function load(){
  if (!token){ $('intro').textContent = ''; showNotice('This link is not valid.', 'error'); return; }
  try{
    const res = await fetch('/.netlify/functions/get-signing?t=' + encodeURIComponent(token));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not load the certificate.');
    state = data;
    $('roleBadge').textContent = ROLE_LABEL[data.role] || 'SIGN';
    document.title = `${data.cert.certName || 'Certificate'} — EDLS`;
    fillCert(data.cert, data.canSign);
    renderSignature($('headSigBox'), data.hodSignature);
    renderSignature($('teacherSigBox'), data.teacherSignature);

    if (data.canSign){
      $('intro').innerHTML = `<span class="dot"></span>Campus ${data.campus}: please review, add anything missing, and sign.`;
      if (!$('certDate').value) $('certDate').value = new Date().toISOString().slice(0, 10);
      $('signPanel').style.display = 'block';
    } else {
      $('intro').innerHTML = `<span class="dot"></span>Campus ${data.campus}`;
      if (data.message) showNotice(data.message);
      if (data.role === 'final' && data.status === 'Complete'){
        $('finalActions').style.display = 'flex';
        $('intro').innerHTML = `<span class="dot"></span>Campus ${data.campus}: both signatures received.`;
      }
    }
  } catch (err){
    $('intro').textContent = '';
    document.querySelector('.cert-preview').style.display = 'none';
    showNotice(err.message, 'error');
  }
}

$('signName').addEventListener('input', updateLivePreview);
document.querySelectorAll('input[name="sigFont"]').forEach(r => r.addEventListener('change', updateLivePreview));
document.querySelectorAll('.cert-field textarea').forEach(t => t.addEventListener('input', () => autoGrow(t)));
window.addEventListener('resize', growAll);
window.addEventListener('beforeprint', growAll);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(growAll);

$('signBtn').addEventListener('click', async () => {
  const status = $('signStatus');
  const setS = (t, k) => { status.textContent = t; status.className = 'status' + (k ? ' ' + k : ''); };
  const name = $('signName').value.trim();
  if (name.length < 2) return setS('Please type your name first.', 'error');
  if (!$('leavingDate').value || !$('leavingReason').value.trim() || !$('certDate').value)
    return setS('Please fill in the date of leaving, the reason of leaving and the date of issue.', 'error');
  if (!$('signConfirm').checked) return setS('Please tick the confirmation box.', 'error');

  const edits = Object.fromEntries(EDITABLE.map(id => [id, $(id).value]));
  $('signBtn').disabled = true;
  $('signBtn').classList.add('loading');
  setS('', '');
  try{
    const res = await fetch('/.netlify/functions/submit-signature', {
      method: 'POST',
      body: JSON.stringify({ t: token, signature: { name, font: currentFont() }, edits })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not save your signature.');
    $('signPanel').style.display = 'none';
    fillCert({ ...state.cert, ...edits }, false);
    showNotice(data.next || 'Thank you. Your signature is saved.', 'success');
    state.canSign = false;
  } catch (err){
    setS(err.message, 'error');
    $('signBtn').disabled = false;
    $('signBtn').classList.remove('loading');
  }
});

$('download-btn').addEventListener('click', () => {
  fillPrintDateSpans();
  window.print();
});

load();