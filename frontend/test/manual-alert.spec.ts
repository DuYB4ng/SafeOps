import { expect, test } from '@playwright/test';
import { mockSession } from './helpers/auth';

test.beforeEach(async ({ page }) => {
  await page.route('https://photon.komoot.io/reverse**', (route) =>
    route.fulfill({ json: { features: [] } }),
  );
  await page.route('**/api/v1/alerts?*', (route) =>
    route.fulfill({
      json: {
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      },
    }),
  );
  await page.route('**/*.tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );
});

test('queue keeps its filter, refreshes after save and retains form data on failure', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  let saved = false;
  let reads = 0;
  await page.route('**/api/v1/alerts?*', (route) => {
    reads++;
    return route.fulfill({
      json: {
        data: saved
          ? [
              {
                id: 'manual-new',
                source: 'OPERATOR',
                description: 'Cảnh báo mới trong hàng đợi',
                priority: null,
                incidentType: null,
                locationDescription: 'Tòa A',
                receivedAt: '2026-12-17T03:00:00Z',
                handledAt: null,
                allowedActions: [],
              },
            ]
          : [],
        meta: { page: 1, limit: 20, total: saved ? 1 : 0, totalPages: 1 },
      },
    });
  });
  let writes = 0;
  let releaseSave!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route('**/alerts/manual', async (route) => {
    writes++;
    if (writes === 1)
      return route.fulfill({ status: 503, json: { message: 'Chưa lưu được cảnh báo' } });
    await gate;
    saved = true;
    await route.fulfill({
      status: 201,
      json: {
        data: { alertId: 'manual-new', status: 'NEW', incidentId: null, incidentCode: null },
      },
    });
  });
  await page.goto('/alerts');
  const filter = page.getByRole('combobox', { name: 'Trạng thái', exact: true });
  await filter.selectOption('DISMISSED');
  const trigger = page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true });
  await trigger.click();
  await page.getByRole('button', { name: 'Đóng nhập cảnh báo', exact: true }).click();
  await expect(filter).toHaveValue('DISMISSED');
  await expect(trigger).toBeFocused();
  await filter.selectOption('NEW');
  await trigger.click();
  const form = page.getByRole('dialog', { name: 'Nhập cảnh báo thủ công', exact: true });
  await form.getByLabel('Mô tả', { exact: true }).fill('Cảnh báo mới trong hàng đợi');
  await form.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  await expect(picker.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await picker.locator('.leaflet-container').click({ position: { x: 100, y: 150 } });
  await picker.getByRole('button', { name: 'Xác nhận vị trí', exact: true }).click();
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(form.getByLabel('Mô tả', { exact: true })).toHaveValue(
    'Cảnh báo mới trong hàng đợi',
  );
  const readsBefore = reads;
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect.poll(() => writes).toBe(2);
  await page.keyboard.press('Escape');
  await expect(form).toBeVisible();
  await expect(form.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  releaseSave();
  await expect(form).toBeHidden();
  await expect(page.getByText('Đã lưu cảnh báo chờ xử lý.', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Cảnh báo mới trong hàng đợi' }),
  ).toBeVisible();
  await expect(filter).toHaveValue('NEW');
  expect(reads).toBeGreaterThan(readsBefore);
  await trigger.click();
  await expect(form.getByLabel('Mô tả', { exact: true })).toHaveValue('');
  await expect(form.getByLabel('Địa chỉ chi tiết', { exact: true })).toHaveValue('');
  await expect(form.getByLabel('Vị trí đã chọn', { exact: true })).toHaveCount(0);
});

test('place search suggests as you type and submits the keyboard-selected coordinates', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  const queries: string[] = [];
  let releaseSearch!: () => void;
  const searchGate = new Promise<void>((resolve) => {
    releaseSearch = resolve;
  });
  await page.route('https://photon.komoot.io/api/**', async (route) => {
    const url = new URL(route.request().url());
    queries.push(url.searchParams.get('q')!);
    expect(route.request().headers().authorization).toBeUndefined();
    expect(url.searchParams.get('limit')).toBe('5');
    await searchGate;
    await route.fulfill({
      json: {
        features: [
          {
            geometry: { type: 'Point', coordinates: [500, 500] },
            properties: { name: 'Invalid point' },
          },
          {
            geometry: { type: 'Point', coordinates: [106.698, 10.772] },
            properties: { name: 'Chợ Bến Thành', city: 'Hồ Chí Minh', country: 'Việt Nam' },
          },
        ],
      },
    });
  });
  const writes: Record<string, unknown>[] = [];
  await page.route('**/alerts/manual', async (route) => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({
      status: 201,
      json: { data: { alertId: 'alert', status: 'NEW', incidentId: null, incidentCode: null } },
    });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  await page.getByLabel('Mô tả', { exact: true }).fill('Cảnh báo tại khu chợ');
  await page.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  const search = dialog.getByRole('combobox', { name: 'Tìm địa chỉ hoặc khu vực' });
  await search.fill('B');
  await expect(search).toHaveAttribute('aria-expanded', 'false');
  await search.fill('Bến');
  await search.fill('Bến Thành');
  expect(queries).toEqual([]);
  await expect.poll(() => queries.length).toBe(1);
  await expect(dialog.getByText('Đang tìm địa điểm…', { exact: true })).toBeVisible();
  releaseSearch();
  const option = dialog.getByRole('option', {
    name: 'Chợ Bến Thành, Hồ Chí Minh, Việt Nam',
    exact: true,
  });
  await expect(option).toBeVisible();
  await search.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(search).toHaveAttribute('aria-expanded', 'false');
  expect(queries).toEqual(['Bến Thành']);
  await expect(dialog.getByText('Invalid point', { exact: true })).toHaveCount(0);
  await expect(dialog.locator('[aria-live="polite"]')).toHaveText(
    'Vĩ độ: 10.772000 · Kinh độ: 106.698000',
  );
  await expect(dialog.locator('.safeops-picker-pin')).toBeVisible();
  await expect(page.getByLabel('Vị trí đã chọn', { exact: true })).toHaveCount(0);
  expect(writes).toEqual([]);
  await expect(
    page.getByText('Vui lòng chọn vị trí sự cố trên bản đồ.', { exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Xác nhận vị trí' }).click();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu cảnh báo chờ xử lý.', { exact: true })).toBeVisible();
  expect(writes).toEqual([
    {
      description: 'Cảnh báo tại khu chợ',
      latitude: 10.772,
      longitude: 106.698,
      confirmImmediately: false,
    },
  ]);
});

test('resolved address appears before coordinates and saving the legacy form closes and clears all fields', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/incident-types', (route) =>
    route.fulfill({ json: { data: [{ id: 'fire', name: 'Cháy' }] } }),
  );
  await page.route('https://photon.komoot.io/reverse**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(route.request().headers().authorization).toBeUndefined();
    return route.fulfill({
      json: {
        features: [
          {
            geometry: {
              type: 'Point',
              coordinates: [Number(params.get('lon')), Number(params.get('lat'))],
            },
            properties: {
              housenumber: '12',
              street: 'Hai Bà Trưng',
              district: 'Phường Bến Nghé',
              city: 'Hồ Chí Minh',
              country: 'Việt Nam',
            },
          },
        ],
      },
    });
  });
  const writes: Record<string, unknown>[] = [];
  await page.route('**/alerts/manual', (route) => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({
      status: 201,
      json: { data: { alertId: 'alert', status: 'NEW', incidentId: null, incidentCode: null } },
    });
  });
  await page.goto('/alerts/new');
  const form = page.getByRole('dialog', { name: 'Nhập cảnh báo thủ công', exact: true });
  await form.getByLabel('Mô tả', { exact: true }).fill('Khói từ rạp 1');
  await form.getByLabel('Mô tả vị trí', { exact: true }).fill('Rạp 1, tầng 2');
  await form.getByLabel('Loại sự cố').selectOption('fire');
  await form.getByLabel('Mức ưu tiên').selectOption('HIGH');
  await form.getByLabel('Tiêu đề sự cố khi xác nhận ngay').fill('Khói tại rạp');
  await form.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  await expect(picker.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await picker.locator('.leaflet-container').click({ position: { x: 100, y: 150 } });
  await picker.getByRole('button', { name: 'Xác nhận vị trí', exact: true }).click();
  const address = form.getByLabel('Địa chỉ chi tiết', { exact: true });
  await expect(address).toHaveValue('12 Hai Bà Trưng, Phường Bến Nghé, Hồ Chí Minh, Việt Nam');
  expect((await address.boundingBox())!.y).toBeLessThan(
    (await form.getByLabel('Vị trí đã chọn').boundingBox())!.y,
  );
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page).toHaveURL('/alerts');
  expect(writes).toHaveLength(1);
  expect(writes[0].locationDescription).toBe(
    '12 Hai Bà Trưng, Phường Bến Nghé, Hồ Chí Minh, Việt Nam · Rạp 1, tầng 2',
  );
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  await expect(form.getByLabel('Mô tả', { exact: true })).toHaveValue('');
  await expect(address).toHaveValue('');
  await expect(form.getByLabel('Mô tả vị trí', { exact: true })).toHaveValue('');
  await expect(form.getByLabel('Loại sự cố')).toHaveValue('');
  await expect(form.getByLabel('Mức ưu tiên')).toHaveValue('');
  await expect(form.getByLabel('Tiêu đề sự cố khi xác nhận ngay')).toHaveValue('');
  await expect(form.getByLabel('Vị trí đã chọn')).toHaveCount(0);
});

