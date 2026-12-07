# Event Horizon

https://github.com/user-attachments/assets/189ff299-395f-46d4-95ba-51d221944595

Сканер рынков и торговое ядро для Spot/Futures convergence arbitrage: топ-100 монет
из CoinGecko, стаканы через CCXT, браузерный дашборд, журнал сигналов и позиций в SQLite.

В репозитории лежит только код. `node_modules`, `data/`, `config/.env`, `dist/` и `runtime/`
в git не входят и создаются на машине при установке.

## Требования

- Node.js 24 или новее (проверено на 26.13.1).
- pnpm 11.19.0 — версия закреплена в `package.json` (`packageManager`).
- Docker Desktop с Linux containers — только для контейнерного запуска.
- Windows: команды ниже даны для PowerShell.

## Установка из чистого клона

```powershell
git clone https://github.com/mentalghostt/event_horizon.git
cd event_horizon
npx --yes pnpm@11.19.0 install --frozen-lockfile
```

`npx` используется потому, что в проекте нет собственного `node_modules`, а глобального
pnpm может не быть. Если pnpm установлен — `pnpm install --frozen-lockfile`.

`--frozen-lockfile` обязателен: версии зависимостей берутся строго из `pnpm-lock.yaml`.
Установка занимает ~15 секунд при первом запуске.

## Конфигурация

Каталог `config` и файл `.env` в клоне отсутствуют намеренно. Создайте их:

```powershell
New-Item -ItemType Directory -Force config | Out-Null
New-Item -ItemType Item -Force config\.env | Out-Null
```

Файл обязателен: приложение читает его при старте и завершается с `ENOENT`, если файла нет.
Все переменные имеют значения по умолчанию, поэтому пустой файл уже рабочий. Разумный минимум:

```dotenv
ENABLED_EXCHANGES=htx,gate
START_TRADING_MODE=shadow
MAX_TRADING_MODE=paper
AUTO_START_ENTRIES=false
```

- `START_TRADING_MODE` — `shadow` (только сигналы), `paper` (симуляция сделок), `live` (реальные ордера).
- `MAX_TRADING_MODE` — потолок режима; `paper` запрещает переход в `live`.
- API-ключи бирж не нужно писать руками: они сохраняются во вкладке «Настройки» в тот же
  `config/.env` и применяются после перезапуска.
- Прочие параметры: пороги входа/выхода, комиссии, размер ноги, лимит убытка, порт и хост
  дашборда. Полный список с дефолтами — `src/config.ts`.

`config/.env` содержит секреты и в git не попадает (см. `.gitignore`).

## Запуск

### Локально

```powershell
node_modules\.bin\tsx.cmd src\main.ts --web     # то же, что pnpm dev
```

Откройте http://127.0.0.1:3000. Пока подгружаются рынки, показывается страница прогрева.

Другие режимы:

| Команда | Назначение |
|---|---|
| `--web` | дашборд на `WEB_HOST:WEB_PORT` (по умолчанию `127.0.0.1:3000`) |
| `--console` | только консольный дашборд, без HTTP |
| `--once` | один снимок рынков и выход |

### Сборка и запуск скомпилированной версии

```powershell
npx --yes pnpm@11.19.0 build
node dist\main.js
```

`dist/` создаётся только после `build` и в git не хранится.

### Docker

```powershell
docker compose up -d --build
docker compose logs -f bot
docker compose restart bot
docker compose stop bot
```

Дашборд: http://localhost:3000 (порт публикуется только на `127.0.0.1`).

Compose монтирует `./config`, `./data` и `./runtime`; каталоги создаются автоматически
(`create_host_path: true`). Файл `config/.env` нужно создать до первого запуска — иначе
приложение в контейнере завершится с `ENOENT`.

Последовательность первого запуска в Docker:

```powershell
New-Item -ItemType Directory -Force config | Out-Null
New-Item -ItemType Item -Force config\.env | Out-Null
docker compose up -d --build
```

## Проверка работоспособности

| Эндпоинт | Что означает |
|---|---|
| `GET /health`, `/livez` | процесс жив |
| `GET /ready` | инициализация и восстановление состояния завершены (200) |
| `GET /api/market-health` | приходят ли актуальные котировки |
| `GET /api/snapshot` | текущий срез состояния |
| `GET /events` | SSE-поток обновлений дашборда |
| `POST /api/control/*` | управляющие команды UI (same-origin + токен) |

## Что не хранится в git

| Путь | Содержимое |
|---|---|
| `node_modules/` | зависимости, ставятся по lockfile |
| `config/.env` | конфигурация и API-ключи |
| `data/` | SQLite (`event-horizon.db`), кеш рейтинга, журнал `market-health.jsonl` |
| `dist/` | результат `pnpm build` |
| `runtime/` | рабочий каталог контейнера |
| `.ai/` | служебные материалы |

## Обновление

```powershell
git pull
npx --yes pnpm@11.19.0 install --frozen-lockfile
```

Локальный процесс перезапустить вручную, контейнер — `docker compose up -d --build`.
Файлы в `config/` и `data/` обновление не затрагивает.

## Диагностика

**`Error: ENOENT: no such file or directory ... config/.env`** — не создан файл конфигурации,
см. раздел «Конфигурация».

**`pnpm` не найден / `corepack` падает с `EPERM: mkdir ...\corepack`** — используйте
`npx --yes pnpm@11.19.0 ...` (так проверено на этой машине).

**`ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`** — установка запущена в неинтерактивной
консоли: добавьте `--config.confirmModulesPurge=false` или `$env:CI='true'`.

**`Cannot find module 'ccxt'`** — зависимости не установлены либо `node_modules` остался от
старого пути проекта. Удалите каталог и повторите `install`.

**`EADDRINUSE`** — порт занят: задайте `WEB_PORT=3100` и откройте соответствующий адрес.

**Дашборд отвечает 401/403 или управляющие запросы отклоняются** — `PUBLIC_ORIGIN` должен
совпадать с адресом в браузере. При доступе не с localhost нужны `DASHBOARD_AUTH_USER`,
`DASHBOARD_AUTH_PASSWORD` (не короче 20 символов) и HTTPS.

**Сброс состояния** — остановить приложение и удалить `data/event-horizon.db*`; база будет
создана заново при следующем старте. История сделок при этом теряется.

## Безопасность

- Live заблокирован по умолчанию: `MAX_TRADING_MODE=paper`. Переход в `live` возможен только
  правкой конфигурации, не из браузера.
- После каждого запуска `AUTO_START_ENTRIES=false` — новые входы включаются вручную.
- Ключи бирж: без права вывода средств, с IP allowlist. Не публикуйте `config/.env`.
- Дашборд слушает loopback. Публикация наружу требует пароля и HTTPS.
