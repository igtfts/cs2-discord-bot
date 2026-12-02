# CS2 Discord Bot

Discord-бот для сервера друзей. Цель: собирать статистику CS2 участников и публиковать еженедельные рейтинги и номинации.

**Сейчас (шаг 1):** рабочий каркас бота с одной командой `/ping`. На нём дальше будем наращивать статистику.

Стек: TypeScript, [discord.js](https://discord.js.org) v14, Node.js 22+.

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

> ⚠️ Токен вставляйте **только** в файл `.env` на своём компьютере. Не присылайте его в чаты и не коммитьте. Если токен всё же утёк, сразу нажмите **Reset Token** в Developer Portal.

## 4. Запустить

1. Зарегистрировать слэш-команды на сервере (нужно один раз и потом после каждого добавления/изменения команд):
   ```bash
   npm run deploy-commands
   ```
   Ожидаемый вывод: `✅ Зарегистрировано команд: 1 (/ping)`
2. Запустить бота в режиме разработки (перезапускается сам при изменении кода):
   ```bash
   npm run dev
   ```
   Ожидаемый вывод: `🤖 Бот CS2 Stats#1234 запущен и готов к работе`
3. В Discord на своём сервере наберите `/ping`. Бот ответит «🏓 Понг!» с задержкой. Ответ видите только вы.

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
│   └── ping.ts          # команда /ping
├── services/
│   └── steamService.ts  # черновик запросов к Steam API (пока не подключён)
└── types/index.ts       # типы для Steam API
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
