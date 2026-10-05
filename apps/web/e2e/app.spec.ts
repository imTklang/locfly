import { expect, test } from '@playwright/test';
import { OFFERS, future, mockApi } from './mockApi';

const PASSWORD = 'cavalo-bateria-grampo';
const searchUrl = (loc = 'Guarulhos') => `/search?location=${loc}&startDate=${future(14)}&endDate=${future(17)}`;

test.describe('busca', () => {
  test('da landing aos resultados: chega aos poucos, mostra progresso por locadora e destaca o menor preço', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/');

    // datas já vêm preenchidas (daqui a 14 dias); só falta o local
    await expect(page.getByLabel('Retirada')).toHaveValue(future(14));
    await page.getByLabel('Onde').fill('Guarulhos');
    await page.getByRole('button', { name: 'Procurar' }).click();
    await expect(page).toHaveURL(/\/search\?location=Guarulhos/);

    // enquanto roda: as 4 locadoras aparecem, as que não responderam ainda "consultando…"
    const progress = page.getByRole('list', { name: 'Situação por locadora' });
    await expect(progress.getByText('consultando…').first()).toBeVisible();
    await expect(progress.locator('li')).toHaveCount(4);

    // resultados parciais, depois o fim da busca
    await expect(page.getByRole('heading', { level: 1, name: /encontrado/ })).toHaveText('5 carros encontrados', { timeout: 15_000 });
    await expect(progress.getByText('sem cotação', { exact: true })).toBeVisible(); // Localiza falhou
    await expect(progress.getByText('2 ofertas · 2.1s')).toBeVisible();

    // menor preço geral: Unidas Kwid? não — Movida Mobi (91,92) é a menor
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(5);
    await expect(cards.first()).toContainText('Fiat Mobi, Renault Kwid');
    await expect(cards.first()).toContainText('Menor preço');
    await expect(cards.first()).toContainText('R$ 91,92');
    await expect(cards.first()).toContainText('Total (3 dias): R$ 275,76');

    // pré-pago aparece na oferta da Foco
    await expect(page.getByRole('article', { name: /Fiat Mobi, Foco/ })).toContainText('Pagando antecipado: R$ 80,46');

    // comparativo por locadora
    const strip = page.getByRole('region', { name: 'Menor preço por locadora' });
    await expect(strip).toContainText('Movida · mais barata');

    expect(api.searchBodies).toEqual([{ location: 'Guarulhos', startDate: future(14), endDate: future(17) }]);
  });

  test('filtros e ordenação funcionam sem nova busca', async ({ page }) => {
    await mockApi(page, { phaseEveryPolls: 0 });
    await page.goto(searchUrl());
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('5 carros encontrados', { timeout: 15_000 });

    // no desktop os filtros ficam sempre visíveis (barra lateral)
    await expect(page.getByRole('button', { name: /Filtros/ })).toBeHidden();
    await page.getByLabel('Categoria').selectOption('SUV');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 carros encontrados (5 no total)');

    await page.getByRole('button', { name: 'Limpar filtros' }).click();
    await page.getByRole('button', { name: 'Foco', exact: true }).click();
    await expect(page.getByRole('article')).toHaveCount(2);
    await page.getByRole('button', { name: 'Foco', exact: true }).click();

    await page.getByLabel('Preço máx. (R$/dia)').fill('96');
    await expect(page.getByRole('article')).toHaveCount(2); // Unidas 95,06 e Movida 91,92

    await page.getByLabel('Preço máx. (R$/dia)').fill('');
    await page.getByLabel('Ordenar por').selectOption('price-desc');
    await expect(page.getByRole('article').first()).toContainText('Chevrolet Spin');
  });

  test('busca inválida na URL mostra explicação, não quebra', async ({ page }) => {
    await mockApi(page);
    await page.goto('/search?location=Guarulhos&startDate=2020-01-01&endDate=2020-01-05');
    await expect(page.getByRole('heading', { name: 'Busca inválida' })).toBeVisible();
    await expect(page.getByText('hoje ou futura')).toBeVisible();
  });

  test('histórico de preço: gráfico com variação, e aviso quando ainda há pouco histórico', async ({ page }) => {
    await mockApi(page, { phaseEveryPolls: 0 });
    await page.goto(searchUrl());
    await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Ver histórico de preço de Fiat Mobi', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('img', { name: /Preço de .*110,00.* a .*100,57/ })).toBeVisible();
    await expect(dialog).toContainText('-8.6%');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Ver histórico de preço de VW T-Cross' }).click();
    await expect(page.getByRole('dialog')).toContainText('Ainda não há histórico suficiente');
  });
});

