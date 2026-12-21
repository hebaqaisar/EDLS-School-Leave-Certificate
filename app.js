const EXCLUDED_CAMPUSES = ['C11', 'C14'];

const campusSelect = document.getElementById('campus');
const studentSearch = document.getElementById('studentSearch');
const studentList = document.getElementById('studentList');
const studentLoadState = document.getElementById('studentLoadState');
const generateBtn = document.getElementById('generate-btn');
const statusEl = document.getElementById('status');
const certPreview = document.getElementById('certPreview');
const downloadActions = document.getElementById('downloadActions');
const downloadStatus = document.getElementById('downloadStatus');
const sendBtn = document.getElementById('send-btn');

// Campus dropdown C01–C15 excl. C11/C14 (no Off Campus — leaving
// certificates are a regular-campus admin task; add it here later if needed)
for (let i = 1; i <= 16; i++){
  const code = 'C' + String(i).padStart(2, '0');
  if (EXCLUDED_CAMPUSES.includes(code)) continue;
  const opt = document.createElement('option');
  opt.value = code;
  opt.textContent = code;
  campusSelect.appendChild(opt);
}

let currentStudents = [];
let selectedStudent = null;

function resetStudentSelect(placeholder){
  studentSearch.value = '';
  studentSearch.placeholder = placeholder;
  studentSearch.disabled = true;
  studentList.hidden = true;
  studentList.innerHTML = '';
}
function setStatus(text, kind){
  statusEl.textContent = text;
  statusEl.className = 'status' + (kind ? ' ' + kind : '');
}

campusSelect.addEventListener('change', async () => {
  resetStudentSelect('Loading…');
  currentStudents = [];
  selectedStudent = null;
  certPreview.classList.remove('show');
  downloadActions.style.display = 'none';
  if (!campusSelect.value) return;

  studentLoadState.classList.add('show');
  try{
    const res = await fetch(`/.netlify/functions/get-campus-students?campus=${encodeURIComponent(campusSelect.value)}`);
    if (!res.ok) throw new Error('Could not load students.');
    const json = await res.json();
    currentStudents = json.students || [];
    if (!currentStudents.length){
      resetStudentSelect('No students found');
      return;
    }
    studentSearch.placeholder = `Search by EDLS ID or name (${currentStudents.length} students)`;
    studentSearch.disabled = false;
  } catch (err){
    resetStudentSelect('Could not load students');
  } finally {
    studentLoadState.classList.remove('show');
  }
});

// --- Searchable student picker: type part of an EDLS ID or a name ---
const MAX_SHOWN = 80;
let comboItems = [];     // students currently listed
let comboActive = -1;    // keyboard-highlighted row
const squash = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');   // "C01_EDLS 0012" and "c01edls0012" match

function studentLabel(s){ return `${s.name} (${s.edlsId})`; }

function renderStudentList(){
  const q = squash(studentSearch.value);
  const matches = currentStudents.filter(s => !q || squash(s.edlsId).includes(q) || squash(s.name).includes(q));
  comboItems = matches.slice(0, MAX_SHOWN);
  comboActive = comboItems.length ? 0 : -1;
  if (!matches.length){
    studentList.innerHTML = '<div class="combo-empty">No student matches that search</div>';
  } else {
    studentList.innerHTML = comboItems.map((s, i) =>
      `<div class="combo-item${i === 0 ? ' active' : ''}" role="option" data-i="${i}"><span class="combo-id"></span><span class="combo-name"></span></div>`).join('') +
      (matches.length > MAX_SHOWN ? `<div class="combo-empty">${matches.length - MAX_SHOWN} more: keep typing to narrow down</div>` : '');
    studentList.querySelectorAll('.combo-item').forEach((el, i) => {   // textContent, so names can never inject HTML
      el.querySelector('.combo-id').textContent = comboItems[i].edlsId;
      el.querySelector('.combo-name').textContent = comboItems[i].name;
    });
  }
  studentList.hidden = false;
}

function pickStudent(s){
  selectedStudent = s;
  studentSearch.value = studentLabel(s);
  studentList.hidden = true;
  certPreview.classList.remove('show');
  downloadActions.style.display = 'none';
}

function setActive(i){
  const rows = studentList.querySelectorAll('.combo-item');
  if (!rows.length) return;
  comboActive = (i + rows.length) % rows.length;
  rows.forEach((r, k) => r.classList.toggle('active', k === comboActive));
  rows[comboActive].scrollIntoView({ block: 'nearest' });
}

studentSearch.addEventListener('focus', () => { if (!studentSearch.disabled){ studentSearch.select(); renderStudentList(); } });
studentSearch.addEventListener('input', () => {
  selectedStudent = null;               // typing again means the earlier pick no longer applies
  certPreview.classList.remove('show');
  downloadActions.style.display = 'none';
  renderStudentList();
});
studentSearch.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown'){ e.preventDefault(); studentList.hidden ? renderStudentList() : setActive(comboActive + 1); }
  else if (e.key === 'ArrowUp'){ e.preventDefault(); setActive(comboActive - 1); }
  else if (e.key === 'Enter'){ if (!studentList.hidden && comboItems[comboActive]){ e.preventDefault(); pickStudent(comboItems[comboActive]); } }
  else if (e.key === 'Escape'){ studentList.hidden = true; }
});
studentList.addEventListener('mousedown', e => {   // mousedown (not click) so it fires before the input loses focus
  const row = e.target.closest('.combo-item');
  if (!row) return;
  e.preventDefault();
  pickStudent(comboItems[Number(row.dataset.i)]);
});
studentSearch.addEventListener('blur', () => { studentList.hidden = true; });

