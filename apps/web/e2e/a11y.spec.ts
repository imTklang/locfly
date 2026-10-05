import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { future, mockApi } from './mockApi';

/** Acessibilidade: nenhuma violação séria/crítica (contraste, labels, nomes de botões, landmarks…) nas telas principais. */
async function scan(page: Page, label: string) {
  await page.waitForLoadState('networkidle'); // evita analisar no meio de um recarregamento do servidor de dev
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${label}: ${v.id} — ${v.help} (${v.nodes.length}× ${v.nodes[0]?.target.join(' ')})`), `violações em ${label}`).toEqual([]);
}

const search = `/search?location=Guarulhos&startDate=${future(14)}&endDate=${future(17)}`;

test('landing', async ({ page }) => { await mockApi(page); await page.goto('/'); await page.waitForTimeout(1200); await scan(page, 'landing'); });
test('login', async ({ page }) => { await mockApi(page); await page.goto('/login'); await scan(page, 'login'); });
test('cadastro', async ({ page }) => { await mockApi(page); await page.goto('/register'); await scan(page, 'cadastro'); });
test('recuperar senha', async ({ page }) => { await mockApi(page); await page.goto('/forgot-password'); await scan(page, 'forgot'); });
test('resultados da busca', async ({ page }) => {
  await mockApi(page, { phaseEveryPolls: 0 });
  await page.goto(search);
  await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });
  await page.getByRole('button', { name: /Filtros/ }).click();
  await page.waitForTimeout(800);
  await scan(page, 'resultados');
});
test('histórico de preço (diálogo)', async ({ page }) => {
  await mockApi(page, { phaseEveryPolls: 0 });
  await page.goto(search);
  await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Ver histórico de preço de Fiat Mobi', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(500);
  await scan(page, 'diálogo de histórico');
});
test('painel (favoritos, alertas e conta)', async ({ page }) => {
  await mockApi(page, { loggedIn: true, emailVerified: false });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await scan(page, 'painel/favoritos');
  await page.getByRole('tab', { name: /Alertas/ }).click();
  await scan(page, 'painel/alertas');
  await page.getByRole('tab', { name: /Conta/ }).click();
  await scan(page, 'painel/conta');
});
test('status', async ({ page }) => { await mockApi(page); await page.goto('/status'); await expect(page.getByText('Operando').first()).toBeVisible(); await scan(page, 'status'); });
test('termos e privacidade', async ({ page }) => { await mockApi(page); for (const p of ['/termos', '/privacidade']) { await page.goto(p); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await scan(page, p); } });
test('página 404', async ({ page }) => { await mockApi(page); await page.goto('/nao-existe'); await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible(); await scan(page, '404'); });
test('esqueci/redefinir/confirmar e-mail', async ({ page }) => { await mockApi(page); for (const p of ['/reset-password?token=x'.repeat(1), '/verify-email?token=abcdefghijklmnopqrstuvwxyz']) { await page.goto(p); await page.waitForTimeout(500); await scan(page, p); } });
