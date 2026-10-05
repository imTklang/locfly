.PHONY: setup up down logs ps db-reset db-migrate db-deploy db-studio demo

# Primeira vez numa máquina: cria os .env, sobe Postgres + Redis, aplica as migrações e gera o Prisma Client.
setup:
	@cp -n apps/api/.env.example apps/api/.env || true
	@cp -n apps/web/.env.example apps/web/.env || true
	@cp -n packages/database/.env.example packages/database/.env || true
	npm ci
	$(MAKE) up
	@$(MAKE) wait-db
	npm run db:deploy
	npm run db:generate
	@echo ""
	@echo "Pronto. Rode: npm run dev   (front em http://localhost:5173)"

up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f

ps:
	docker compose ps

wait-db:
	@echo "Aguardando PostgreSQL ficar pronto..."
	@until docker compose exec -T postgres pg_isready -U locfly_user -d locfly_db > /dev/null 2>&1; do sleep 1; done

# Apaga TODOS os dados locais e recria o banco do zero.
db-reset:
	docker compose down -v
	docker compose up -d
	@$(MAKE) wait-db
	npm run db:deploy

# Aplica as migrações pendentes (não interativo).
db-deploy:
	npm run db:deploy

# Cria uma nova migração a partir de mudanças no schema (interativo — rode num terminal).
db-migrate:
	npm run db:migrate

db-studio:
	npm run db:studio
