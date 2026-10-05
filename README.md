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

## Front (demonstração)

```bash
docker compose up -d && npm run dev      # Postgres + Redis, depois API, worker e front (http://localhost:5173)
npm run e2e -w web                        # e2e (Playwright) com a API simulada: rápido e sem depender das locadoras
E2E_LIVE=1 npm run e2e -w web -- live     # fluxo real: cadastro → busca em Guarulhos → favoritar (stack completa no ar)
npx playwright install chromium           # uma vez, para o e2e
```

- **Busca**: resultados chegam à medida que cada locadora responde (etiqueta de progresso por locadora), com comparativo
  "menor preço por locadora", filtros e ordenação no cliente, preço por diária e total do período, valor pré-pago (Foco)
  e histórico de preço por oferta. Valores estimados ficam ocultos por padrão (há um seletor nos filtros).
- **Conta**: sessão por cookie `httpOnly` (o front não guarda credencial no navegador). Telas de entrar, cadastro,
  recuperar/redefinir senha, confirmar e-mail e painel (favoritos, alertas com datas, trocar senha, excluir conta).
  Sem servidor de e-mail, os links de confirmação/redefinição aparecem no **log do worker** (`npm run dev:worker`).
- **Status** (`/status`): resultado do canário por locadora.
- **Acessibilidade**: os e2e rodam o axe (WCAG 2.1 AA) em todas as telas principais; labels associados, foco gerenciado
  nos diálogos, `aria-live` no progresso da busca e contraste de texto verificado.
- **macOS**: o lockfile original só tinha os binários nativos do Linux (Vite/Rolldown, Lightning CSS, Tailwind); os de
  macOS estão declarados como `optionalDependencies` do front para o Vite subir em qualquer Mac.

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

## Autenticação e segurança

- **Sessões opacas no banco**: login cria um token aleatório (só o hash SHA-256 fica salvo), entregue em cookie `httpOnly` + `SameSite=Lax` (`Secure` em produção) e, por compatibilidade com o front atual, também no corpo (`token`) para uso como `Authorization: Bearer`. Logout e troca/redefinição de senha **revogam sessões de verdade**; validade de 30 dias com renovação deslizante.
- **Senhas**: `scrypt` (sem o limite de 72 bytes do bcrypt); contas antigas em bcrypt entram normalmente e são migradas no primeiro login. Política: 8–128 caracteres, sem senhas comuns, repetitivas ou que contenham o e-mail.
- **Contra força bruta/abuso**: rate limit por IP + e-mail no login (10/15 min), no cadastro (5/h), nos pedidos de e-mail e na API toda; login de e-mail inexistente gasta o mesmo tempo de um real e a recuperação de senha responde sempre igual (não revela quais e-mails existem).
- **CSRF**: `SameSite=Lax` + checagem de `Origin` em requisições que mudam estado e trazem o cookie.
- **E-mail** (Resend): confirmação de e-mail, redefinição de senha (link de 1 h, uso único) e alertas. Sem `RESEND_API_KEY` o e-mail só vai para o log (com os links, útil em desenvolvimento); em produção a chave é obrigatória. **Alertas só são enviados para e-mails confirmados.**
- **Alertas**: cidade, preço alvo, categoria e, opcionalmente, o período da viagem (sem datas, monitora uma janela padrão a partir de +14 dias). Só cotações reais disparam; o aviso não se repete a cada execução (reenvia se o preço cair 5% ou como lembrete após 7 dias). Alertas de viagens que já começaram são encerrados.
- **Conta**: `DELETE /api/auth/me` (com a senha) apaga a conta e tudo que depende dela (LGPD).
- O ambiente é validado no boot (`apps/api/src/config.ts`): faltou variável ou valor inseguro em produção, o processo não sobe e diz o que corrigir.

| Rota | Descrição |
|---|---|
| `POST /api/auth/register` · `login` · `logout` | cadastro, entrada e saída |
| `GET /api/auth/me` · `DELETE /api/auth/me` | dados da conta · exclusão da conta |
| `POST /api/auth/verify-email` · `resend-verification` | confirmação de e-mail |
| `POST /api/auth/forgot-password` · `reset-password` | recuperação de senha |
| `POST /api/auth/change-password` | troca de senha (mantém só a sessão atual) |

## Canário (saúde dos scrapers)

Sites de locadoras mudam sem aviso, e um scraper quebrado costuma falhar em silêncio (devolve pouco, lixo ou só a frota
estimada). O canário faz uma busca real por locadora numa rota fixa (padrão: Guarulhos, retirada em +21 dias, 3 dias) e
reprova quando: não há cotação real, há menos de 3 ofertas reais, algum preço sai de R$ 20–3.000, os preços são todos
iguais, todas as ofertas caem na mesma categoria ou falta o nome do modelo.

```bash
npm run canary -w api      # roda agora; imprime um resumo e sai com código 1 se alguma locadora falhou
```

O worker também o roda a cada 6 h, grava o resultado (`CanaryRun`), registra erro no log (e no Sentry, se houver DSN) e
expõe `GET /api/status/providers`: última verificação por locadora e taxa de sucesso em 7 dias. A rota pode ser trocada
com `CANARY_LOCATION`.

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
