import { statusNames as S, actionQueues } from './workflow.js';

const people = {
  r1: 'QAI Reviewer 1', r2: 'QAI Reviewer 2', qa: 'QAI Technical Director',
  c1: 'Client 1', c2: 'Client 2',
};
const records = [
  { id: 'D-101', owner: 'c1', name: 'Client 1 Plan 1', model: 'C1-01', state: 'Iowa', reviewer: 'r1', status: S.assigned, area: 2400 },
  { id: 'D-102', owner: 'c1', name: 'Client 1 Plan 2', model: 'C1-02', state: 'Washington', reviewer: 'r2', status: S.progress, area: 1800 },
  { id: 'D-103', owner: 'c2', name: 'Client 2 Plan 1', model: 'C2-01', state: 'Virginia', reviewer: 'r1', status: S.created, area: 3600 },
  { id: 'D-104', owner: 'c2', name: 'Client 2 Plan 2', model: 'C2-02', state: 'New Mexico', reviewer: 'r2', status: S.approved, area: 800 },
].map((record) => ({
  ...record, revision: 1, items: [], log: [{ label: 'Sample plan submitted', actor: record.owner }],
}));
const app = document.querySelector('#demo');
const dialog = document.querySelector('#demo-dialog');
const persona = document.querySelector('#persona');
const toast = document.querySelector('#demo-toast');
let actor = persona.value;
let queue = 'qai';
let selected = null;
let report = false;
let toastTimer;

const isClient = () => actor === 'c1' || actor === 'c2';
const assigned = (plan) => actor === plan.reviewer;
const page = () => ['dashboard', 'plans'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function badge(status) {
  const tint = status === S.deviated ? 'amber' : status === S.progress ? 'violet' :
    [S.complete, S.approved].includes(status) ? 'green' : 'blue';
  return '<span class="status ' + tint + '"><i></i>' + escape(status) + '</span>';
}

function note(label) {
  toast.textContent = label;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3200);
}

function visible() {
  if (isClient()) return records.filter((plan) => plan.owner === actor);
  if (page() === 'dashboard' && actor !== 'qa') return records.filter(assigned);
  return records;
}

function actions(plan) {
  if (actor === 'qa' && plan.status === S.created) return [['assign', 'Assign reviewer']];
  if (actor === 'qa' && plan.status === S.approved) return [['complete', 'Mark approved plan complete']];
  if (assigned(plan) && [S.assigned, S.revised].includes(plan.status)) return [['start', 'Start review']];
  if (assigned(plan) && plan.status === S.progress) {
    return plan.items.some((item) => !item.done) ? [['deviate', 'Deviate Plan']] : [['approve', 'Approve plan']];
  }
  if (actor === plan.owner && plan.status === S.deviated) return [['revise', 'Submit sample revision']];
  return [];
}

function renderHome() {
  return `<section class="welcome"><div class="welcome-content">
    <h1>Welcome to QAI Plan Desk</h1>
    <p>Try the modular plan review workflow. Start an assigned review, enter deviations, then switch to the client to respond.</p>
    <div class="welcome-actions"><a class="primary" href="#dashboard">Open Dashboard →</a>
      <a class="secondary" href="https://qai-it.github.io/qai-public-sites/qai-us-modular-map/">U.S. modular approvals map</a></div>
  </div></section>`;
}