test.describe('conta', () => {
  test('favoritar exige login e volta para a busca depois de entrar', async ({ page }) => {
    await mockApi(page, { phaseEveryPolls: 0 });
    await page.goto(searchUrl());
    await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Favoritar Fiat Mobi, Renault Kwid' }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fsearch/);

    await page.getByLabel('E-mail').fill('maria@demo.local');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/search\?location=Guarulhos/); // voltou para onde estava

    const fav = page.getByRole('button', { name: 'Favoritar Fiat Mobi, Renault Kwid' });
    await fav.click();
    await expect(page.getByRole('button', { name: 'Remover Fiat Mobi, Renault Kwid dos favoritos' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('link', { name: 'Meu painel' }).click();
    await expect(page.getByRole('tab', { name: /Favoritos \(1\)/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('article')).toHaveCount(1);
  });

  test('login com senha errada mostra o erro do servidor; validação local de campos', async ({ page }) => {
    await mockApi(page);
    await page.goto('/login');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Informe um e-mail válido')).toBeVisible();
    await expect(page.getByText('Informe a senha')).toBeVisible();

    await page.getByLabel('E-mail').fill('maria@demo.local');
    await page.getByLabel('Senha').fill('senha-errada-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Credenciais inválidas' })).toBeVisible();
  });

  test('cadastro: senha fraca é recusada pelo servidor; cadastro válido cai no painel pedindo confirmar o e-mail', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    await page.getByLabel('Nome').fill('Maria Demo');
    await page.getByLabel('E-mail').fill('maria@demo.local');
    await page.getByLabel('Senha').fill('password1');
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'muito comum' })).toBeVisible();

    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Confirme seu e-mail para receber os avisos')).toBeVisible();
    await page.getByRole('button', { name: 'Reenviar link' }).click();
    await expect(page.getByText('Enviamos um novo link de confirmação.')).toBeVisible();
  });

  test('painel protegido: visitante vai para o login; sair volta ao início', async ({ page }) => {
    await mockApi(page);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);

    await page.getByLabel('E-mail').fill('maria@demo.local');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Olá, Maria' })).toBeVisible();

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('recuperar senha: pedido genérico, e link inválido/válido na redefinição', async ({ page }) => {
    await mockApi(page);
    await page.goto('/forgot-password');
    await page.getByLabel('E-mail').fill('qualquer@email.com');
    await page.getByRole('button', { name: 'Enviar link' }).click();
    await expect(page.getByText('Se existir uma conta com esse e-mail')).toBeVisible();

    await page.goto('/reset-password?token=bad-token-bad-token-bad');
    await page.getByLabel('Nova senha', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirmar nova senha').fill('outra-coisa-123');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page.getByText('As senhas não coincidem')).toBeVisible();

    await page.getByLabel('Confirmar nova senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page.getByText('Link inválido ou expirado')).toBeVisible();

    await page.goto('/reset-password?token=good-token-good-token-good');
    await page.getByLabel('Nova senha', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirmar nova senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page.getByText('Senha alterada!')).toBeVisible();

    await page.goto('/verify-email?token=qualquer-token-de-confirmacao');
    await expect(page.getByText('E-mail confirmado!')).toBeVisible();
    await page.goto('/reset-password');
    await expect(page.getByRole('heading', { name: 'Link inválido' })).toBeVisible();
  });
});

test.describe('alertas', () => {
  test('criar a partir da busca (com as datas), ver no painel e remover', async ({ page }) => {
    const api = await mockApi(page, { loggedIn: true, phaseEveryPolls: 0 });
    await page.goto(searchUrl());
    await expect(page.getByRole('article')).toHaveCount(5, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Alerta de preço' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Local')).toHaveValue('Guarulhos');
    await dialog.getByLabel('Preço alvo (R$ por dia)').fill('90');
    await dialog.getByLabel('Categoria (opcional)').selectOption('ECONOMICO');
    await expect(dialog.getByLabel(/Monitorar só estas datas/)).toBeChecked();
    await dialog.getByRole('button', { name: 'Criar alerta' }).click();
    await expect(page.getByText('Alerta criado! Avisaremos quando o preço cair.')).toBeVisible();
    expect(api.alertBodies).toEqual([{ location: 'Guarulhos', targetPrice: 90, carCategory: 'ECONOMICO', startDate: future(14), endDate: future(17) }]);

    await page.getByRole('link', { name: 'Meu painel' }).click();
    await page.getByRole('tab', { name: /Alertas/ }).click();
    await expect(page.getByText('Guarulhos · até R$ 90,00/dia')).toBeVisible();
    await page.getByRole('button', { name: 'Remover alerta de Guarulhos' }).click();
    await expect(page.getByText('Nenhum alerta criado')).toBeVisible();
  });

  test('alerta sem datas usa a janela padrão', async ({ page }) => {
    const api = await mockApi(page, { loggedIn: true });
    await page.goto('/dashboard');
    await page.getByRole('tab', { name: /Alertas/ }).click();
    await page.getByRole('button', { name: 'Novo alerta' }).click();
    await page.getByLabel('Local').fill('Recife');
    await page.getByLabel('Preço alvo (R$ por dia)').fill('120,50');
    await page.getByRole('button', { name: 'Criar alerta' }).click();
    await expect(page.getByText(/janela padrão/)).toBeVisible();
    expect(api.alertBodies).toEqual([{ location: 'Recife', targetPrice: 120.5 }]);
  });
});

