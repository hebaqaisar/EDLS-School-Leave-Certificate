// HR page: pick the contract type and employee, check the pre-filled contract, send it for signing.
const $ = id => document.getElementById(id);
let accessCode = sessionStorage.getItem('edlsHrCode') || '';
let employees = [], selected = null, details = null, type = '', values = {}, emailFor = '';

async function api(fn, { method = 'GET', body } = {}) {
  const res = await fetch('/.netlify/functions/' + fn, { method, headers: { 'x-access-code': accessCode }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { code: res.status });
  return data;
}
const setStatus = (el, text, kind) => { el.textContent = text; el.className = 'status' + (kind ? ' ' + kind : ''); };

// --- access code + employee list ---
async function loadEmployees() {
  const data = await api('contract-employees');
  employees = data.employees;
  sessionStorage.setItem('edlsHrCode', accessCode);
  $('gate').hidden = true; $('main').hidden = false;
  $('empSearch').placeholder = `Search by employee ID or name (${employees.length} employees)`;
  $('empSearch').disabled = false;
}
$('unlockBtn').addEventListener('click', async () => {
  accessCode = $('code').value.trim();
  if (!accessCode) return setStatus($('gateStatus'), 'Please enter the access code.', 'error');
  setStatus($('gateStatus'), 'Checking…');
  try { await loadEmployees(); } catch (e) { setStatus($('gateStatus'), e.message, 'error'); }
});
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('unlockBtn').click(); });
if (accessCode) loadEmployees().catch(() => { sessionStorage.removeItem('edlsHrCode'); accessCode = ''; });

// --- searchable employee picker ---
const search = $('empSearch'), list = $('empList');
let shown = [], active = -1;
const squash = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function renderList() {
  const q = squash(search.value), pool = employees.filter(e => e.active || $('showInactive').checked);
  const matches = pool.filter(e => !q || squash(e.id).includes(q) || squash(e.name).includes(q));
  shown = matches.slice(0, 80); active = shown.length ? 0 : -1;
  list.innerHTML = '';
  if (!matches.length) list.append(ContractView.el('div', { class: 'combo-empty' }, 'No employee matches that search'));
  shown.forEach((e, i) => list.append(ContractView.el('div', { class: 'combo-item' + (i === 0 ? ' active' : ''), 'data-i': i },
    ContractView.el('span', { class: 'combo-id' }, e.id), ContractView.el('span', {}, e.name),
    ContractView.el('span', { class: 'combo-sub' }, [e.designation || e.department, e.active ? '' : 'inactive'].filter(Boolean).join(' · ')))));
  if (matches.length > 80) list.append(ContractView.el('div', { class: 'combo-empty' }, `${matches.length - 80} more: keep typing to narrow down`));
  list.hidden = false;
}
function setActive(i) {
  const rows = list.querySelectorAll('.combo-item'); if (!rows.length) return;
  active = (i + rows.length) % rows.length; rows.forEach((r, k) => r.classList.toggle('active', k === active)); rows[active].scrollIntoView({ block: 'nearest' });
}
async function pick(emp) {
  selected = emp; search.value = `${emp.name} (${emp.id})`; list.hidden = true; details = null; emailFor = ''; $('work').hidden = true;
  try { details = (await api('contract-employee?id=' + encodeURIComponent(emp.id))).employee; refresh(); }
  catch (e) { alert(e.message); }
}
search.addEventListener('focus', () => { if (!search.disabled) { search.select(); renderList(); } });
search.addEventListener('input', () => { selected = null; details = null; $('work').hidden = true; renderList(); });
search.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); list.hidden ? renderList() : setActive(active + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
  else if (e.key === 'Enter' && !list.hidden && shown[active]) { e.preventDefault(); pick(shown[active]); }
  else if (e.key === 'Escape') list.hidden = true;
});
list.addEventListener('mousedown', e => { const row = e.target.closest('.combo-item'); if (row) { e.preventDefault(); pick(shown[Number(row.dataset.i)]); } });
search.addEventListener('blur', () => { list.hidden = true; });
$('showInactive').addEventListener('change', () => { if (document.activeElement === search) renderList(); });

