export const statusNames = {"created":"Created","info":"Needs Information","assigned":"Assigned, Awaiting Review","progress":"In Progress","deviated":"Deviated, Awaiting Revisions","revised":"Revised, Awaiting Review","approved":"Approved, Awaiting Stamp","sent":"Approved, Sent to State","complete":"Approved Plan Complete","cancelled":"Cancelled"};
export const actionQueues = {"qai":["Created","Assigned, Awaiting Review","In Progress","Revised, Awaiting Review","Approved, Awaiting Stamp","Approved, Sent to State"],"client":["Needs Information","Deviated, Awaiting Revisions"]};
export function calendarDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}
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
