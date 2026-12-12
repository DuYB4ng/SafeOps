import { DispatchStatus as D, IncidentStatus as I, UserRole as R } from '../../common/enums';
import { deriveIncidentStatus } from './derive-incident-status';
import { allowedIncidentActions, assertIncidentTransition } from './incident-transitions';

describe('Incident state contract', () => {
  it.each([
    [[], I.CONFIRMED],
    [[D.ASSIGNED], I.DISPATCHED],
    [[D.ACCEPTED, D.EN_ROUTE], I.DISPATCHED],
    [[D.ON_SCENE], I.IN_PROGRESS],
    [[D.DONE, D.EN_ROUTE], I.IN_PROGRESS],
    [[D.DONE, D.DONE], I.RESOLVED],
    [[D.DONE, D.CANCELLED], I.RESOLVED],
    [[D.DECLINED], I.CONFIRMED],
    [[D.DECLINED, D.ASSIGNED], I.DISPATCHED],
    [[D.CANCELLED], I.CONFIRMED],
  ] as [D[], I][])('derives %j as %s', (statuses, expected) => {
    expect(deriveIncidentStatus(statuses.map((status) => ({ status })))).toBe(expected);
  });

  it.each([R.REPORTER, R.RESPONDER, R.ADMIN])('read-only actions for %s', (role) => {
    for (const status of Object.values(I)) expect(allowedIncidentActions(status, role)).toEqual([]);
  });

  it('allows only commander to reopen, and forbids manual auto-derived changes', () => {
    expect(allowedIncidentActions(I.CLOSED, R.COMMANDER)).toEqual(['REOPEN']);
    expect(allowedIncidentActions(I.CLOSED, R.OPERATOR)).toEqual([]);
    expect(() => assertIncidentTransition(I.CLOSED, I.CONFIRMED, R.OPERATOR)).toThrow();
    expect(() => assertIncidentTransition(I.CONFIRMED, I.DISPATCHED, R.COMMANDER)).toThrow();
    expect(() => assertIncidentTransition(I.CANCELLED, I.CONFIRMED, R.COMMANDER)).toThrow();
    expect(() => assertIncidentTransition(I.RESOLVED, I.CLOSED, R.OPERATOR)).not.toThrow();
  });

  it('exposes only state-permitted edits', () => {
    expect(allowedIncidentActions(I.NEW, R.OPERATOR)).toEqual([
      'UPDATE',
      'CHANGE_PRIORITY',
      'CONFIRM',
      'CANCEL',
    ]);
    expect(allowedIncidentActions(I.RESOLVED, R.OPERATOR)).toEqual(['CLOSE']);
    expect(allowedIncidentActions(I.CONFIRMED, R.COMMANDER)).toContain('DISPATCH');
  });
});
