#!/bin/bash
# Сборка и запуск приложения.
# Запуск из корня проекта: bash deploy/scripts/deploy.sh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="deploy/.env"
COMPOSE_FILE="deploy/docker-compose.prod.yml"

if [ ! -f "$ENV_FILE" ]; then
  echo "Файл $ENV_FILE не найден."
  echo "Скопируйте шаблон: cp deploy/.env.example deploy/.env"
  exit 1
fi

echo "==> Версия кода: $(git log -1 --oneline)"

if [ "${CHECK_UI:-}" = "1" ]; then
  echo "==> Чеклист кнопок и разделов (${UI_CHECK_URL:-http://127.0.0.1:3000})"
  npx tsx scripts/check-ui-checklist.ts
else
  echo "==> Чеклист интерфейса на этой машине не запускается: сайт новой версии ещё не собран."
  echo "    Его прогоняют до выкладки, пока эта версия открыта: npm run check:ui"
fi

BUILD_ARGS=()
if [ "${FORCE_REBUILD:-}" = "1" ]; then
  echo "==> Принудительная пересборка (FORCE_REBUILD=1)..."
  echo "    npm ci может занять 5–20 мин на VPS — это нормально при медленном доступе к registry.npmjs.org"
  BUILD_ARGS+=(--no-cache)
fi

echo "==> Сборка и запуск контейнеров..."
if ! docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build "${BUILD_ARGS[@]}" app; then
  echo ""
  echo "Сборка не удалась. Частая причина на Timeweb: binaries.prisma.sh (TLS) при prisma generate."
  echo "Повторите: bash deploy/scripts/deploy.sh"
  echo "Если TELEGRAM_PROXY_URL задан в deploy/.env, сборка ходит за движком Prisma через этот прокси."
  exit 1
fi
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --force-recreate app

echo ""
echo "==> Статус:"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" ps

if docker exec auto-crm-app sh -c 'grep -rq skipSaveRef /app/.next 2>/dev/null'; then
  echo ""
  echo "OK: образ содержит актуальный фронтенд (deal-expenses)."
else
  echo ""
  echo "ВНИМАНИЕ: в образе не найден код расходов. Запустите: bash deploy/scripts/deploy.sh"
  echo "          (FORCE_REBUILD=1 — только если менялись Dockerfile или package-lock.json)"
fi

echo ""
echo "Логи приложения: docker logs -f auto-crm-app"
echo "После первого запуска с RUN_SEED=true смените пароль admin и установите RUN_SEED=false"
