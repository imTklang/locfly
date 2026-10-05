# LocFly

Comparador de preços de aluguel de carros no Brasil: consulta **Localiza, Movida, Unidas e Foco** em tempo real, mostra os
resultados à medida que cada locadora responde, guarda o histórico de preços e avisa por e-mail quando uma oferta fica
abaixo do preço alvo. Projeto de demonstração.

## Início rápido

Pré-requisitos: **Node 22** (`.nvmrc`), **Docker** e `make`.

```bash
make setup        # cria os .env, sobe Postgres + Redis, aplica as migrações, gera o Prisma Client
npm run dev       # API (:4000) + worker + front (http://localhost:5173)
```

Na primeira vez, rode também `npx playwright install chromium` se for executar os testes e2e.

### Roteiro da demo (≈ 3 min)

1. Abra http://localhost:5173 e clique no campo **Onde**: aparecem os destinos populares. Digite uma inicial (**g**) e veja as cidades e aeroportos que começam com ela, afinando a cada letra (**guaru…**). Escolha com o mouse ou com ↑ ↓ Enter, mantenha as datas (já vêm preenchidas) e clique em **Procurar**.
2. Veja as etiquetas por locadora (consultando → N ofertas) e os carros chegando aos poucos; o selo **Menor preço** e o
   comparativo por locadora; filtros, ordenação e o **total** do período.
3. Abra o **histórico de preço** de uma oferta (ícone de gráfico). Ele cresce a cada busca repetida.
4. Crie uma conta, **favorite** uma oferta e crie um **alerta de preço** (já vem com as datas da busca).
5. Abra `/status` para ver a saúde de cada locadora (canário).
6. Sem servidor de e-mail, o link de confirmação de e-mail e o de redefinição de senha aparecem no **log do worker**.

A primeira busca depois de iniciar o worker pode levar ~30 s: ele aquece a sessão da Localiza em segundo plano ao subir.
Depois disso, cada busca leva de 5 a 10 s.

## Comandos

```bash
npm run dev            # API + worker + front          npm run dev:api | dev:worker | dev:web (separados)
npm test               # testes unitários de todos os workspaces
npm run typecheck      # tsc --noEmit em todos os workspaces
npm run build          # build de produção do front
npm run test:int -w api          # integração (precisa de Postgres + Redis no ar)
npm run e2e -w web               # e2e Playwright com a API simulada (rápido, sem depender das locadoras)
E2E_LIVE=1 npm run e2e -w web -- live   # e2e real: cadastro → busca em Guarulhos → favoritar (stack no ar)
npm run canary -w api            # busca real por locadora; código 1 se alguma falhar
npm run locations:build -w @locfly/scrapers   # refaz o catálogo de cidades/aeroportos do autocomplete (usa os sites reais, ~2 min)

make up | down | logs | ps       # Docker (Postgres + Redis)
make db-reset                    # APAGA os dados locais e recria o banco do zero
make db-deploy                   # aplica migrações pendentes     make db-migrate  # cria uma nova (interativo)
make db-studio                   # Prisma Studio
```

Testar um scraper isolado: `cd packages/scrapers && npm run test:localiza` (ou `test:movida`, `test:unidas`, `test:foco`).

## Arquitetura

```
 navegador ──▶ front (React, Vite)
                  │  cookie httpOnly
                  ▼
              API (Express 5) ──────▶ PostgreSQL   (buscas, ofertas, usuários, alertas, canário)
                  │ enfileira          ▲
                  ▼                    │ grava cada locadora assim que termina
               Redis (BullMQ) ──▶ worker ──▶ scrapers (HTTP direto ou browser só p/ anti-bot)
                                   │ alertas · e-mails · canário · limpeza
```

```
apps/api         API Express + worker BullMQ        apps/web       front React
packages/database  Prisma (schema + migrações)       packages/scrapers  uma pasta por locadora
packages/shared    tipos compartilhados
```

| Camada | Tecnologia |
|---|---|
| Front | React 19, Vite 8, Tailwind 4, shadcn/ui, TanStack Query, Zustand, Zod |
| API | Express 5, Zod, Prisma 7, BullMQ, Pino, Sentry (opcional) |
| Scrapers | HTTP direto (Unidas, Foco); browser (CloakBrowser/Playwright) só para passar pelo anti-bot (Movida, Localiza); Cheerio, Zod |
| Dados | PostgreSQL 17, Redis 7 |
| Qualidade | Vitest, Playwright + axe (WCAG 2.1 AA), `tsc` strict, ESLint |

## Locadoras

