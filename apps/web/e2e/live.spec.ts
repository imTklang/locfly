import { expect, test } from '@playwright/test';

/**
 * Fluxo real, contra API + worker + Postgres + Redis no ar e os sites das locadoras (leva ~40 s).
 * `E2E_LIVE=1 npm run e2e -- live`
 */
test.skip(!process.env.E2E_LIVE, 'defina E2E_LIVE=1 (precisa da stack completa no ar)');
test.setTimeout(240_000);

test('cadastro → busca real em Guarulhos → favoritar → painel', async ({ page, context }) => {
  const email = `e2e+${Date.now()}@teste.local`;
  await page.goto('/register');
  await page.getByLabel('Nome').fill('Maria E2E');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('cavalo-bateria-grampo');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // a sessão é um cookie httpOnly; nada de credencial no localStorage
  const cookie = (await context.cookies()).find((c) => c.name === 'locfly_session');
  expect(cookie?.httpOnly).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('locfly_token'))).toBeNull();

  await page.goto('/');
  await page.getByLabel('Onde').fill('Guarulhos');
  await page.getByRole('button', { name: 'Procurar' }).click();

  // as ofertas chegam aos poucos: a primeira locadora aparece bem antes do fim
  await expect(page.getByRole('article').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { level: 1, name: /encontrado/ })).toBeVisible({ timeout: 180_000 });
  expect(await page.getByRole('article').count()).toBeGreaterThan(20);

  await page.getByRole('button', { name: /^Favoritar/ }).first().click();
  await page.getByRole('link', { name: 'Meu painel' }).click();
  await expect(page.getByRole('tab', { name: /Favoritos \(1\)/ })).toBeVisible();
});
