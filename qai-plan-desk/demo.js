import {
  statusNames as S, actionQueues, calendarDate, performanceCounts, statusActions, canReviewPlan, draftReviewStatuses,
} from './workflow.js';

const people = {
  r1: 'QAI Reviewer 1', r2: 'QAI Reviewer 2', qa: 'QAI Technical Director',
  c1: 'Client 1', c2: 'Client 2',
};
const relativeDay = (offset) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return calendarDate(day);
};
const records = [
  { id: 'D-101', owner: 'c1', name: 'Client 1 Plan 1', model: 'C1-01', state: 'Iowa', reviewer: 'r1', status: S.assigned, area: 2400, due: relativeDay(3) },
  { id: 'D-102', owner: 'c1', name: 'Client 1 Plan 2', model: 'C1-02', state: 'Washington', reviewer: 'r2', status: S.progress, area: 1800, due: relativeDay(-1) },
  { id: 'D-103', owner: 'c2', name: 'Client 2 Plan 1', model: 'C2-01', state: 'Virginia', reviewer: 'r1', status: S.revised, area: 3600, due: relativeDay(2) },
  { id: 'D-104', owner: 'c2', name: 'Client 2 Plan 2', model: 'C2-02', state: 'New Mexico', reviewer: 'r2', status: S.approved, area: 800 },
].map((record) => ({
  ...record, revision: ['D-102', 'D-103'].includes(record.id) ? 2 : 1, items: [], log: [{ label: 'Sample plan submitted', actor: record.owner }],
}));
const invoices = [
  { plan: 'D-102', number: 'SAMPLE-102', fee: 300, status: 'Paid', date: relativeDay(-6), worked: 1.5, billed: 2 },
  { plan: 'D-103', number: 'SAMPLE-103', fee: 300, status: 'Sent', date: relativeDay(-3), worked: 1.75, billed: 2 },
  { plan: 'D-104', number: 'SAMPLE-104', fee: 450, status: 'Paid', date: relativeDay(-2), worked: 2.75, billed: 3 },
];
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
const role = () => actor === 'qa' ? 'qa' : isClient() ? 'client' : 'reviewer';
const mayReview = (plan) => canReviewPlan({ id: actor, role: role() }, plan) && !plan.hold_at;
const canDraft = (plan) => mayReview(plan) && draftReviewStatuses.includes(plan.status);
const page = () => {
  const route = location.hash.slice(1);
  if (route === 'performance') return isClient() ? 'dashboard' : route;
  return ['dashboard', 'plans', 'billing'].includes(route) ? route : 'home';
};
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
  if (page() !== 'plans' && actor !== 'qa') return records.filter(assigned);
  return records;
}

function actions(plan) {
  const labels = {
    assign: 'Assign reviewer', intake: 'Request information', start: 'Start review',
    deviate: 'Deviate plan', approve: 'Approve plan', revise: 'Submit sample revision',
    stamp: 'Record stamped package', finish: 'Mark complete', hold: 'Put plan on hold',
    resume: 'Resume plan', cancel: 'Cancel plan',
  };
  return statusActions(role(), plan, actor === 'qa' || actor === plan.owner || assigned(plan))
    .map((action) => [action, labels[action]]);
}

function renderHome() {
  return `<section class="welcome"><div class="welcome-content">
    <span class="beta-label">BETA</span>
    <h1>Welcome to QAI Plan Desk</h1>
    <p>Explore modular plan review, from submissions and deviations to billing and reviewer workload.</p>
    <div class="welcome-actions"><a class="primary" href="#dashboard">Open Dashboard →</a>
      <a class="secondary" href="https://qai-it.github.io/qai-public-sites/qai-us-modular-map/">U.S. modular approvals map</a></div>
  </div></section>`;
}

const fees = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dayLabel = (value) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value + 'T12:00:00'));

