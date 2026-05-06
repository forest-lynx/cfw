# Telegram Bot Proxy — Cloudflare Worker

> Oбратный прокси для Telegram Bot API на границе сети Cloudflare.

Cloudflare Worker, выступающий в роли безопасного reverse proxy для Telegram Bot API. Выполняет валидацию запросов по IP и домену, после чего проксирует их к API Telegram с фильтрацией, лимитами и структурированным логированием.

## Возможности

- **Обратный прокси** к Telegram Bot API (`api.telegram.org`)
- **Фильтрация по IP** с поддержкой CIDR (`ALLOWED_IPS`)
- **Фильтрация по доменам** (`ALLOWED_DOMAINS`)
- **Прозрачное проксирование** — сохраняет коды статуса, заголовки и тело ответа
- **Настройка через переменные окружения** в `wrangler.toml`
- **Структурированные JSON-логи** для Cloudflare Logpush
- **Потоковая передача** для соблюдения лимитов CPU Workers
- **Поддержка окружений** — staging и production

## Технологический стек

- **Язык:** TypeScript
- **Среда выполнения:** Cloudflare Workers
- **Фреймворк:** Native `fetch` API
- **Инструменты:** Wrangler CLI
- **Тестирование:** vitest + `@cloudflare/vitest-pool-workers`

## Быстрый старт

### Требования

