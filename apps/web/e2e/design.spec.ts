import { expect, test, type Page } from '@playwright/test';
import { future, mockApi } from './mockApi';

const searchUrl = `/search?location=Guarulhos&startDate=${future(14)}&endDate=${future(17)}`;

/** Elementos (fora da lista de sugestões) que rolam por conta própria: o que causa "duas barras de rolagem". */
async function innerScrollers(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => {
        const cs = getComputedStyle(el);
        const scrolls = ['auto', 'scroll'].includes(cs.overflowY) || ['auto', 'scroll'].includes(cs.overflowX);
        return scrolls && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) && el.getAttribute('role') !== 'listbox';
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`),
  );
}

test.describe('uma única rolagem (a da janela)', () => {
  for (const [name, path] of [['landing', '/'], ['login', '/login'], ['status', '/status'], ['termos', '/termos'], ['404', '/nao-existe']] as const) {
    test(`${name}: nenhum elemento tem rolagem própria`, async ({ page }) => {
      await mockApi(page);
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await innerScrollers(page)).toEqual([]);
    });
  }

  test('resultados e painel também', async ({ page }) => {
    await mockApi(page, { loggedIn: true, phaseEveryPolls: 0 });
    await page.goto(searchUrl);
    await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });
    expect(await innerScrollers(page)).toEqual([]);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
    expect(await innerScrollers(page)).toEqual([]);
  });

  test('sem rolagem horizontal no celular', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(page, { phaseEveryPolls: 0 });
    for (const path of ['/', '/login', '/register', '/status', searchUrl]) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), path).toBe(true);
    }
  });
});

test.describe('campo de cidade com sugestões', () => {
  const field = (page: Page) => page.getByRole('combobox', { name: 'Onde' });
  const options = (page: Page) => page.getByRole('listbox', { name: 'Sugestões de destino' }).getByRole('option');

  test('campo vazio mostra os destinos populares', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await field(page).click();
    await expect(page.getByRole('listbox')).toContainText('Destinos populares');
    await expect(options(page).first()).toContainText('São Paulo');
  });

  test('digitar a inicial mostra só as cidades daquela letra, e cada letra estreita a lista', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await field(page).click();
    await field(page).pressSequentially('g');
    await expect(options(page).first()).toBeVisible();
    const initial = await options(page).allTextContents();
    expect(initial.length).toBeGreaterThan(3);
    for (const text of initial) expect(text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()).toMatch(/(^|[\s(])g/);

    await field(page).pressSequentially('uaru');
    await expect(options(page).filter({ hasText: 'Guarulhos' }).first()).toBeVisible();
    expect(await options(page).count()).toBeLessThan(initial.length);
    await expect(page.getByRole('listbox')).toContainText('locadoras'); // mostra quantas atendem
  });

  test('o teclado funciona: setas escolhem, Enter confirma, Esc fecha', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await field(page).click();
    await field(page).pressSequentially('guaru');
    await page.keyboard.press('ArrowDown');
    await expect(options(page).first()).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(field(page)).toHaveValue('Guarulhos');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(page).toHaveURL('/'); // Enter escolheu a opção; ainda não enviou a busca

    await field(page).fill('');
    await field(page).pressSequentially('sa');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
  });

  test('escolher um aeroporto busca pelo código e os resultados mostram o nome do aeroporto', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/');
    await field(page).click();
    await field(page).pressSequentially('gru');
    await options(page).filter({ hasText: 'Aeroporto de Guarulhos' }).first().click();
    await expect(field(page)).toHaveValue('Aeroporto de Guarulhos (GRU)');
    await page.getByRole('button', { name: 'Procurar' }).click();
    await expect(page).toHaveURL(/location=GRU/);
    await expect(page.getByText('Aeroporto de Guarulhos (GRU)').first()).toBeVisible();
    expect((api.searchBodies[0] as { location: string }).location).toBe('GRU');
  });

  test('texto livre sem sugestão ainda pode ser buscado', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/');
    await field(page).fill('Lugar Inventado');
    await expect(page.getByRole('listbox')).toContainText('Nenhum destino encontrado');
    await page.getByRole('button', { name: 'Procurar' }).click();
    await expect(page).toHaveURL(/location=Lugar\+Inventado/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect.poll(() => api.searchBodies.length).toBe(1);
  });

  test('chip de destino popular preenche o campo', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Rio de Janeiro' }).click();
    await expect(field(page)).toHaveValue('Rio de Janeiro');
  });

  test('"Alterar busca" volta para a home com tudo preenchido', async ({ page }) => {
    await mockApi(page, { phaseEveryPolls: 0 });
    await page.goto(searchUrl);
    await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });
    await page.getByRole('link', { name: 'Alterar busca' }).click();
    await expect(page).toHaveURL(/^[^?]*\/\?location=Guarulhos/);
    await expect(field(page)).toHaveValue('Guarulhos');
    await expect(page.getByLabel('Retirada')).toHaveValue(future(14));
    await expect(page.getByLabel('Devolução')).toHaveValue(future(17));
  });
});
