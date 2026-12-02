import { expect, test } from '@playwright/test';

test('cria sala, entra, vota, revela e reconecta', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  await host.goto('/');
  await host.locator('#home-play').getByLabel('Seu nome').fill('Host E2E');
  await host.locator('#home-play').getByRole('button', { name: 'Criar sala' }).click();
  await expect(host).toHaveURL(/\/room\/[A-Z0-9]{6}$/);

  const code = new URL(host.url()).pathname.split('/').pop();
  await expect(host.getByText('Participantes')).toBeVisible();

  await guest.goto(`/room/${code}`);
  await expect(guest.getByRole('heading', { name: 'Entrar no PO Poker' })).toBeVisible();
  await guest.getByLabel('Seu nome').fill('Convidado E2E');
  await guest.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(host.getByText('0 de 2 votaram')).toBeVisible();

  await guest.locator('app-deck po-widget[aria-label="Carta 5"] .po-widget').click();
  await expect(host.getByText('1 de 2 votaram')).toBeVisible();
  await expect(host.getByRole('button', { name: 'Revelar votos' })).toBeEnabled();
  await host.getByRole('button', { name: 'Revelar votos' }).click();

  await expect(host.getByText('Resultado da rodada 1')).toBeVisible();
  await expect(guest.getByText('Resultado da rodada 1')).toBeVisible();
  await expect(guest.locator('app-deck po-widget[aria-label="Carta 5"]')).toHaveClass(
    /selected/,
  );

  await guest.reload();
  await expect(
    guest.locator('.participant-name').filter({ hasText: 'Convidado E2E' }),
  ).toBeVisible();
  await expect(guest.getByText('Resultado da rodada 1')).toBeVisible();

  await hostContext.close();
  await guestContext.close();
});

test('serve os metadados de compartilhamento', async ({ request }) => {
  const response = await request.get('/room/ABC123');
  expect(response.status()).toBe(200);

  const html = await response.text();
  expect(html).toContain('property="og:image"');
  expect(html).toContain('name="twitter:card"');
  expect(html).not.toContain('__ORIGIN__');
  expect(html).not.toContain('__URL__');

  const image = await request.get('/social-card.png');
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toContain('image/png');
});