| Locadora | Como é consultada | Observações |
|---|---|---|
| Localiza | Sessão do browser aquecida (passa pelo anti-bot) + `fetch` de dentro da página em `Agencias/localidade` e `Cotacoes` | ~1 s por busca com a sessão aquecida; `price` soma a taxa de serviço de 15% |
| Movida | Browser só para passar pelo Cloudflare; `POST /reserva/info` + `GET` de dentro da página; parse com Cheerio | ~5 s por busca; `price` soma a taxa de aluguel de 15% que o site omite |
| Unidas | HTTP direto na API interna (`apikey` pública obtida da home) | ~1–2 s por busca |
| Foco | HTTP direto: `/api/depots` + `__NEXT_DATA__` de `/veiculos` | ~2 s; `price` = tarifa padrão e `prepaidPrice` = desconto de cartão/Pix; só cota retiradas com ~10+ dias de antecedência |

A loja é resolvida dinamicamente pela própria locadora (aceita cidade, nome do aeroporto ou código IATA, como `GRU`).
Cidade sem loja devolve vazio — nunca inventa frota. Toda resposta externa é validada com Zod; se um site mudar, o erro
aparece em vez de dado errado. Cada oferta é `source: 'live'` (cotação real) ou `'estimated'` (referência, oculta por padrão).

## Identidade visual e autocomplete

- **Visual**: papel quente, tinta e um único laranja-sinalização (como placa de estrada); `Bricolage Grotesque` nos títulos e
  `Hanken Grotesk` no texto; botões em pílula, cartões com borda fina, sem gradientes, brilhos nem vidro. Os tokens ficam em
  `apps/web/src/index.css` (`@theme`) e os componentes de base (`btn-*`, `field`, `card`, `chip`) usam só eles. A logo e a
  ilustração da home são SVG próprios (`Logo.tsx`, `RouteIllustration.tsx`). Uma única barra de rolagem: a da janela.
- **Autocomplete de destino** (`CityCombobox`, padrão ARIA *combobox*): a lista aparece ao focar o campo (destinos populares)
  e, a partir da inicial, mostra cidades e aeroportos que **começam** com o que foi digitado (sem acento, sem caixa), com a
  parte digitada em negrito, o estado e quantas locadoras atendem o lugar. Aeroportos entram na busca pelo código IATA.
- **Catálogo** (`packages/shared/src/locations.json`): 200+ cidades e 70+ aeroportos levantados nas listas de lojas das
  quatro locadoras (letras a–z e cada cidade encontrada). A busca roda no navegador, sem rede. Refaça com
  `npm run locations:build -w @locfly/scrapers` quando quiser atualizar.

## API

Busca assíncrona: a API responde na hora e o worker grava as ofertas de cada locadora assim que ela termina.

| Rota | Descrição |
|---|---|
| `POST /api/searches` | `{ location, startDate, endDate }` → `202 { id, status, reused }`. Buscas iguais são reaproveitadas (em andamento, ou concluídas com cotação real nos últimos 30 min). |
| `GET /api/searches/:id` | Estado, status por locadora e ofertas já disponíveis. Filtros: `category`, `provider`, `maxPrice`, `includeEstimated`. |
| `GET /api/history` | Série de preço de uma oferta: `offerKey`, `location`, opcional `startDate`/`endDate`, `days`. |
| `GET/POST/DELETE /api/bookmarks` · `/api/alerts` | Favoritos e alertas do usuário. |
| `GET /api/status/providers` | Saúde de cada locadora segundo o canário. |
| `POST /api/auth/register` · `login` · `logout` | Cadastro, entrada e saída. |
| `GET /api/auth/session` | Sempre 200: `{ user }` ou `{ user: null }` (o front usa ao carregar). `GET /api/auth/me` exige login. |
| `POST /api/auth/verify-email` · `resend-verification` · `forgot-password` · `reset-password` · `change-password` | Confirmação de e-mail e senha. |
| `DELETE /api/auth/me` | Exclui a conta e tudo que depende dela (pede a senha). |

Cada oferta capturada vira um `OfferSnapshot`: é a base do histórico de preços, dos favoritos e dos alertas. Buscas com
mais de 60 dias são removidas diariamente, preservando as que têm ofertas favoritadas.

## Segurança

- **Sessão**: token aleatório guardado só como hash no banco, em cookie `httpOnly` + `SameSite=Lax` (o front não guarda
  credencial no navegador). O token também vem no corpo do login/cadastro e aceita `Authorization: Bearer`, para scripts e
  testes. Logout e troca/redefinição de senha revogam sessões de verdade; validade de 30 dias com renovação deslizante.
- **Senhas**: `scrypt` (hashes bcrypt antigos entram e migram no primeiro login); 8–128 caracteres, sem senhas comuns,
  repetitivas ou que contenham o e-mail.