generateBtn.addEventListener('click', async () => {
  if (!selectedStudent){
    setStatus('Please select a student first.', 'error');
    return;
  }
  setStatus('', '');
  generateBtn.disabled = true;
  generateBtn.classList.add('loading');

  try{
    const res = await fetch(`/.netlify/functions/get-registration-details?edlsId=${encodeURIComponent(selectedStudent.edlsId)}`);
    if (!res.ok){
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || 'Could not load registration details.');
    }
    const details = await res.json();

    const serialRes = await fetch('/.netlify/functions/get-next-serial', { method: 'POST' });
    if (!serialRes.ok){
      const errBody = await serialRes.json().catch(() => ({}));
      throw new Error(errBody.error || 'Could not get serial number.');
    }
    const serialData = await serialRes.json();

    const campus = campusSelect.value;
    document.getElementById('serialNo').value = serialData.serial;
    document.getElementById('regNo').value = `${selectedStudent.edlsId}`;
    document.getElementById('certName').value = `${details.firstName} ${details.lastName}`.trim();
    document.getElementById('fatherName').value = details.fatherName;
    document.getElementById('dob').value = details.dob;
    document.getElementById('admissionDate').value = details.admissionDate;
    const leavingEl = document.getElementById('leavingDate');
    leavingEl.value = details.leavingDate || selectedStudent.leavingDate || '';
    leavingEl.disabled = !!leavingEl.value;   // taken from the registration sheet: not typed by hand (stays open only if the sheet has no date)
    leavingEl.title = leavingEl.value ? 'Taken from the registration sheet' : '';
    document.getElementById('gradeAdmitted').value = selectedStudent.category;
    document.getElementById('currentGrade').value = selectedStudent.category;

    sendBtn.disabled = false;
    sendBtn.classList.remove('loading');
    sendBtn.querySelector('.btn-label').textContent = 'Send for signing';
    setDownloadStatus('The HOD will be emailed first, then the campus teacher. The signed copy comes back to you.', '');
    certPreview.classList.add('show');
    growAll();
    downloadActions.style.display = 'flex';
    certPreview.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err){
    setStatus(err.message || 'Could not generate certificate.', 'error');
  } finally {
    generateBtn.disabled = false;
    generateBtn.classList.remove('loading');
  }
});

// --- Local test mode: open certificate.html?test=1 to preview the
// certificate + PDF flow without any backend/deployment — fills in dummy
// data and reveals the preview immediately. Safe to leave in; does nothing
// unless that exact query param is present.
if (new URLSearchParams(location.search).get('test') === '1'){
  document.getElementById('regNo').value = 'C01_EDLS0001';
  document.getElementById('certName').value = 'Test Student';
  document.getElementById('fatherName').value = 'Test Father Name';
  document.getElementById('dob').value = '2012-05-14';
  document.getElementById('admissionDate').value = '2020-01-10';
  document.getElementById('gradeAdmitted').value = 'Year 4';
  document.getElementById('currentGrade').value = 'Year 4';
  certPreview.classList.add('show');
  downloadActions.style.display = 'flex';
}

// --- Send for signing: HOD (email) -> campus teacher (email) -> back to the admin ---
const CERT_IDS = ['serialNo', 'regNo', 'certName', 'fatherName', 'dob', 'religion', 'admissionDate', 'gradeAdmitted', 'currentGrade', 'leavingDate', 'leavingReason', 'progress', 'remarks', 'certDate'];

function setDownloadStatus(text, kind){
  downloadStatus.textContent = text;
  downloadStatus.className = 'status' + (kind ? ' ' + kind : '');
}

sendBtn.addEventListener('click', async () => {
  const cert = Object.fromEntries(CERT_IDS.map(id => [id, document.getElementById(id).value]));
  setDownloadStatus('', '');
  sendBtn.disabled = true;
  sendBtn.classList.add('loading');
  try{
    const res = await fetch('/.netlify/functions/request-signing', {
      method: 'POST',
      body: JSON.stringify({ campus: campusSelect.value, cert })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Could not send the certificate for signing.');
    setDownloadStatus('Sent. The HOD has been emailed; you will get the signed copy by email once the teacher has signed too.', 'success');
    sendBtn.querySelector('.btn-label').textContent = 'Sent';   // stays disabled so the same certificate cannot be sent twice
  } catch (err){
    setDownloadStatus(err.message, 'error');
    sendBtn.disabled = false;
    sendBtn.classList.remove('loading');
  }
});


// --- Progress / remarks boxes grow with the text (no drag handle) ---
function autoGrow(t){ t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
function growAll(){ document.querySelectorAll('.cert-field textarea').forEach(autoGrow); }
document.querySelectorAll('.cert-field textarea').forEach(t => t.addEventListener('input', () => autoGrow(t)));
window.addEventListener('resize', growAll);
window.addEventListener('beforeprint', growAll);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(growAll);