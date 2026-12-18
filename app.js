const EXCLUDED_CAMPUSES = ['C11', 'C14'];

const campusSelect = document.getElementById('campus');
const studentSelect = document.getElementById('student');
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
  studentSelect.innerHTML = `<option value="" disabled selected>${placeholder}</option>`;
  studentSelect.disabled = true;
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
    studentSelect.innerHTML = '<option value="" disabled selected>Select student</option>' +
      currentStudents.map((s, i) => `<option value="${i}">${s.name} (${s.edlsId})</option>`).join('');
    studentSelect.disabled = false;
  } catch (err){
    resetStudentSelect('Could not load students');
  } finally {
    studentLoadState.classList.remove('show');
  }
});

studentSelect.addEventListener('change', () => {
  selectedStudent = currentStudents[studentSelect.value] || null;
  certPreview.classList.remove('show');
  downloadActions.style.display = 'none';
});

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
    document.getElementById('gradeAdmitted').value = selectedStudent.category;
    document.getElementById('currentGrade').value = selectedStudent.category;

    sendBtn.disabled = false;
    sendBtn.classList.remove('loading');
    sendBtn.querySelector('.btn-label').textContent = 'Send for signing';
    setDownloadStatus('The HOD will be emailed first, then the campus teacher. The signed copy comes back to you.', '');
    certPreview.classList.add('show');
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
