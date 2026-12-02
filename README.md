# CS2 Discord Bot

Discord-бот для сервера друзей. Цель: собирать статистику CS2 участников и публиковать еженедельные рейтинги и номинации.

**Сейчас умеет:**

| Команда | Что делает |
|---|---|
| `/link steam:<ссылка>` | Привязать свой Steam (ссылка на профиль Steam/Leetify или SteamID64) |
| `/stats [player]` | Статистика CS2 за 7 дней: матчи, винрейт, K/D, ADR, HS%, эйсы, любимая карта |
| `/unlink` | Отвязать Steam и удалить свои данные |
| `/ping` | Проверить, что бот жив |

Статистика берётся из [Leetify](https://leetify.com) (данные матчмейкинга, Premier, Wingman).

Стек: TypeScript, [discord.js](https://discord.js.org) v14, SQLite ([better-sqlite3](https://github.com/WiseLibs/better-sqlite3)), Node.js 22+.

## Как это работает и что хранится

- Участник один раз регистрируется на leetify.com (вход через Steam) и выполняет `/link`.
- В базе SQLite бот хранит **только** связку «Discord ID ↔ SteamID64» и дату привязки.
- Матчи бот **не хранит**: он запрашивает их у Leetify в момент команды и держит в памяти не дольше часа. Так требуют [правила Leetify](https://leetify.com/blog/leetify-api-developer-guidelines/) (кеш до 8 часов, без архивов).
- `/unlink` полностью удаляет запись участника.

### Ограничения Leetify API

- Данные есть только у игроков, **зарегистрированных на leetify.com** (с января 2026).
- API отдаёт последние 100 матчей игрока: на недельную статистику хватает с запасом.
- Клатчей и убийств с AWP в API нет.
- В сообщениях с данными Leetify обязательны подпись «Data Provided by Leetify» с логотипом и ссылка «View on Leetify». Бот добавляет их сам.

---

## Словарик

| Термин | Что это простыми словами |
|---|---|
| **Приложение (Application)** | «Карточка» бота в Discord Developer Portal. Там лежат его имя, аватар, токен |
| **Токен** | Пароль бота. Кто знает токен, тот управляет ботом. Никому не показывать, не коммитить |
| **Слэш-команда** | Команда, которая начинается с `/` и подсказывается в поле ввода Discord, например `/ping` |
| **Guild** | Так в API Discord называется сервер |
| **Intents** | Какие события бот хочет получать (сообщения, участники и т. д.). Нам пока нужен только минимальный `Guilds` |
| **`.env`** | Локальный файл с секретами (токен, ID). В git не попадает |

---

## 1. Что установить

1. **Node.js 22 или новее** (LTS-версия): https://nodejs.org. Проверка в терминале:
   ```bash
   node -v   # должно быть v22.x или выше
   ```
2. **Git** (на macOS уже есть, проверка: `git --version`).

## 2. Создать бота в Discord Developer Portal

1. Откройте https://discord.com/developers/applications и нажмите **New Application**. Название, например, `CS2 Stats`.
2. На вкладке **General Information** скопируйте **Application ID**. Это `DISCORD_CLIENT_ID`.
3. Вкладка **Bot**:
   - нажмите **Reset Token** → **Copy**. Это `DISCORD_TOKEN`. Discord покажет его один раз; если потеряете, просто сбросьте ещё раз;
   - **Privileged Gateway Intents** (Presence, Server Members, Message Content) включать **не нужно**;
   - **Public Bot** можно выключить, чтобы бота не мог добавить кто-то посторонний.
4. Вкладка **Installation**:
   - в **Installation Contexts** оставьте только **Guild Install**;
   - в **Install Link** выберите **Discord Provided Link**;
   - в **Default Install Settings → Guild Install** добавьте scopes `applications.commands` и `bot`, а в Permissions: `Send Messages`, `Embed Links`, `View Channels`;
   - нажмите **Save Changes**, скопируйте ссылку из **Install Link**, откройте её в браузере и добавьте бота на свой сервер.
5. Узнайте **ID сервера** (`DISCORD_GUILD_ID`):
   - Discord → **Настройки пользователя → Расширенные → Режим разработчика** (включить);
   - правый клик по иконке сервера → **Копировать ID сервера**.

## 3. Настроить проект

```bash
git clone https://github.com/igtfts/cs2-discord-bot.git
cd cs2-discord-bot
npm install
cp .env.example .env
```

Откройте `.env` в редакторе (VS Code / WebStorm) и вставьте три значения из шага 2:

```env
DISCORD_TOKEN=...
DISCORD_CLIENT_ID=...
DISCORD_GUILD_ID=...
```

**Ключ Leetify (желательно):**

1. Войдите на https://leetify.com через Steam.
2. Откройте https://leetify.com/app/developer и создайте ключ.
3. Вставьте его в `.env` в строку `LEETIFY_API_KEY=`.

Без ключа бот тоже работает, но Leetify строже ограничивает число запросов.

**Логотип Leetify (обязателен по их правилам):**

1. Откройте официальную папку с логотипами: https://drive.google.com/drive/folders/1FkJf6iseD3AOFtnOhyGkRp1fea_gKima
2. Скачайте вариант «Data Provided by Leetify» в PNG (квадратный значок подходит лучше всего).
3. Сохраните как `assets/leetify-logo.png`. Не меняйте логотип: правила запрещают его редактировать.

Без файла бот работает, но подпись будет без значка.

> ⚠️ Токен вставляйте **только** в файл `.env` на своём компьютере. Не присылайте его в чаты и не коммитьте. Если токен всё же утёк, сразу нажмите **Reset Token** в Developer Portal.

## 4. Запустить

1. Зарегистрировать слэш-команды на сервере (нужно один раз и потом после каждого добавления/изменения команд):
   ```bash
   npm run deploy-commands
   ```
   Ожидаемый вывод: `✅ Зарегистрировано команд: 4 (/ping, /link, /unlink, /stats)`
2. Запустить бота в режиме разработки (перезапускается сам при изменении кода):
   ```bash
   npm run dev
   ```
   Ожидаемый вывод: `🤖 Бот CS2 Stats#1234 запущен и готов к работе`
3. В Discord на своём сервере наберите `/ping`. Бот ответит «🏓 Понг!» с задержкой. Ответ видите только вы.
4. Выполните `/link steam:<ссылка на ваш профиль Steam>`, затем `/stats`.

Остановить бота: `Ctrl + C`.

### Как запускать «по-боевому» (на сервере/VPS)

```bash
npm run build   # компилирует TypeScript в JavaScript в папку dist/
npm start       # запускает dist/index.js
```

## Команды npm

| Команда | Что делает |
|---|---|
| `npm run dev` | Запуск из исходников с автоперезапуском |
| `npm run deploy-commands` | Регистрирует слэш-команды на сервере |
| `npm run typecheck` | Проверка типов без сборки |
| `npm run build` | Сборка в `dist/` |
| `npm start` | Запуск собранного бота |

## Структура проекта

```
src/
├── index.ts             # точка входа: подключение к Discord, обработка команд
├── config.ts            # чтение переменных из .env
├── deploy-commands.ts   # регистрация слэш-команд
├── commands/
│   ├── index.ts         # список всех команд
│   ├── types.ts         # общий тип команды
│   ├── ping.ts          # /ping
│   ├── link.ts          # /link
│   ├── unlink.ts        # /unlink
│   └── stats.ts         # /stats
├── db/
│   ├── index.ts         # подключение к SQLite и создание таблиц
│   └── links.ts         # привязки Discord ↔ Steam
└── services/
    ├── leetify.ts         # запросы к Leetify API с кешем
    ├── leetifyBranding.ts # подпись и логотип Leetify в сообщениях
    ├── steamId.ts         # ссылка на профиль → SteamID64
    └── weeklyStats.ts     # подсчёт статистики за период
assets/leetify-logo.png  # логотип Leetify (скачать самостоятельно)
data/bot.sqlite          # база (создаётся сама, в git не попадает)
```

Как добавить новую команду: создать файл в `src/commands/` по образцу `ping.ts`, добавить её в список в `src/commands/index.ts`, выполнить `npm run deploy-commands`.

## Частые проблемы

| Симптом | Причина и решение |
|---|---|
| `❌ Не задана переменная ...` | Нет файла `.env` или в нём пустое значение. Выполните `cp .env.example .env` и заполните |
| `TokenInvalid` / `An invalid token was provided` | Неверный токен. Сбросьте его в Developer Portal → Bot и вставьте заново |
| `Missing Access` при `deploy-commands` | Бот не добавлен на сервер с этим ID или неверный `DISCORD_GUILD_ID` |
| `/ping` не видна в Discord | Не запускали `npm run deploy-commands`, либо перезапустите Discord (`Ctrl+R`) |
| «Приложение не отвечает» на `/ping` | Бот не запущен (`npm run dev`) |
| `/link` пишет «Этого профиля нет на Leetify» | Участник не зарегистрирован на leetify.com. Нужно войти туда через Steam и подождать загрузки матчей |
| `/link` не распознаёт ссылку | Профиль Steam закрыт или опечатка. Пришлите ссылку вида `steamcommunity.com/profiles/7656119...` |
| `/stats` показывает 0 матчей | Leetify ещё не подтянул свежие игры или за 7 дней игр не было. Проверьте профиль на leetify.com |
| Ошибка сборки `better-sqlite3` при `npm install` | Нужны инструменты сборки: на macOS `xcode-select --install`, на Ubuntu `sudo apt install build-essential python3` |

## Текст для участников (можно закрепить в канале)

> 📊 На сервере есть бот статистики CS2.
> 1. Зайдите на https://leetify.com и войдите через Steam (один раз).
> 2. В любом канале напишите `/link` и вставьте ссылку на свой профиль Steam.
> 3. Смотрите свою статистику за неделю: `/stats`.
>
> Бот хранит только связку «Discord ↔ Steam», матчи не сохраняет. Удалить себя: `/unlink`.
