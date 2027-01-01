import type { ServerResponse } from 'node:http';

export type WorkflowLogContext = {
  action: string;
  incidentId?: string;
  dispatchId?: string;
  unitId?: string;
};

// Keep diagnostic metadata separate from the exception and response body.
export const workflowLogContext = new WeakMap<Error, WorkflowLogContext>();
export const responseLogContext = new WeakMap<
  ServerResponse,
  { errorCode: string } & Partial<WorkflowLogContext>
>();
