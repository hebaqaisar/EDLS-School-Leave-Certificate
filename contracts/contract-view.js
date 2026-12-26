// Draws a contract from contracts.js into a page. Used by the HR page (fields are inputs) and the signing page (fields are text).
// Everything is built with DOM calls and textContent, so nothing a person types can be run as HTML.
(function () {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtDate = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${parseInt(m[3], 10)} ${MONTHS[parseInt(m[2], 10) - 1]} ${m[1]}` : String(iso || ''); };
  const fmtStamp = ts => { try { return new Date(ts).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) + ' PKT'; } catch { return ''; } };
  const fmtDay = ts => { try { return new Date(ts).toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v === false || v == null) continue; k === 'class' ? (n.className = v) : n.setAttribute(k, v); }
    for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  }

  function render(root, type, values, opts = {}) {
    const def = CONTRACTS[type], editable = opts.editable === 'all' ? new Set(Object.keys(def.fields)) : new Set(opts.editable || []);
    const inputs = {};

    function fieldNode(key) {
      const f = def.fields[key]; if (!f) return document.createTextNode('');
      const val = values[key] || f.default || '';
      if (!editable.has(key)) return el('span', { class: 'fv' + (val ? '' : ' blank') + (f.type === 'amount' ? ' amt' : '') }, val ? (f.type === 'date' ? fmtDate(val) : val) : '\u00a0');
      const input = el('input', { type: f.type === 'date' ? 'date' : 'text', class: 'fld' + (f.type === 'date' ? ' fld-date' : ''), 'data-f': key, placeholder: f.label, maxlength: 200, autocomplete: 'off', inputmode: f.type === 'amount' ? 'numeric' : false });
      input.value = val;
      const size = () => { if (f.type !== 'date') input.style.width = Math.min(60, Math.max(f.type === 'amount' ? 8 : 14, input.value.length + 3)) + 'ch'; };
      input.addEventListener('input', () => { size(); if (opts.onInput) opts.onInput(key, input.value); });
      size(); inputs[key] = input; return input;
    }

    function inline(text) {
      return text.split(/(\*\*[^*]+\*\*|\{\w+\}|\[brand\])/).filter(Boolean).map(part => {
        if (part === '[brand]') return el('span', { class: 'brand' }, el('b', { class: 'ed' }, 'ED'), el('b', { class: 'vantage' }, 'vantage Digital Learning System'));
        if (/^\{\w+\}$/.test(part)) return fieldNode(part.slice(1, -1));
        if (/^\*\*[^*]+\*\*$/.test(part)) return el('strong', {}, inline(part.slice(2, -2)));
        return part;
      });
    }
    const list = items => el('ul', {}, items.map(it => typeof it === 'string' ? el('li', {}, inline(it)) : el('li', {}, inline(it.t), list(it.sub))));

    function sigBlock() {
      const col = (role, label) => el('div', { class: 'sig-col' },
        el('div', { class: 'sig-box', 'data-role': role }, el('span', { class: 'sig-hint' }, 'Awaiting signature')),
        el('div', { class: 'sig-line' }, label),
        el('div', { class: 'sig-date' }, 'Date: ', el('span', { 'data-date': role }, '')),
        el('div', { class: 'sig-meta', 'data-meta': role }, ''));
      return el('div', { class: 'sig-row' }, col('employer', 'Employer Signature'), col('employee', `${def.employeeLabel} Signature`));
    }

    root.innerHTML = '';
    root.append(
      el('h1', { class: 'c-org' }, 'EDvantage Digital Learning System (EDLS)'),
      el('h2', { class: 'c-title' }, def.title),
      el('p', { class: 'c-intro' }, inline(def.intro)),
      ...def.sections.map(sec => el('section', { class: 'c-sec' }, el('h3', {}, sec.h), ...sec.blocks.map(b =>
        b.p ? el('p', {}, inline(b.p)) :
        b.ul ? list(b.ul) :
        b.rows ? el('div', { class: 'c-rows' }, b.rows.map(([label, key]) => el('div', { class: 'c-row' }, el('span', { class: 'lab' }, label + ':'), fieldNode(key)))) :
        b.sig ? sigBlock() : null))));
    return { inputs };
  }

  function setSignature(root, role, sig, at) {
    const box = root.querySelector(`.sig-box[data-role="${role}"]`); if (!box) return;
    box.innerHTML = ''; box.classList.toggle('signed', !!(sig && sig.name));
    if (sig && sig.name) {
      box.append(el('span', { class: 'typed-sig font-' + (sig.font || 'dancing') }, sig.name));   // textContent via a text node
      root.querySelector(`[data-date="${role}"]`).textContent = at ? fmtDay(at) : '';
      root.querySelector(`[data-meta="${role}"]`).textContent = at ? `Digitally signed by ${sig.name} on ${fmtStamp(at)}` : '';
    } else {
      box.append(el('span', { class: 'sig-hint' }, 'Awaiting signature'));
      root.querySelector(`[data-date="${role}"]`).textContent = ''; root.querySelector(`[data-meta="${role}"]`).textContent = '';
    }
  }

  window.ContractView = { render, setSignature, fmtDate, fmtStamp, fmtDay, el };
})();
