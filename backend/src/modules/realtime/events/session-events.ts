import { UserSessionsInvalidatedEvent } from '../../../common/events/domain-events';

export const SESSION_EVENTS = {
  INVALIDATED: 'session.invalidated',
  EXPIRED: 'session.expired',
} as const;

export interface SessionServerEvents {
  'session.invalidated': (payload: { reason: UserSessionsInvalidatedEvent['reason'] }) => void;
  'session.expired': (payload: { reason: 'TOKEN_EXPIRED' }) => void;
}
