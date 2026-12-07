import { expect, test } from '@playwright/test';
import { createAuthService } from '../src/services/auth.service';
import { createAuthSession } from '../src/services/auth-session';

const user = {
  id: 'profile-user',
  fullName: 'Lê Minh Anh',
  email: 'anh@example.com',
  role: 'REPORTER' as const,
  unitId: null,
  phone: '0901234567',
  isActive: true,
};

test('getMe uses the auth proxy and refreshes an expired token once', async () => {
  const session = createAuthSession();
  session.authenticate('old-access', user, session.begin());
  let refreshes = 0;
  let reads = 0;
  const service = createAuthService({
    session,
    notify: () => {},
    fetcher: async (input, init) => {
      if (input === '/api/auth/refresh') {
        refreshes++;
        return Response.json({ data: { accessToken: 'new-access' } });
      }
      expect(input).toBe('/api/auth/me');
      expect(init?.cache).toBe('no-store');
      reads++;
      if (reads === 1) return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 });
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer new-access');
      return Response.json({ data: user });
    },
  });
  expect(await service.getMe()).toEqual(user);
  expect(refreshes).toBe(1);
  expect(reads).toBe(2);
  expect(session.getSnapshot().accessToken).toBe('new-access');
});

test('getMe network failure preserves the session and a late response cannot restore logout', async () => {
  const session = createAuthSession();
  session.authenticate('access', user, session.begin());
  const offline = createAuthService({
    session,
    notify: () => {},
    fetcher: async () => {
      throw new Error('offline');
    },
  });
  await expect(offline.getMe()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  expect(session.getSnapshot().status).toBe('authenticated');
  let respond!: (response: Response) => void;
  const service = createAuthService({
    session,
    notify: () => {},
    fetcher: () =>
      new Promise((resolve) => {
        respond = resolve;
      }),
  });
  const pending = service.getMe();
  session.clear();
  respond(Response.json({ data: user }));
  await expect(pending).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
  expect(session.getSnapshot().user).toBeNull();
});
