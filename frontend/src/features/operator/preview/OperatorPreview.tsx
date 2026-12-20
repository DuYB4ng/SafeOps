'use client';

import type { OperatorScreen } from '@/types/operator';
import { OperatorForms } from '../components/OperatorForms';
import { AlertQueue } from './screens/AlertQueue';
import { IncidentScreens } from './screens/IncidentScreens';
import { UnitDirectory } from './screens/UnitDirectory';
import { OperatorNotifications } from './screens/OperatorNotifications';
import { OperatorMap } from './screens/OperatorMap';

/** Preview-only composition. No business API calls or fallback to fixtures. */
export default function OperatorPreview({
  screen,
  incidentId,
}: {
  screen: OperatorScreen;
  incidentId?: string;
}) {
  switch (screen) {
    case 'alerts':
      return <AlertQueue />;
    case 'manual':
      return <OperatorForms manual />;
    case 'create':
      return <OperatorForms manual={false} />;
    case 'incidents':
      return <IncidentScreens />;
    case 'detail':
      return <IncidentScreens incidentId={incidentId} />;
    case 'units':
      return <UnitDirectory />;
    case 'notifications':
      return <OperatorNotifications />;
    case 'map':
      return <OperatorMap />;
  }
}