- [Node.js](https://nodejs.org/) (v18+)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/)
- [Аккаунт Cloudflare](https://dash.cloudflare.com/) с включенными Workers

### Установка и запуск

```bash
# Установка зависимостей
npm install

# Запуск локального dev-сервера (http://localhost:8787)
npm run dev
```

### npm-скрипты

| Команда | Описание |
|---------|----------|
| `npm run dev` | Запуск локального сервера разработки |
| `npm run deploy` | Деплой на Cloudflare Workers |
| `npm run login` | Авторизация через Wrangler |
| `npm run whoami` | Проверка текущего аккаунта Cloudflare |
| `npm run build` | Компиляция TypeScript |
| `npm run type-check` | Проверка типов TypeScript |
| `npm test` | Запуск тестов |
| `npm run test:watch` | Тесты в режиме watch |

## Конфигурация

Все настройки передаются через переменные окружения в `wrangler.toml`.

```toml
name                 = "tg-bot"
main                 = "src/index.ts"
compatibility_date   = "2026-05-06"
compatibility_flags  = ["nodejs_compat"]

[build]
minify = true

[vars]
TELEGRAM_API_BASE = "https://api.telegram.org"
ALLOWED_IPS       = "127.0.0.1/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16"
ALLOWED_DOMAINS   = "api.telegram.org"
LOG_LEVEL         = "INFO"
MAX_BODY_SIZE     = "10485760"
PROXY_TIMEOUT_MS  = "10000"
```

### Переменные окружения

| Переменная | Описание | По умолчанию |
|----------|-------------|---------|
| `TELEGRAM_API_BASE` | Целевой URL Telegram API | `https://api.telegram.org` |
| `ALLOWED_IPS` | Список разрешенных IP/CIDR через запятую | `127.0.0.1/8,...` |
| `ALLOWED_DOMAINS` | Список разрешенных доменов через запятую | `api.telegram.org` |
| `LOG_LEVEL` | Уровень логирования: `DEBUG`, `INFO`, `WARN` | `INFO` |
| `MAX_BODY_SIZE` | Максимальный размер тела запроса (байты) | `10485760` (10 МБ) |
| `PROXY_TIMEOUT_MS` | Таймаут запроса к бэкенду (мс) | `10000` (10 с) |

## Деплой и интеграция

### Чек-лист перед развертыванием

- [ ] `wrangler.toml` настроен с корректным `compatibility_date` и флагами
- [ ] Переменные окружения соответствуют целевому окружению
- [ ] `npm run type-check` и `npm run build` проходят успешно
- [ ] Wrangler аутентифицирован: `npm run login` или токен `CLOUDFLARE_API_TOKEN`

### Пошаговое развертывание

```bash
# 1. Установка и проверка
npm install
npm run type-check && npm run build

# 2. Авторизация в Cloudflare
npm run login

# 3. Локальное тестирование (опционально)
npm run dev
# В другом терминале:
curl -v http://localhost:8787/bot<TOKEN>/getMe \
  -H "CF-Connecting-IP: 127.0.0.1" -H "Host: api.telegram.org"

# 4. Деплой
npm run deploy
```

### Проверка работы после деплоя

```bash
# Разрешенный IP + домен
curl -v https://<worker-url>/bot<TOKEN>/getMe \
  -H "CF-Connecting-IP: 127.0.0.1" -H "Host: api.telegram.org"

# Заблокированный IP (ожидается 403)
curl -s -o /dev/null -w "%{http_code}" https://<worker-url>/ \
  -H "CF-Connecting-IP: 1.2.3.4" -H "Host: api.telegram.org"

# POST с телом
curl -s https://<worker-url>/bot<TOKEN>/sendMessage \
  -X POST -H "CF-Connecting-IP: 127.0.0.1" \
  -H "Host: api.telegram.org" \
  -H "Content-Type: application/json" \
  -d '{"chat_id":123,"text":"test"}'
```

### Поддерживаемые методы

- `GET` — получение информации
- `POST` — отправка данных
- `PUT` — обновление данных
- `PATCH` — частичное обновление
- `DELETE` — удаление

### Коды ответов

| Код | Описание | Причина |
|-----|----------|---------|
| `200` | OK | Успешный запрос к Telegram API |
| `403` | Forbidden | IP или домен не в списке разрешенных |
| `413` | Payload Too Large | Превышен лимит размера тела |
| `502` | Bad Gateway | Ошибка соединения с Telegram API |
| `504` | Gateway Timeout | Таймаут запроса к Telegram API |
| `500` | Internal Server Error | Внутренняя ошибка worker'а |

### Примеры использования

```bash
# Получение информации о боте
curl https://<worker-url>/bot<TOKEN>/getMe \
  -H "CF-Connecting-IP: 127.0.0.1" \
  -H "Host: api.telegram.org"

# Отправка сообщения
curl -X POST https://<worker-url>/bot<TOKEN>/sendMessage \
  -H "CF-Connecting-IP: 127.0.0.1" \
  -H "Host: api.telegram.org" \
  -H "Content-Type: application/json" \
  -d '{"chat_id":123456,"text":"Hello!"}'

# Отправка файла
curl -X POST https://<worker-url>/bot<TOKEN>/sendDocument \
  -H "CF-Connecting-IP: 127.0.0.1" \
  -H "Host: api.telegram.org" \
  -F "chat_id=123456" \
  -F "document=@/path/to/file.pdf"
```
## Логирование

Лгирование в режиме работы воркера в данной конфигруации не реализовано, можно включить через Dashboard Cloudflare Worker, с последующим обновлением конфигурационных файлов пакета.

## Безопасность

### Защита от подмены IP

Используется только заголовок `CF-Connecting-IP`. `X-Forwarded-For` игнорируется.

### Ограничения

| Параметр | Значение | Реализация |
|----------|----------|-------------|
| Максимальный размер тела | 10 МБ (настраивается) | Проверка `Content-Length` → `413` |
| Таймаут прокси | 10 секунд (настраивается) | `AbortSignal.timeout(10000)` → `504` |
| Лимит CPU | 10 мс (free) / 50 мс (paid) | Стриминг через `duplex: 'half'` |

### Рекомендации Cloudflare

Включите в Dashboard → Ваш домен → Security:
- **WAF** — защита от веб-атак
- **Rate Limiting** — ограничение запросов с одного IP
- **Bot Management** — фильтрация ботов
- **DDoS Protection** — встроенная защита

## Устранение неполадок

| Проблема | Причина | Решение |
|----------|---------|---------|
| 403 Forbidden | IP/домен не в списке | Проверьте `ALLOWED_IPS`, `ALLOWED_DOMAINS` |
| 500 Internal Error | Ошибка конфигурации | Проверьте логи Dashboard, `npm run type-check` |
| File size too large | Bundle > лимита | `npm run build && du -sh dist/`, включите minify |
| Логи не появляются | LOG_LEVEL высокий | Установите `LOG_LEVEL = "DEBUG"` |

## Лицензия

[MIT](LICENSE)