test('status: mostra o resultado do canário por locadora', async ({ page }) => {
  await mockApi(page);
  await page.goto('/status');
  await expect(page.getByRole('heading', { name: 'Status das locadoras' })).toBeVisible();
  await expect(page.getByText('Há locadora com problema')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Foco' }).locator('..').locator('..')).toContainText('não devolveu nenhuma oferta');
  await expect(page.getByRole('heading', { name: 'Localiza' }).locator('..').locator('..')).toContainText('R$ 94,24');
});

test('sem a API no ar, as telas explicam o problema em vez de quebrar', async ({ page }) => {
  await page.route('http://localhost:4000/**', (r) => r.abort());
  await page.goto('/status');
  await expect(page.getByRole('alert')).toContainText('Não foi possível conectar ao servidor');
});

test.describe('robustez', () => {
  test('visitante não gera nenhum erro no console (checagem de sessão responde 200)', async ({ page }) => {
    await mockApi(page);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    for (const path of ['/', '/login', '/status', '/termos', '/privacidade']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
    expect(errors).toEqual([]);
  });

  test('termos e privacidade existem (sem link morto no rodapé)', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'Termos de Uso' }).click();
    await expect(page.getByRole('heading', { name: 'Termos de Uso' })).toBeVisible();
    await page.goto('/');
    await page.getByRole('link', { name: 'Privacidade' }).click();
    await expect(page.getByRole('heading', { name: 'Privacidade' })).toBeVisible();
    await expect(page.getByText('apagamos seus dados pessoais')).toBeVisible();
  });

  test('rota inexistente mostra a 404 com caminho de volta', async ({ page }) => {
    await mockApi(page);
    await page.goto('/isso-nao-existe');
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await expect(page).toHaveTitle(/Página não encontrada/);
    await page.getByRole('link', { name: /Voltar para o início/ }).click();
    await expect(page).toHaveURL('/');
  });

  test('busca que não sai da fila avisa (worker parado) depois de 15 s', async ({ page }) => {
    await page.clock.install();
    await mockApi(page, { stuckPending: true });
    const firstPoll = page.waitForResponse((r) => r.url().includes('/api/searches/s1'));
    await page.goto(searchUrl());
    await firstPoll; // o aviso só conta o tempo depois que a página soube que a busca está PENDING
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consultando locadoras…');
    await expect(page.getByText('A busca ainda não começou')).toBeHidden();
    await page.waitForTimeout(300);
    await page.clock.fastForward(16_000);
    await expect(page.getByText('A busca ainda não começou')).toBeVisible();
    await expect(page.getByText('npm run dev:worker')).toBeVisible();
  });

  test('caso o servidor caia no meio da busca, a tela explica e oferece tentar de novo', async ({ page }) => {
    await page.route('http://localhost:4000/**', (r) => r.request().method() === 'OPTIONS'
      ? r.fulfill({ status: 204, headers: { 'access-control-allow-origin': 'http://localhost:5173', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS' } })
      : r.abort());
    await page.goto(searchUrl());
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível conectar ao servidor' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  });
});

void OFFERS;