// --- the contract: defaults from the sheet, then everything stays editable ---
const today = () => new Date().toISOString().slice(0, 10);
function defaultsFor(t, d, keep) {
  const fromDefs = Object.fromEntries(Object.entries(CONTRACTS[t].fields).filter(([, f]) => f.default != null).map(([k, f]) => [k, f.default]));   // e.g. the standard salary amounts
  const base = { ...fromDefs, contractDate: keep.contractDate || today(), name: d.name, startDate: d.joiningDate };
  return t === 'facilitator'
    ? { ...base, address: d.address, campus: d.campus, appointedAs: d.jobTitle || d.designation || 'Facilitator' }
    : { ...base, designation: d.designation || d.jobTitle, lineManager: '' };
}
function refresh() {
  type = (document.querySelector('input[name="ctype"]:checked') || {}).value || '';
  if (!details) { $('work').hidden = true; return; }
  if (emailFor !== details.id) {   // a different employee: start fresh (email, send button, message)
    emailFor = details.id; $('empEmail').value = details.email; $('sendBtn').disabled = false;
    setStatus($('sendStatus'), 'The employee signs next. The signed copy then comes back to HR by email.'); $('hrConfirm').checked = false;
  }
  if (!type) { $('work').hidden = true; return; }
  values = defaultsFor(type, details, values);
  ContractView.render($('contract'), type, values, { editable: 'all', onInput: (k, v) => { values[k] = v; } });
  hrPreview();
  $('work').hidden = false;
}
document.querySelectorAll('input[name="ctype"]').forEach(r => r.addEventListener('change', refresh));

// --- HR's signature for EDLS (the name and style are remembered on this computer for next time) ---
const hrFont = () => document.querySelector('input[name="hrFont"]:checked').value;
function hrPreview() {
  const name = $('hrName').value.trim();
  ContractView.setSignature($('contract'), 'employer', name ? { name, font: hrFont() } : null, name ? new Date().toISOString() : '');
  document.querySelectorAll('#hrFonts .typed-sig').forEach(s => { s.textContent = name || 'Your Name'; });
}
try {
  const saved = JSON.parse(localStorage.getItem('edlsHrSignature') || 'null');
  if (saved && saved.name) { $('hrName').value = saved.name; const r = document.querySelector(`input[name="hrFont"][value="${saved.font}"]`); if (r) r.checked = true; }
} catch (e) { /* storage unavailable: nothing to remember */ }
$('hrName').addEventListener('input', hrPreview);
document.querySelectorAll('input[name="hrFont"]').forEach(r => r.addEventListener('change', hrPreview));

// --- sign and send ---
$('sendBtn').addEventListener('click', async () => {
  if (!selected || !type) return;
  const name = $('hrName').value.trim();
  if (name.length < 2) return setStatus($('sendStatus'), 'Please type your name to sign.', 'error');
  if (!$('hrConfirm').checked) return setStatus($('sendStatus'), 'Please tick the confirmation box.', 'error');
  $('sendBtn').disabled = true; setStatus($('sendStatus'), 'Sending…');
  try {
    const signature = { name, font: hrFont() };
    const r = await api('contract-request', { method: 'POST', body: { type, employeeId: selected.id, email: $('empEmail').value.trim(), values, signature } });
    try { localStorage.setItem('edlsHrSignature', JSON.stringify(signature)); } catch (e) { /* not essential */ }
    setStatus($('sendStatus'), `Signed and sent to ${r.sentTo}. When the employee signs, the signed copy comes back to you by email.`, 'success');
  } catch (e) {
    setStatus($('sendStatus'), e.message, 'error'); $('sendBtn').disabled = false;
    if (e.code === 401) { sessionStorage.removeItem('edlsHrCode'); }
  }
});
