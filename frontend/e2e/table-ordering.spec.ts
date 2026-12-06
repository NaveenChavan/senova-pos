import { expect, test } from '@playwright/test';
import { getE2eToken } from './helpers/test-auth';
import { E2E_BASE_URL } from './helpers/urls';

test('a guest orders from a scanned table link and staff see the same check', async ({ page }) => {
  const token = getE2eToken('e2e-manager', 'manager@flo.local', 'manager');
  const headers = { Authorization: `Bearer ${token}` };
  const number = `QR table ${Date.now()}`;
  const created = await page.request.post(`${E2E_BASE_URL}/api/tables`, {
    headers,
    data: { number, capacity: 4 },
  });
  expect(created.ok()).toBeTruthy();
  const { table } = await created.json();
  const adminUrl = `${E2E_BASE_URL}/api/tables/${table.id}/ordering-qr`;
  expect((await page.request.post(adminUrl, { headers })).status()).toBe(204);
  const { link } = await (await page.request.get(adminUrl, { headers })).json();
  const guestUrl = new URL(new URL(link.url).pathname, E2E_BASE_URL);

  await page.goto(guestUrl.href);
  await expect(page.getByText(`Table ${number}`, { exact: true })).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Quantity for E2E Coffee', exact: true }).fill('2');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText(/Order .+ sent to the kitchen\./)).toBeVisible();

  const { table: activeTable } = await (
    await page.request.get(`${E2E_BASE_URL}/api/tables/${table.id}`, { headers })
  ).json();
  expect(activeTable.activeOrder.table_id).toBe(table.id);
  expect(activeTable.activeOrder.type).toBe('dine_in');
});
