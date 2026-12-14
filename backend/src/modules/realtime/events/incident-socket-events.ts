import {
  DispatchUpdatedEvent,
  DispatchAssignedEvent,
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
  UnitUpdatedEvent,
} from '../../../common/events/domain-events';
import { NotificationCreatedPayload } from '../../notifications/incident-notifications.module';

export interface IncidentServerEvents {
  'incident.created': (payload: IncidentCreatedEvent) => void;
  'incident.updated': (
    payload: Omit<IncidentUpdatedEvent, 'reporterIds' | 'activeUnitIds' | 'operatorIds'>,
  ) => void;
  'dispatch.updated': (payload: Omit<DispatchUpdatedEvent, 'recipientUserIds'>) => void;
  'dispatch.assigned': (payload: Omit<DispatchAssignedEvent, 'recipientUserIds'>) => void;
  'unit.updated': (payload: UnitUpdatedEvent) => void;
  'notification.created': (payload: NotificationCreatedPayload) => void;
}
