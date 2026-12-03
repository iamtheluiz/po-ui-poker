import { Page, expect, test } from '@playwright/test';

async function clickAction(page: Page, label: string): Promise<void> {
  await page.locator('.po-dropdown-button').click();
  const option = page.locator(`.po-item-list__action[aria-label="${label}"]`);
  await expect(option).toBeVisible();
  await page.evaluate(action => {
    const item = [...document.querySelectorAll('.po-item-list__action')].find(
      element => element.getAttribute('aria-label') === action,
    );
    (item as HTMLElement | undefined)?.click();
  }, label);
}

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

  const backlog = host.locator('app-backlog');
  await backlog.getByLabel('Nova história').fill('Checkout E2E');
  await backlog.getByRole('button', { name: 'Adicionar' }).click();
  await expect(host.getByText('Checkout E2E').first()).toBeVisible();

  const timer = host.locator('app-room-timer');
  await timer.getByRole('button', { name: 'Iniciar' }).click();
  await expect(timer.getByText('Em andamento')).toBeVisible();
  await timer.getByRole('button', { name: 'Pausar' }).click();
  await expect(timer.getByText('Pausado')).toBeVisible();
  await timer.getByRole('button', { name: 'Resetar' }).click();

  await guest.locator('app-deck po-widget[aria-label="Carta 5"] .po-widget').click();
  await expect(host.getByText('1 de 2 votaram')).toBeVisible();
  await host.locator('app-deck po-widget[aria-label="Carta 5"] .po-widget').click();
  await expect(host.getByText('2 de 2 votaram')).toBeVisible();
  await expect(host.locator('app-participant-card .participant.wave')).toHaveCount(2);
  await expect(host.getByRole('button', { name: 'Revelar votos' })).toBeEnabled();
  await host.getByRole('button', { name: 'Revelar votos' }).click();
  await expect(host.locator('app-results')).toHaveCount(0);

  await expect(host.getByText('Resultado da rodada 1')).toBeVisible();
  await expect(guest.getByText('Resultado da rodada 1')).toBeVisible();
  await expect(guest.locator('app-deck po-widget[aria-label="Carta 5"]')).toHaveClass(
    /selected/,
  );

  await clickAction(host, 'Convidar');
  const invite = host.locator('po-modal').filter({ hasText: 'Convidar para a sala' });
  await expect(invite.getByAltText('QR code do convite da sala')).toHaveAttribute(
    'src',
    /^data:image\/png;base64,/,
  );
  await host.keyboard.press('Escape');
  await expect(invite).toBeHidden();

  await clickAction(host, 'Resumo');
  const recap = host.locator('po-modal').filter({ hasText: 'Resumo da sessão' });
  await expect(recap.getByText('Checkout E2E')).toBeVisible();
  await expect(recap.getByRole('button', { name: 'Copiar Markdown' })).toBeVisible();
  await host.keyboard.press('Escape');
  await expect(recap).toBeHidden();

  await clickAction(host, 'Apresentar');
  const presenter = host.locator('.presenter');
  await expect(presenter).toBeVisible();
  await expect(presenter.getByRole('heading', { name: 'Checkout E2E' })).toBeVisible();
  await expect(presenter.getByRole('button', { name: 'Gerenciar' })).toHaveCount(0);
  await presenter.getByRole('button', { name: 'Voltar à sala' }).click();
  await expect(presenter).toHaveCount(0);

  await guest.reload();
  await expect(
    guest.locator('.participant-name').filter({ hasText: 'Convidado E2E' }),
  ).toBeVisible();
  await expect(guest.getByText('Resultado da rodada 1')).toBeVisible();

  await host.getByRole('button', { name: 'Gerenciar' }).click();
  const manage = host.locator('po-modal').filter({ hasText: 'Gerenciar sala' });
  await manage.getByRole('button', { name: 'Travar sala' }).click();
  await expect(host.getByText('Sala travada').first()).toBeVisible();
  await manage.getByRole('button', { name: 'Destravar' }).click();
  await manage.getByRole('button', { name: 'Transferir host' }).click();
  await expect(guest.getByRole('button', { name: 'Gerenciar' })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Gerenciar' })).toHaveCount(0);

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