test('failed address lookup allows manual entry and a late retry does not overwrite it', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://photon.komoot.io/reverse**', async (route) => {
    requests++;
    if (requests === 1) return route.fulfill({ status: 503, body: 'Unavailable' });
    await gate;
    await route.fulfill({
      json: {
        features: [
          {
            geometry: { type: 'Point', coordinates: [106.66, 10.76] },
            properties: { name: 'Địa chỉ gợi ý cũ' },
          },
        ],
      },
    });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nhập cảnh báo thủ công', exact: true });
  await form.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  await expect(picker.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await picker.locator('.leaflet-container').click({ position: { x: 100, y: 150 } });
  await picker.getByRole('button', { name: 'Xác nhận vị trí', exact: true }).click();
  await expect(form).toContainText('Chưa tra được địa chỉ.');
  const coordinates = await form.getByLabel('Vị trí đã chọn').innerText();
  await form.getByRole('button', { name: 'thử lại', exact: true }).click();
  await expect.poll(() => requests).toBe(2);
  await form
    .getByLabel('Địa chỉ chi tiết', { exact: true })
    .fill('Số 2 Võ Oanh, Bình Thạnh, TP.HCM');
  const response = page.waitForResponse(
    (response) => response.url().includes('/reverse') && response.status() === 200,
  );
  release();
  await response;
  await expect(form.getByLabel('Địa chỉ chi tiết', { exact: true })).toHaveValue(
    'Số 2 Võ Oanh, Bình Thạnh, TP.HCM',
  );
  await expect(form.getByLabel('Vị trí đã chọn')).toHaveText(coordinates);
  await expect(form.getByRole('button', { name: 'Lưu', exact: true })).toBeEnabled();
});