- **Abuso**: rate limit por IP + e-mail no login (10/15 min), cadastro (5/h), pedidos de e-mail e na API toda; login e
  recuperação de senha não revelam se um e-mail existe; `Origin` verificado em requisições com cookie; corpo limitado a 100 KB.
- **E-mail** (Resend): confirmação, redefinição (link de 1 h, uso único) e alertas — **só para e-mails confirmados**. Sem
  `RESEND_API_KEY`, o e-mail vai para o log do worker.
- **Alertas**: cidade, preço alvo, categoria e período opcional (sem datas, monitora uma janela a partir de +14 dias).
  Só cotações reais disparam; não repete a cada execução (reenvia se o preço cair 5% ou como lembrete após 7 dias).
- O ambiente é validado no boot (`apps/api/src/config.ts`): variável faltando ou valor inseguro e o processo não sobe.

## Canário

Sites de locadoras mudam sem aviso e um scraper quebrado costuma falhar em silêncio. O canário faz uma busca real por
locadora (padrão: Guarulhos, +21 dias, 3 dias) e reprova quando: não há cotação real, há menos de 3 ofertas reais, algum
preço sai de R$ 20–3.000, todos os preços são iguais, todas as ofertas caem na mesma categoria ou falta o modelo.
O worker o roda a cada 6 h; o resultado fica em `/status` e em `GET /api/status/providers`. Rota alterável com `CANARY_LOCATION`.

## Testes

| Suíte | O que cobre | Comando |
|---|---|---|
| Unitários | scrapers com respostas reais gravadas (fixtures), resolução de loja, Zod, chaves, alertas, canário, e-mail, senha, front (filtros, datas) | `npm test` |
| Integração | API real com Postgres/Redis: cookies, sessões, CSRF, rate limit, recuperação de senha, single-flight, alertas, exclusão de conta | `npm run test:int -w api` |
| e2e | Playwright com API simulada: busca progressiva, filtros, favoritos, alertas, conta, 404, servidor fora do ar, fila parada; **axe** em todas as telas | `npm run e2e -w web` |
| e2e real | cadastro → busca real → favoritar, contra a stack inteira | `E2E_LIVE=1 npm run e2e -w web -- live` |

O CI (`.github/workflows/ci.yml`) roda typecheck, build do front, lint, testes unitários e de integração.

## Variáveis de ambiente

`make setup` copia os `.env.example` (`apps/api`, `apps/web`, `packages/database`). Os padrões servem para desenvolvimento local.

| Variável | Padrão | Para quê |
|---|---|---|
| `DATABASE_URL` | Postgres do `docker-compose` (porta 5433) | banco (obrigatória) |
| `REDIS_URL` | `redis://localhost:6379` | filas e rate limit |
| `CORS_ORIGIN` / `APP_URL` | `http://localhost:5173` | origens permitidas e links dos e-mails |
| `RESEND_API_KEY` / `EMAIL_FROM` | — | e-mail real (sem a chave, só log) |
| `SENTRY_DSN` | — | erros no Sentry (opcional) |
| `SEARCH_TTL_MINUTES` · `SEARCH_CONCURRENCY` · `SEARCH_RATE_LIMIT_PER_MIN` | 30 · 2 · 20 | comportamento da busca |
| `CANARY_LOCATION` · `PREWARM` | Guarulhos · ligado | canário e pré-aquecimento (`PREWARM=false` desliga) |
| `UNIDAS_API_KEY` | obtida sozinha | fixa a `apikey` pública da Unidas |
| `VITE_API_URL` (front) | `http://localhost:4000` | endereço da API |

## Solução de problemas

- **A busca fica "Consultando…" e avisa que não começou** — o worker não está rodando (`npm run dev:worker`, ou `npm run dev`).
- **`make setup`/`npm run dev` não conecta ao banco** — o Docker precisa estar aberto; veja `make ps`. Porta ocupada: Postgres usa 5433, Redis 6379, API 4000, front 5173.
- **Primeira busca lenta (~30 s)** — é o aquecimento da Localiza; fica rápido depois. Rodar `npm run canary -w api` também aquece.
- **Uma locadora aparece "sem cotação"** — esperado se ela não atende a cidade (a Foco não opera em Brasília nem Manaus) ou, no caso da Foco, se a retirada for em menos de ~10 dias. `/status` mostra se algum scraper quebrou.
- **Vite não sobe no Mac** (`Cannot find native binding`) — o lockfile original só tinha binários do Linux; os de macOS estão declarados como `optionalDependencies` do front. Rode `npm ci` de novo.
- **Começar do zero** — `make db-reset` apaga os dados locais e recria o banco.
