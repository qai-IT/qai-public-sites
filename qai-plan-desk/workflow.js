export const statusNames = Object.freeze({
  created: 'Created',
  info: 'Needs Information',
  assigned: 'Assigned, Awaiting Review',
  progress: 'In Progress',
  deviated: 'Deviated, Awaiting Revisions',
  revised: 'Revised, Awaiting Review',
  approved: 'Approved, Awaiting Stamp',
  sent: 'Approved, Sent to State',
  complete: 'Approved Plan Complete',
  cancelled: 'Cancelled',
});

export const planTypes = Object.freeze(['Building plan', 'QC manual', 'Engineering calculations', 'Other']);
export const buildingTypes = Object.freeze(['Residential', 'Commercial']);
export const reviewOptions = Object.freeze(['Federal', 'Local jurisdiction', 'Review only']);

export function calendarDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

const S = statusNames;
const qa = ['qa'];
const reviewStaff = ['qa', 'reviewer'];
export const draftReviewStatuses = Object.freeze([S.created, S.assigned, S.progress, S.revised]);
export const reviewableStatuses = Object.freeze([...draftReviewStatuses, S.deviated]);

export const actionRules = Object.freeze({
  assign: { roles: qa, statuses: draftReviewStatuses },
  intake: { roles: qa, statuses: [S.created, S.revised] },
  start: { roles: reviewStaff, statuses: [S.created, S.assigned, S.revised] },
  deviate: { roles: reviewStaff, statuses: draftReviewStatuses },
  approve: { roles: reviewStaff, statuses: reviewableStatuses },
  revise: { roles: ['client'], statuses: [S.info, S.deviated] },
  stamp: { roles: qa, statuses: [S.approved] },
  finish: { roles: qa, statuses: [S.sent] },
});

export function canReviewPlan(user, project) {
  return user.role === 'qa' || (user.role === 'reviewer' && project.reviewer === user.id);
}

export function statusActions(role, project, canManage) {
  if (!canManage || project.status === S.cancelled) return [];
  if (project.hold_at) return ['resume', 'cancel'];
  const actions = Object.entries(actionRules)
    .filter(([, rule]) => rule.roles.includes(role) && rule.statuses.includes(project.status))
    .map(([action]) => action);
  return [...actions, 'hold', 'cancel'];
}

export const actionQueues = Object.freeze({
  qai: [S.created, S.assigned, S.progress, S.revised, S.approved, S.sent],
  client: [S.info, S.deviated],
});

export function performanceCounts(projects, today) {
  const counts = { qai: 0, client: 0, overdue: 0, completed: 0 };
  for (const plan of projects) {
    if (plan.status === statusNames.complete) counts.completed++;
    if (plan.hold_at) continue;
    if (actionQueues.qai.includes(plan.status)) counts.qai++;
    if (actionQueues.client.includes(plan.status)) counts.client++;
    if (plan.due && plan.due < today &&
        [statusNames.assigned, statusNames.progress, statusNames.revised].includes(plan.status)) counts.overdue++;
  }
  return counts;
}