test('place search handles empty and failed requests while manual pin selection remains available', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  let failed = false;
  await page.route('https://photon.komoot.io/api/**', (route) => {
    const query = new URL(route.request().url()).searchParams.get('q');
    if (query === 'Lỗi mạng' && !failed) {
      failed = true;
      return route.fulfill({ status: 503, body: 'Unavailable' });
    }
    return route.fulfill({ json: { features: [] } });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  await page.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  const input = dialog.getByRole('combobox', { name: 'Tìm địa chỉ hoặc khu vực' });
  await input.fill('Không tồn tại');
  await expect(dialog.getByText(/Không tìm thấy địa điểm/)).toBeVisible();
  await input.fill('Lỗi mạng');
  await expect(dialog.getByRole('alert')).toContainText('Không tải được địa điểm');
  await dialog.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(dialog.getByText(/Không tìm thấy địa điểm/)).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(dialog.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await dialog.locator('.leaflet-container').click({ position: { x: 120, y: 150 } });
  await expect(dialog.getByRole('button', { name: 'Xác nhận vị trí' })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('autocomplete discards late results and supports Escape, mouse selection and clearing', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.route('**/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  let releaseOld!: () => void;
  const oldGate = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  const queries: string[] = [];
  let oldReturned = false;
  await page.route('https://photon.komoot.io/api/**', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('q')!;
    queries.push(query);
    if (query === 'Địa chỉ cũ') {
      await oldGate;
      oldReturned = true;
    }
    return route.fulfill({
      json: {
        features: (query === 'Địa chỉ cũ' ? ['Kết quả cũ'] : ['Đường Võ Oanh', 'UTH Võ Oanh']).map(
          (name, index) => ({
            geometry: { type: 'Point', coordinates: [106.7165 + index * 0.001, 10.8046] },
            properties: { name },
          }),
        ),
      },
    });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  await page.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  const input = dialog.getByRole('combobox', { name: 'Tìm địa chỉ hoặc khu vực' });
  await input.fill('Địa chỉ cũ');
  await expect.poll(() => queries).toEqual(['Địa chỉ cũ']);
  await input.fill('Võ Oanh');
  const street = dialog.getByRole('option', { name: 'Đường Võ Oanh', exact: true });
  await expect(street).toBeVisible();
  await page.screenshot({ path: 'test-results/place-autocomplete.png' });
  releaseOld();
  await expect.poll(() => oldReturned).toBe(true);
  await expect(dialog.getByRole('option', { name: 'Kết quả cũ', exact: true })).toHaveCount(0);
  await input.press('Escape');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog).toBeVisible();
  await input.press('ArrowDown');
  await expect(street).toBeVisible();
  await input.press('ArrowUp');
  await expect(dialog.getByRole('option', { name: 'UTH Võ Oanh', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await street.click();
  await expect(input).toHaveValue('Đường Võ Oanh');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('[aria-live="polite"]')).toHaveText(
    'Vĩ độ: 10.804600 · Kinh độ: 106.716500',
  );
  await dialog.getByRole('button', { name: 'Xóa tìm kiếm địa điểm' }).click();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(dialog.getByRole('listbox')).toHaveCount(0);
  await input.fill('Võ Oanh');
  await expect(street).toBeVisible();
  await dialog.getByRole('heading', { name: 'Chọn vị trí sự cố', exact: true }).click();
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog).toBeVisible();
});

test('commander can submit and confirm a manual alert in one request', async ({ page }) => {
  await mockSession(page, 'COMMANDER');
  await page.route('**/incident-types', (route) =>
    route.fulfill({
      json: { data: [{ id: 'fire', name: 'Cháy' }] },
    }),
  );
  await page.route('**/alerts/manual', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(JSON.parse(route.request().postData() ?? '{}')).toMatchObject({
      title: 'Cháy kho',
      description: 'Khói trong kho',
      ...selectedLocation,
      priority: 'HIGH',
      incidentTypeId: 'fire',
      confirmImmediately: true,
    });
    await route.fulfill({
      status: 201,
      json: {
        data: {
          alertId: 'alert',
          incidentId: 'incident',
          incidentCode: 'INC-20261213-0001',
          status: 'CONFIRMED',
        },
      },
    });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  await page.getByLabel('Mô tả', { exact: true }).fill('Khói trong kho');
  await expect(page.locator('input[name="latitude"], input[name="longitude"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  await expect(dialog.getByRole('button', { name: 'Xác nhận vị trí' })).toBeDisabled();
  await expect(dialog.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await dialog.locator('.leaflet-container').click({ position: { x: 140, y: 130 } });
  const coordinates = dialog.locator('[aria-live="polite"]');
  const initial = await coordinates.innerText();
  await expect
    .poll(async () => {
      const marker = (await dialog.locator('.safeops-picker-pin').boundingBox())!;
      const map = (await dialog.locator('.leaflet-container').boundingBox())!;
      return (
        Math.abs(marker.x + marker.width / 2 - map.x - map.width / 2) +
        Math.abs(marker.y + marker.height / 2 - map.y - map.height / 2)
      );
    })
    .toBeLessThan(3);
  const pin = await dialog.locator('.safeops-picker-pin').boundingBox();
  await page.mouse.move(pin!.x + pin!.width / 2, pin!.y + pin!.height / 2);
  await page.mouse.down();
  await page.mouse.move(pin!.x + 50, pin!.y - 20, { steps: 8 });
  await page.mouse.up();
  await expect(coordinates).not.toHaveText(initial);
  const values = (await coordinates.innerText()).match(/-?\d+\.\d+/g)!;
  const selectedLocation = { latitude: Number(values[0]), longitude: Number(values[1]) };
  await dialog.getByRole('button', { name: 'Xác nhận vị trí' }).click();
  await page.getByLabel('Loại sự cố').selectOption('fire');
  await page.getByLabel('Mức ưu tiên').selectOption('HIGH');
  await page.getByLabel('Tiêu đề sự cố khi xác nhận ngay').fill('Cháy kho');
  await page.getByRole('button', { name: 'Lưu và xác nhận ngay' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Nhập cảnh báo thủ công', exact: true }),
  ).toBeHidden();
  await expect(page.getByText('INC-20261213-0001 · Đã xác nhận', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem sự cố', exact: true })).toBeVisible();
});

test('location is required and cancelling map edits keeps the confirmed point on mobile', async ({
  page,
}) => {
  await mockSession(page, 'OPERATOR');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/incident-types', (route) => route.fulfill({ json: { data: [] } }));
  const writes: Record<string, unknown>[] = [];
  await page.route('**/alerts/manual', async (route) => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({
      status: 201,
      json: { data: { alertId: 'alert', status: 'NEW', incidentId: null, incidentCode: null } },
    });
  });
  await page.goto('/alerts');
  await page.getByRole('button', { name: 'Nhập cảnh báo thủ công', exact: true }).click();
  await page.getByLabel('Mô tả', { exact: true }).fill('Có khói tại hành lang');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Vui lòng chọn vị trí sự cố trên bản đồ.' }),
  ).toBeVisible();
  expect(writes).toEqual([]);
  await page.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn vị trí sự cố', exact: true });
  await expect(dialog.locator('.leaflet-tile-loaded').first()).toBeVisible();
  await dialog.locator('.leaflet-container').click({ position: { x: 100, y: 150 } });
  const coordinates = await dialog.locator('[aria-live="polite"]').innerText();
  const bounds = (await dialog.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
  await dialog.getByRole('button', { name: 'Xác nhận vị trí' }).click();
  const selected = page.getByLabel('Vị trí đã chọn', { exact: true });
  await expect(selected).toHaveText(coordinates);
  await page.getByRole('button', { name: 'Đổi vị trí', exact: true }).click();
  await expect(dialog.locator('.safeops-picker-pin')).toBeVisible();
  await expect(dialog.locator('[aria-live="polite"]')).toHaveText(coordinates);
  await dialog.locator('.leaflet-container').click({ position: { x: 160, y: 180 } });
  await expect(dialog.locator('[aria-live="polite"]')).not.toHaveText(coordinates);
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(selected).toHaveText(coordinates);
  await expect(page.getByRole('button', { name: 'Đổi vị trí', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu cảnh báo chờ xử lý.', { exact: true })).toBeVisible();
  const values = coordinates.match(/-?\d+\.\d+/g)!;
  expect(writes).toEqual([
    {
      description: 'Có khói tại hành lang',
      latitude: Number(values[0]),
      longitude: Number(values[1]),
      confirmImmediately: false,
    },
  ]);
});