function renderInvoices(plans, internal) {
  const entries = invoices.flatMap((invoice) => {
    const plan = plans.find(({ id }) => id === invoice.plan);
    return plan ? [{ ...invoice, name: plan.name }] : [];
  });
  return `<section class="panel section"><h2>${internal ? 'Invoice history' : 'My invoices'}</h2>
    ${entries.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Invoice</th><th>Plan</th><th>Status</th><th>Review fee</th><th>Recorded</th>${internal ? '<th>Hours worked</th><th>Hours billed</th>' : ''}</tr></thead>
      <tbody>${entries.map((entry) => `<tr><td>${entry.number}</td><td>${escape(entry.name)}</td><td>${entry.status}</td><td>${fees.format(entry.fee)}</td><td>${dayLabel(entry.date)}</td>
        ${internal ? '<td>' + entry.worked + '</td><td>' + entry.billed + '</td>' : ''}</tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">No sample invoices for this view.</p>'}
  </section>`;
}

function renderBilling() {
  return '<div class="page-heading plans-heading"><h1>Billing</h1></div>' + renderInvoices(visible(), !isClient());
}

function renderPerformance() {
  const metrics = [['qai','Awaiting QAI action'],['client','Awaiting client action'],['overdue','Overdue reviews'],['completed','Plans completed']];
  const today = calendarDate();
  const counts = performanceCounts(visible(), today);
  return `<div class="page-heading plans-heading"><div><h1>Performance</h1>
    <p class="muted performance-scope">${actor === 'qa' ? 'QAI plan workload across reviewers' : 'Your assigned plan workload'}</p></div></div>
    <dl class="metric-cards">${metrics.map(([key, label]) => '<div><dt>' + label + '</dt><dd>' + counts[key] + '</dd></div>').join('')}</dl>
    ${actor === 'qa' ? `<section class="panel section"><h2>By reviewer</h2><div class="table-wrap"><table>
      <thead><tr><th>Reviewer</th>${metrics.map(([,label])=>'<th>'+label+'</th>').join('')}</tr></thead>
      <tbody>${['r1','r2'].map((id) => {
        const row = performanceCounts(records.filter((plan) => plan.reviewer === id), today);
        return '<tr><td>' + people[id] + '</td>' + metrics.map(([key]) => '<td>' + row[key] + '</td>').join('') + '</tr>';
      }).join('')}</tbody></table></div></section>` : ''}`;
}

function renderList() {
  const all = visible();
  const dashboard = page() === 'dashboard';
  const inQueue = (plan, key) => !plan.hold_at && actionQueues[key].includes(plan.status);
  const recordsShown = dashboard && queue !== 'all' ? all.filter((plan) => inQueue(plan, queue)) : all;
  const tabs = [['qai', 'Awaiting QAI Action'], ['client', 'Awaiting Client Action']];
  return `<div class="page-heading plans-heading"><h1>${dashboard ? 'Dashboard' : 'Plans'}</h1>
    ${isClient() ? '<button class="primary" data-action="new">+ Submit sample plan</button>' : ''}</div>
    ${dashboard ? `<div class="dashboard-toolbar"><div class="queue-tabs" role="group" aria-label="Who acts next">
      ${tabs.map(([id, label]) => '<button class="queue-tab" data-queue="' + id + '" aria-pressed="' + (queue === id) + '">' +
        label + ' <span>' + all.filter((p) => inQueue(p, id)).length + '</span></button>').join('')}
      </div><button class="text-button all-plans" data-queue="all" aria-pressed="${queue === 'all'}">All plans (${all.length})</button></div>` : ''}
    <section class="panel">
    ${recordsShown.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Plan</th><th>Organization</th><th>Jurisdiction</th><th>Status</th><th>Assigned reviewer</th></tr></thead>
      <tbody>${recordsShown.map((p) => `<tr><td><button class="project-link" data-plan="${p.id}">${escape(p.name)}</button><small>${p.id} · ${escape(p.model)}</small></td>
        <td>${people[p.owner]}</td><td>${escape(p.state)}</td><td>${badge(p.hold_at ? 'On Hold' : p.status)}</td><td>${people[p.reviewer] || 'Unassigned'}</td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="empty">No sample plans in this queue.</p>'}
    </section>
    ${actor === 'r1' && dashboard ? '<section class="panel demo-guide"><h2>Try a review</h2><p>Open Client 1 Plan 1, start the review, and add a deviation. After issuing it, switch to Client 1 at the top.</p></section>' : ''}`;
}

function renderPlan(plan) {
  const available = actions(plan);
  const canOpenReport = canDraft(plan) || plan.items.length;
  const statusButton = available.length ? '<button class="primary" data-action="update-status">Update Status</button>' : '';
  const reportButton = canOpenReport && !report ? '<button class="secondary" data-action="report">' +
    (canDraft(plan) ? 'Open review' : 'View deviation report') + '</button>' : '';
  const details = `<section class="panel section"><h2>Project details</h2><dl>
    <div><dt>Organization</dt><dd>${people[plan.owner]}</dd></div><div><dt>Jurisdiction</dt><dd>${escape(plan.state)}</dd></div>
    <div><dt>Floor area</dt><dd>${plan.area.toLocaleString('en-US')} sq ft</dd></div><div><dt>Reviewer</dt><dd>${people[plan.reviewer] || 'Unassigned'}</dd></div>
    </dl></section>`;
  return `<button class="text-button back" data-action="back">${report ? '← Back to plan' : '← Back to plans'}</button>
    <div class="page-heading detail-heading"><div><div class="project-number">${plan.id} · REVISION ${plan.revision}</div>
      <h1>${report ? 'Deviation report' : escape(plan.name)}</h1><div class="detail-status">${badge(plan.hold_at ? 'On Hold' : plan.status)}</div></div>
      <div class="demo-actions">${reportButton}${statusButton}</div></div>
    ${report ? renderReport(plan) : `<div class="detail-grid">${details}<div class="demo-panel-stack">
      <section class="panel section"><h2>Activity</h2><ol class="timeline">${plan.log.slice().reverse().map((event) => '<li><strong>' +
        escape(event.label) + '</strong><small>' + people[event.actor] + '</small></li>').join('')}</ol></section>
      <section class="panel section demo-attachment"><h2>Attachments</h2><a href="./sample-plan.pdf" target="_blank" rel="noopener noreferrer">Open sample plan PDF ↗</a></section>
      ${renderInvoices([plan], !isClient())}
    </div></div>`}`;
}

function renderReport(plan) {
  const editable = canDraft(plan);
  const canResolve = editable || (mayReview(plan) && plan.status === S.deviated);
  return `<div class="deviation-work ${editable ? '' : 'read-only'}"><section class="panel section">
    <h2>Deviation items</h2>
    ${plan.items.length ? `<ol class="deviation-list">${plan.items.map((item, index) => `<li class="${item.done ? 'deviation-done' : 'deviation-open'}">
      <header><strong>Item ${index + 1} · ${escape(item.page)}</strong><span class="deviation-status">${item.done ? 'Complete' : 'Open'}</span></header>
      <small>${escape(item.code)} · ${escape(item.section)}</small><p class="note">${escape(item.text)}</p>
      ${canResolve ? '<div class="deviation-actions"><button class="text-button" data-item="' + index + '">' + (item.done ? 'Reopen' : 'Mark complete') + '</button></div>' : ''}</li>`).join('')}</ol>`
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
  document.querySelector('#beta-account').hidden = view === 'home';
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === 'performance') link.hidden = isClient();
    if (link.dataset.nav === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  app.innerHTML = view === 'home'
    ? renderHome()
    : '<p class="demo-notice"><strong>Beta</strong> · Sample data. Changes reset when you reload.</p>' +
      (view === 'billing' ? renderBilling() : view === 'performance' ? renderPerformance() : selected ? renderPlan(selected) : renderList());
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
  const options = actions(plan);
  if (action === 'update-status' && options.length) {
    ask('Update Status', '<label>Next step<select name="action" required><option value="">Choose the next step</option>' +
      options.map(([key, label]) => '<option value="' + key + '">' + label + '</option>').join('') +
      '</select></label>', 'Continue', (form) => act(form.get('action')));
    return;
  }
  if (!options.some(([key]) => key === action)) return;
  switch (action) {
    case 'assign':
      ask('Assign reviewer', '<label>Reviewer<select name="reviewer"><option value="r1">QAI Reviewer 1</option><option value="r2">QAI Reviewer 2</option></select></label>', 'Assign review',
        (form) => { plan.reviewer = form.get('reviewer'); move(plan, plan.status === S.created ? S.assigned : plan.status); });
      break;
    case 'intake':
      ask('Request information', '<label>What is missing?<textarea name="note" required maxlength="300"></textarea></label>',
        'Request information', (form) => {
          plan.log.push({ label: form.get('note'), actor });
          move(plan, S.info);
        });
      break;
    case 'start':
      move(plan, S.progress);
      break;
    case 'deviate':
      if (!plan.items.some((item) => !item.done)) {
        report = true;
        render();
        note('Add a deviation item before issuing the report.');
        break;
      }
      ask('Issue deviation report', '<p>The client can respond to the sample deviations after you issue the report.</p>', 'Deviate Plan', () => move(plan, S.deviated));
      break;
    case 'revise':
      ask('Submit sample revision', '<label>Response<textarea name="note" rows="3" maxlength="300" required placeholder="Updated the sample drawing."></textarea></label>', 'Submit revision',
        (form) => {
          plan.revision++;
          plan.log.push({ label: String(form.get('note')).trim(), actor });
          report = false;
          move(plan, plan.reviewer || plan.status === S.deviated ? S.revised : S.created);
        });
      break;
    case 'approve':
      ask('Approve plan', '<label class="check-row"><input type="checkbox" required><span>I reviewed the sample plan.</span></label>' +
        (plan.items.some((item) => !item.done)
          ? '<label>How were the open items resolved?<textarea name="resolution" required maxlength="300"></textarea></label>' : ''),
      'Approve, awaiting stamp', (form) => {
        const resolution = form.get('resolution');
        if (resolution) {
          for (const item of plan.items) item.done = true;
          plan.log.push({ label: 'Deviations resolved: ' + resolution, actor });
        }
        move(plan, S.approved);
      });
      break;
    case 'stamp':
      ask('Record sample stamped package', '<label>Outcome<select name="outcome"><option value="complete">Approved Plan Complete</option>' +
        '<option value="sent">Approved, Sent to State</option></select></label>', 'Record stamped package',
      (form) => move(plan, form.get('outcome') === 'sent' ? S.sent : S.complete));
      break;
    case 'finish':
      move(plan, S.complete);
      break;
    case 'hold':
    case 'resume':
      plan.hold_at = action === 'hold';
      plan.log.push({ label: plan.hold_at ? 'Plan put on hold' : 'Plan resumed', actor });
      render();
      break;
    case 'cancel':
      ask('Cancel plan', '<p>Cancel this sample plan?</p>', 'Cancel plan', () => {
        plan.hold_at = false;
        move(plan, S.cancelled);
      });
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
  if (button.hasAttribute('data-item') && selected && mayReview(selected) &&
    (canDraft(selected) || selected.status === S.deviated)) {
    const item = selected.items[Number(button.dataset.item)];
    item.done = !item.done;
    render();
  }
});
app.addEventListener('submit', (event) => {
  if (event.target.id !== 'demo-deviation' || !selected || !canDraft(selected)) return;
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
