import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
);
const dispatches = [
  {
    id: 'dispatch-a',
    status: 'DONE',
    assignedAt: '2026-12-17T02:00:00Z',
    unit: { id: 'unit-a', name: 'Tổ bảo vệ A', type: 'SECURITY' },
  },
  {
    id: 'dispatch-b',
    status: 'DONE',
    assignedAt: '2026-12-17T02:05:00Z',
    unit: { id: 'unit-b', name: 'Tổ PCCC B', type: 'FIRE_FIGHTING' },
  },
  {
    id: 'dispatch-active',
    status: 'ON_SCENE',
    assignedAt: '2026-12-17T02:10:00Z',
    unit: { id: 'unit-c', name: 'Tổ y tế C', type: 'MEDICAL' },
  },
];
const photo = {
  id: 'attachment-a',
  filePath: '/api/v1/uploads/upload-a',
  originalName: 'hoan-thanh-a.png',
  fileSize: png.length,
  mimeType: 'image/png',
};
function detail(id: string) {
  return {
    id,
    incidentId: 'incident-evidence',
    unitId: 'unit-a',
    status: 'DONE',
    assignedAt: '2026-12-17T02:00:00Z',
    doneAt: '2026-12-17T03:30:00Z',
    resultNote: `Đã xử lý an toàn ${id}`,
    allowedActions: [],
    attachments: [
      {
        ...photo,
        id: `attachment-${id}`,
        filePath: `/api/v1/uploads/upload-${id}`,
        originalName: `${id}.png`,
      },
    ],
  };
}

test.beforeEach(async ({ page }) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/api/v1/incidents/incident-evidence', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'incident-evidence',
          code: 'INC-20261217-0001',
          title: 'Cháy tại tòa A',
          description: 'Khói tại ổ điện',
          latitude: 10.8046,
          longitude: 106.7165,
          locationDescription: 'Tòa A',
          priority: 'CRITICAL',
          status: 'RESOLVED',
          version: 5,
          createdAt: '2026-12-17T02:00:00Z',
          incidentType: null,
          dispatches,
          allowedActions: [],
          attachments: [
            { ...photo, id: 'incident-photo', originalName: 'anh-bao-cao-ban-dau.png' },
          ],
        },
      },
    }),
  );
  await page.route('**/api/v1/incidents/incident-evidence/logs', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/v1/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/dispatches/*', (route) =>
    route.fulfill({
      json: { data: detail(new URL(route.request().url()).pathname.split('/').at(-1)!) },
    }),
  );
  await page.route('**/api/v1/uploads/*', (route) => {
    expect(route.request().headers().authorization).toBe('Bearer ui-test-access');
    return route.fulfill({ contentType: 'image/png', body: png });
  });
  await page.route(
    /tile\.openstreetmap\.org\/|basemaps\.cartocdn\.com\/|services\.arcgisonline\.com\//,
    (route) => route.fulfill({ contentType: 'image/png', body: png }),
  );
});

for (const role of ['OPERATOR', 'COMMANDER'] as const) {
  test(`${role} sees completed responder photos grouped by unit and can enlarge on desktop/mobile`, async ({
    page,
  }) => {
    await mockSession(page, role);
    const reads: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/dispatches/')) reads.push(request.url());
    });
    await page.goto('/incidents/incident-evidence');
    const evidence = page.getByRole('region', {
      name: 'Ảnh hoàn thành nhiệm vụ từ Responder',
      exact: true,
    });
    await expect(evidence).toContainText('Tổ bảo vệ A');
    await expect(evidence).toContainText('Tổ PCCC B');
    await expect(evidence).toContainText('Đã xử lý an toàn dispatch-a');
    await expect(evidence).toContainText('10:30');
    await expect(evidence.getByRole('img', { name: 'dispatch-a.png', exact: true })).toBeVisible();
    await expect(evidence.getByRole('img', { name: 'dispatch-b.png', exact: true })).toBeVisible();
    await expect(page.getByText('anh-bao-cao-ban-dau.png', { exact: true })).toBeVisible();
    expect(reads.some((url) => url.endsWith('/dispatch-active'))).toBe(false);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await evidence
        .getByRole('button', { name: 'Phóng to ảnh Responder dispatch-a.png', exact: true })
        .click();
      const preview = page.getByRole('dialog', { name: 'dispatch-a.png', exact: true });
      await expect(preview.getByRole('img')).toBeVisible();
      const bounds = (await preview.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      await page.getByRole('button', { name: 'Đóng ảnh Responder', exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  });
}

test('dispatch evidence distinguishes loading/error/empty and can retry', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  await page.route('**/api/v1/dispatches/dispatch-a', async (route) => {
    reads++;
    if (reads === 1) {
      await gate;
      return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
    }
    return route.fulfill({ json: { data: { ...detail('dispatch-a'), attachments: [] } } });
  });
  await page.goto('/incidents/incident-evidence');
  const evidence = page.getByRole('region', {
    name: 'Ảnh hoàn thành nhiệm vụ từ Responder',
    exact: true,
  });
  await expect(
    evidence.getByText('Đang tải minh chứng hoàn thành…', { exact: true }).first(),
  ).toBeVisible();
  release();
  await expect(
    evidence.getByText('Không tải được minh chứng của lực lượng này.', { exact: true }),
  ).toBeVisible();
  await expect(
    evidence.getByText('Lực lượng không gửi ảnh khi hoàn thành nhiệm vụ.', { exact: true }),
  ).toHaveCount(0);
  await evidence.getByRole('button', { name: 'Thử lại minh chứng', exact: true }).click();
  await expect(
    evidence.getByText('Lực lượng không gửi ảnh khi hoàn thành nhiệm vụ.', { exact: true }),
  ).toBeVisible();
  await expect(evidence.getByRole('img', { name: 'dispatch-b.png', exact: true })).toBeVisible();
});

test('private photo errors allow retry using upload path rather than attachment ID', async ({
  page,
}) => {
  let reads = 0;
  await page.route('**/api/v1/uploads/upload-dispatch-a', (route) => {
    reads++;
    return reads === 1
      ? route.fulfill({ status: 503, body: 'Unavailable' })
      : route.fulfill({ contentType: 'image/png', body: png });
  });
  await page.goto('/incidents/incident-evidence');
  const evidence = page.getByRole('region', {
    name: 'Ảnh hoàn thành nhiệm vụ từ Responder',
    exact: true,
  });
  await expect(evidence.getByText('Không tải được ảnh minh chứng.', { exact: true })).toBeVisible();
  await evidence.getByRole('button', { name: 'Thử lại ảnh', exact: true }).click();
  await expect(evidence.getByRole('img', { name: 'dispatch-a.png', exact: true })).toBeVisible();
  expect(reads).toBe(2);
});

test('roles without dispatch photo access make no new dispatch or upload requests', async ({
  page,
}) => {
  const reads: string[] = [];
  page.on('request', (request) => {
    if (/\/api\/v1\/(dispatches|uploads)\//.test(request.url())) reads.push(request.url());
  });
  for (const role of ['ADMIN', 'REPORTER', 'RESPONDER'] as const) {
    await mockSession(page, role);
    await page.goto('/incidents/incident-evidence');
    await expect(page.getByRole('heading', { name: 'Cháy tại tòa A', exact: true })).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Ảnh hoàn thành nhiệm vụ từ Responder', exact: true }),
    ).toHaveCount(0);
  }
  expect(reads).toEqual([]);
});
