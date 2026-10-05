# LocFly

Plataforma de busca e comparação de preços de aluguel de veículos no Brasil.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, Vite, TailwindCSS 4, shadcn/ui, Zustand, TanStack Query, Zod |
| Backend | Express 5, TypeScript, Zod, Prisma ORM, BullMQ, Pino |
| Scrapers | Playwright + stealth, Crawlee (HttpCrawler), Pino |
| Banco | PostgreSQL 17, Redis 7 |
| Tooling | Node 22 (`.nvmrc`), tsx, Vitest, workspaces `@locfly/*` |
| Monitoramento | Pino (Sentry planejado) |

## Comandos

```bash
# Infraestrutura
docker compose up -d          # Sobe PostgreSQL + Redis

# Desenvolvimento
npm run dev:api               # API em http://localhost:4000 (só enfileira buscas)
npm run dev:worker            # Worker: roda scrapers/browsers, alertas e e-mails
npm run dev:web               # Frontend em http://localhost:5173

# Qualidade
npm test                      # Vitest em todos os workspaces
npm run typecheck             # tsc --noEmit em todos os workspaces

# Banco de dados
npm run db:migrate            # Roda migrações Prisma
npm run db:studio             # Abre Prisma Studio
npm run db:generate           # Gera Prisma Client
npm run test:int -w api       # Testes de integração (precisa de Postgres + Redis no ar)

# Scrapers
cd packages/scrapers
npm run test:localiza         # Testa scraper Localiza
npm run test:movida           # Testa scraper Movida
npm run test:unidas           # Testa scraper Unidas
npm run test:foco             # Testa scraper Foco
npm run test:all              # Testa todos os scrapers
```

## Estrutura

```
apps/
  api/        # Express backend (porta 4000)
  web/        # React frontend (porta 5173)
packages/
  database/   # Prisma schema + migrations
  scrapers/   # Scrapers Playwright por locadora
  shared/     # Tipos TypeScript compartilhados
```

## Preferências de código

- TypeScript strict em todos os módulos (`"strict": true`)
- Zod para validação de entrada e saída (forms, API responses)
- Sem `any` implícito
- Sem `console.log` em produção — usar Pino (`logger.info`, `logger.error`)
- Componentes React funcionais, sem classes
- shadcn/ui como base de UI; customizar via `className`, não sobrescrever os componentes
- Erros de scraper nunca silenciados em produção — logar e enviar para Sentry

## Locadoras integradas (MVP)

| Locadora | Estratégia | Status |
|---|---|---|
| Localiza | Sessão aquecida no browser (passa pelo anti-bot) + `fetch` de dentro da página em `Agencias/localidade` e `Cotacoes` | Cotação real por cidade/data (~1s após a 1ª busca, que leva ~30s); `price` soma a taxa de serviço (15%); fallback estimado se falhar |
| Movida | Browser só p/ passar pelo Cloudflare; `POST /reserva/info` + `GET` de dentro da página, parse com cheerio | Cotação real por cidade/data (~5s); `price` já soma a taxa de aluguel de 15% que o site omite; fallback estimado se falhar |
| Unidas | HTTP direto na API interna (`apikey` obtida da home) | Cotação real por cidade/data; fallback estimado se falhar |
| Foco | HTTP direto: `/api/depots` (loja) + `__NEXT_DATA__` de `/veiculos` | Cotação real por cidade/data (`price` padrão + `prepaidPrice`); fallback estimado se falhar |

## Busca (API)

A busca é assíncrona: a API responde na hora e o **worker** (processo separado) roda os scrapers, gravando as ofertas de
cada locadora assim que ela termina.

| Rota | Descrição |
|---|---|
| `POST /api/searches` | `{ location, startDate, endDate }` → `202 { id, status, reused }`. Buscas equivalentes (mesma cidade e datas) são reaproveitadas: em andamento, ou concluídas com cotação real nos últimos 30 min. |
| `GET /api/searches/:id` | Estado + status por locadora + ofertas já disponíveis. Filtros: `category`, `provider`, `maxPrice`, `includeEstimated`. |
| `GET /api/history` | Série histórica de preço de uma oferta: `offerKey`, `location`, opcional `startDate`/`endDate`, `days`. |
| `GET /api/search` | **Legada** (usada pelo front atual): síncrona, devolve `{ results }`. Sem parâmetros, devolve as últimas ofertas conhecidas. |
| `POST/DELETE /api/bookmarks/:offerId` | Favoritos apontam para ofertas (snapshots) que o usuário salvou. |

- Ofertas `estimated` ficam de fora por padrão (`includeEstimated=true` as inclui).
- Cada oferta capturada vira um `OfferSnapshot`; é a base do histórico de preços e dos alertas.
- Alertas só consideram cotações reais e olham uma janela de 7 dias a partir de +14 dias (algumas locadoras não cotam retiradas muito próximas).
- Buscas com mais de 60 dias são removidas diariamente, preservando as que têm ofertas favoritadas.

## Qualidade dos dados

Toda oferta tem `source: 'live' | 'estimated'`. `live` é cotação real do site da locadora; `estimated` é frota de
referência ou preço inferido e **não deve ser apresentada como cotação**. O resultado por locadora também traz
`status` (`ok` / `degraded` / `failed`) via `runScrapers()`. A API só cacheia buscas que tiveram ao menos uma oferta `live`.

## Variáveis de ambiente

Copie os arquivos `.env.example` antes de iniciar:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp packages/database/.env.example packages/database/.env
```
