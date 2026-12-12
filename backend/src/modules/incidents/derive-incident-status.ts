import { DispatchStatus as D, IncidentStatus as I } from '../../common/enums';

export const ACTIVE_DISPATCH_STATUSES = [D.ASSIGNED, D.ACCEPTED, D.EN_ROUTE, D.ON_SCENE] as const;

// Call only after Dispatch changes, and only for a CONFIRMED/DISPATCHED/IN_PROGRESS Incident.
// In particular, never derive immediately after REOPEN from historical DONE dispatches.
export function deriveIncidentStatus(dispatches: readonly { status: D }[]): I {
  const active = dispatches.filter((d) => ACTIVE_DISPATCH_STATUSES.some((s) => s === d.status));
  const hasDone = dispatches.some((d) => d.status === D.DONE);
  if (!active.length) return hasDone ? I.RESOLVED : I.CONFIRMED;
  return hasDone || dispatches.some((d) => d.status === D.ON_SCENE) ? I.IN_PROGRESS : I.DISPATCHED;
}
