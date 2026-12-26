// Signing page: the employee, the employer, and HR's final copy all open this page with a private link (?t=...).
const $ = id => document.getElementById(id);
const token = new URLSearchParams(location.search).get('t') || '';
const ROLE = { employee: 'EMPLOYEE', employer: 'EMPLOYER', final: 'SIGNED COPY' };
let state = null, view = null;

function notice(text, kind) { const n = $('notice'); n.textContent = text; n.className = 'notice no-print' + (kind ? ' ' + kind : ''); n.hidden = !text; }
const font = () => document.querySelector('input[name="sigFont"]:checked').value;

function draw() {
  view = ContractView.render($('contract'), state.type, state.values, { editable: state.canSign ? state.editable : [], onInput: (k, v) => { state.values[k] = v; } });
  const root = $('contract');
  ContractView.setSignature(root, 'employee', state.employeeSignature, state.employeeSignedAt);
  ContractView.setSignature(root, 'employer', state.employerSignature, state.employerSignedAt);
  $('paper').hidden = false;
}

function livePreview() {
  if (!state || !state.canSign) return;
  const role = state.role, name = $('signName').value.trim();
  ContractView.setSignature($('contract'), role, name ? { name, font: font() } : null, name ? new Date().toISOString() : '');
  document.querySelectorAll('#fontChoices .typed-sig').forEach(s => { s.textContent = name || 'Your Name'; });
}

async function load() {
  if (!token) { $('intro').textContent = ''; return notice('This link is not valid.', 'error'); }
  try {
    const res = await fetch('/.netlify/functions/contract-get?t=' + encodeURIComponent(token));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not load the contract.');
    state = data;
    $('roleBadge').textContent = ROLE[data.role] || 'SIGN';
    document.title = `Employment Contract — ${data.values.name || ''}`.trim();
    draw();
    if (data.canSign) {
      $('intro').textContent = data.role === 'employee' ? 'Please read your contract carefully, then sign at the bottom.' : `${data.values.name} has signed. Please review the contract and add the employer’s signature.`;
      $('signPanel').hidden = false;
      if (data.editable.length) $('signHelp').textContent = 'Read the contract above. You can correct the highlighted details if they are wrong. Then type your full name and pick a style: that becomes your signature.';
    } else {
      $('intro').textContent = '';
      if (data.message) notice(data.message);
      if (data.role === 'final' && data.status === 'Complete') { $('finalActions').hidden = false; $('intro').textContent = 'Both signatures received.'; }
    }
  } catch (e) { $('intro').textContent = ''; notice(e.message, 'error'); }
}

$('signName').addEventListener('input', livePreview);
document.querySelectorAll('input[name="sigFont"]').forEach(r => r.addEventListener('change', livePreview));

$('signBtn').addEventListener('click', async () => {
  const status = $('signStatus'), say = (t, k) => { status.textContent = t; status.className = 'status' + (k ? ' ' + k : ''); };
  const name = $('signName').value.trim();
  if (name.length < 2) return say('Please type your full name first.', 'error');
  if (!$('signConfirm').checked) return say('Please tick the confirmation box.', 'error');
  $('signBtn').disabled = true; say('');
  try {
    const edits = Object.fromEntries((state.editable || []).map(k => [k, state.values[k] || '']));
    const res = await fetch('/.netlify/functions/contract-sign', { method: 'POST', body: JSON.stringify({ t: token, signature: { name, font: font() }, edits }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not save your signature.');
    state.canSign = false; $('signPanel').hidden = true; draw();
    const mine = { name, font: font() }, now = new Date().toISOString();
    ContractView.setSignature($('contract'), state.role, mine, now);
    if (state.role === 'employer') ContractView.setSignature($('contract'), 'employee', state.employeeSignature, state.employeeSignedAt);
    notice(data.next || 'Thank you. Your signature is saved.', 'success');
  } catch (e) { say(e.message, 'error'); $('signBtn').disabled = false; }
});

$('printBtn').addEventListener('click', () => window.print());
load();
