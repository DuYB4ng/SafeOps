import type { Page } from '@playwright/test';
import type { UserRole } from '../../src/types/enums';

export async function mockSession(page: Page, role: UserRole) {
  await page.route('**/api/v1/notifications/unread-count', (route) =>
    route.fulfill({ json: { data: { count: 0 } } }),
  );
  await page.route('**/api/auth/**', async (route) => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1);
    if (action === 'refresh' || action === 'login')
      return route.fulfill({ json: { data: { accessToken: 'ui-test-access', expiresIn: 900 } } });
    if (action === 'me')
      return route.fulfill({
        json: {
          data: {
            id: 'ui-test-user',
            fullName: `UI ${role}`,
            email: 'ui@example.test',
            role,
            unitId: role === 'RESPONDER' ? 'ui-unit' : null,
          },
        },
      });
    return route.fulfill({ status: 204 });
  });
}