function renderList() {
  const all = visible();
  const dashboard = page() === 'dashboard';
  const recordsShown = dashboard && queue !== 'all' ? all.filter((plan) => actionQueues[queue].includes(plan.status)) : all;
  const tabs = [['qai', 'Awaiting QAI Action'], ['client', 'Awaiting Client Action']];
  return `<div class="page-heading plans-heading"><h1>${dashboard ? 'Dashboard' : 'Plans'}</h1>
    ${isClient() ? '<button class="primary" data-action="new">+ Submit sample plan</button>' : ''}</div>
    ${dashboard ? `<div class="dashboard-toolbar"><div class="queue-tabs" role="group" aria-label="Who acts next">
      ${tabs.map(([id, label]) => '<button class="queue-tab" data-queue="' + id + '" aria-pressed="' + (queue === id) + '">' +
        label + ' <span>' + all.filter((p) => actionQueues[id].includes(p.status)).length + '</span></button>').join('')}
      </div><button class="text-button all-plans" data-queue="all" aria-pressed="${queue === 'all'}">All plans (${all.length})</button></div>` : ''}
    <section class="panel">
    ${recordsShown.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Plan</th><th>Organization</th><th>Jurisdiction</th><th>Status</th><th>Assigned reviewer</th></tr></thead>
      <tbody>${recordsShown.map((p) => `<tr><td><button class="project-link" data-plan="${p.id}">${escape(p.name)}</button><small>${p.id} · ${escape(p.model)}</small></td>
        <td>${people[p.owner]}</td><td>${escape(p.state)}</td><td>${badge(p.status)}</td><td>${people[p.reviewer] || 'Unassigned'}</td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="empty">No sample plans in this queue.</p>'}
    </section>
    ${actor === 'r1' && dashboard ? '<section class="panel demo-guide"><h2>Try a review</h2><p>Open Client 1 Plan 1, start the review, and add a deviation. After issuing it, switch to Client 1 at the top.</p></section>' : ''}`;
}

function renderPlan(plan) {
  const available = actions(plan);
  const canOpenReport = plan.status === S.progress || plan.items.length;
  const statusButtons = available.map(([action, label]) => '<button class="primary" data-action="' + action + '">' + label + '</button>').join('');
  const reportButton = canOpenReport && !report ? '<button class="secondary" data-action="report">View deviation report</button>' : '';
  const details = `<section class="panel section"><h2>Project details</h2><dl>
    <div><dt>Organization</dt><dd>${people[plan.owner]}</dd></div><div><dt>Jurisdiction</dt><dd>${escape(plan.state)}</dd></div>
    <div><dt>Floor area</dt><dd>${plan.area.toLocaleString('en-US')} sq ft</dd></div><div><dt>Reviewer</dt><dd>${people[plan.reviewer] || 'Unassigned'}</dd></div>
    </dl></section>`;
  return `<button class="text-button back" data-action="back">${report ? '← Back to plan' : '← Back to plans'}</button>
    <div class="page-heading detail-heading"><div><div class="project-number">${plan.id} · REVISION ${plan.revision}</div>
      <h1>${report ? 'Deviation report' : escape(plan.name)}</h1><div class="detail-status">${badge(plan.status)}</div></div>
      <div class="demo-actions">${reportButton}${statusButtons}</div></div>
    ${report ? renderReport(plan) : `<div class="detail-grid">${details}<div class="demo-panel-stack">
      <section class="panel section"><h2>Activity</h2><ol class="timeline">${plan.log.slice().reverse().map((event) => '<li><strong>' +
        escape(event.label) + '</strong><small>' + people[event.actor] + '</small></li>').join('')}</ol></section>
      <section class="panel section demo-attachment"><h2>Attachments</h2><a href="./sample-plan.pdf" target="_blank" rel="noopener noreferrer">Open sample plan PDF ↗</a></section>
    </div></div>`}`;
}

function renderReport(plan) {
  const editable = assigned(plan) && plan.status === S.progress;
  return `<div class="deviation-work ${editable ? '' : 'read-only'}"><section class="panel section">
    <h2>Deviation items</h2>
    ${plan.items.length ? `<ol class="deviation-list">${plan.items.map((item, index) => `<li class="${item.done ? 'deviation-done' : 'deviation-open'}">
      <header><strong>Item ${index + 1} · ${escape(item.page)}</strong><span class="deviation-status">${item.done ? 'Complete' : 'Open'}</span></header>
      <small>${escape(item.code)} · ${escape(item.section)}</small><p class="note">${escape(item.text)}</p>
      ${editable ? '<div class="deviation-actions"><button class="text-button" data-item="' + index + '">' + (item.done ? 'Reopen' : 'Mark complete') + '</button></div>' : ''}</li>`).join('')}</ol>`
      : '<p class="muted">No deviation items yet.</p>'}
    </section>${editable ? `<section class="panel section"><h2>Add a sample deviation</h2><form id="demo-deviation">
      <label>Page or sheet<input name="page" required maxlength="40" placeholder="A-203"></label>
      <div class="form-grid"><label>Code<input name="code" required maxlength="60" placeholder="2021 IBC"></label>
      <label>Section<input name="section" required maxlength="60" placeholder="1011.5"></label></div>
      <label>Deviation item<textarea name="text" rows="3" required maxlength="500" placeholder="Show the stair dimensions on the plan."></textarea></label>
      <div><button class="primary" type="submit">Add item</button></div>
    </form></section>` : ''}</div>`;
}

function render() {
  const view = page();
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  app.innerHTML = '<p class="demo-notice"><strong>Interactive demo</strong> · Fictional plans. Changes reset when you reload.</p>' +
    (view === 'home' ? renderHome() : selected ? renderPlan(selected) : renderList());
}

function move(plan, status) {
  plan.status = status;
  plan.log.push({ label: status, actor });
  note(status);
  render();
}

function ask(title, fields, label, submit) {
  dialog.innerHTML = `<div class="dialog-inner"><header><h2 id="dialog-title">${title}</h2></header>
    <form>${fields}<div class="form-footer"><button type="button" class="secondary" data-close>Cancel</button>
    <button type="submit" class="primary">${label}</button></div></form></div>`;
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    dialog.close();
    submit(data);
  };
  dialog.showModal();
}

function act(action) {
  if (action === 'back') {
    if (report) report = false;
    else selected = null;
    render();
    return;
  }
  if (action === 'new' && isClient()) {
    const number = records.filter((p) => p.owner === actor).length + 1;
    const plan = { id: 'D-' + (101 + records.length), owner: actor, name: people[actor] + ' Plan ' + number,
      model: 'SAMPLE', state: 'Oregon', area: 1400, revision: 1, items: [], log: [] };
    records.push(plan);
    selected = plan;
    move(plan, S.created);
    return;
  }
  const plan = selected;
  if (!plan) return;
  if (action === 'report') { report = true; render(); return; }
  if (!actions(plan).some(([key]) => key === action)) return;
  switch (action) {
    case 'assign':
      ask('Assign reviewer', '<label>Reviewer<select name="reviewer"><option value="r1">QAI Reviewer 1</option><option value="r2">QAI Reviewer 2</option></select></label>', 'Assign review',
        (form) => { plan.reviewer = form.get('reviewer'); move(plan, S.assigned); });
      break;
    case 'start':
      move(plan, S.progress);
      break;
    case 'deviate':
      ask('Issue deviation report', '<p>The client can respond to the sample deviations after you issue the report.</p>', 'Deviate Plan', () => move(plan, S.deviated));
      break;
    case 'revise':
      ask('Submit sample revision', '<label>Response<textarea name="note" rows="3" maxlength="300" required placeholder="Updated the sample drawing."></textarea></label>', 'Submit revision',
        (form) => { plan.revision++; plan.log.push({ label: String(form.get('note')).trim(), actor }); report = false; move(plan, S.revised); });
      break;
    case 'approve':
      move(plan, S.approved);
      break;
    case 'complete':
      move(plan, S.complete);
      break;
  }
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.queue) { queue = button.dataset.queue; render(); }
  if (button.dataset.plan) {
    selected = visible().find((plan) => plan.id === button.dataset.plan);
    report = false;
    render();
  }
  if (button.dataset.action) act(button.dataset.action);
  if (button.hasAttribute('data-item') && selected && assigned(selected) && selected.status === S.progress) {
    const item = selected.items[Number(button.dataset.item)];
    item.done = !item.done;
    render();
  }
});
app.addEventListener('submit', (event) => {
  if (event.target.id !== 'demo-deviation' || !selected || !assigned(selected) || selected.status !== S.progress) return;
  event.preventDefault();
  const data = Object.fromEntries([...new FormData(event.target)].map(([key, value]) => [key, value.trim()]));
  if (Object.values(data).some((value) => !value)) return note('Complete each deviation field.');
  selected.items.push({ ...data, done: false });
  selected.log.push({ label: 'Draft deviation added', actor });
  render();
  note('Deviation item saved.');
  document.querySelector('#demo-deviation [name="page"]')?.focus();
});
persona.onchange = () => {
  actor = persona.value;
  selected = null;
  report = false;
  queue = 'qai';
  render();
};
window.addEventListener('hashchange', () => {
  selected = null;
  report = false;
  render();
});
render();
