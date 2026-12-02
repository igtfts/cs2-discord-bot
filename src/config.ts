import dotenv from 'dotenv'

// Загружаем переменные из файла .env в process.env
dotenv.config({quiet: true})

/** Достаёт обязательную переменную окружения или завершает программу с понятной ошибкой. */
function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    console.error(
      `❌ Не задана переменная ${name}. Скопируйте .env.example в .env и заполните её.`,
    )
    process.exit(1)
  }
  return value
}

/** Необязательная переменная: пустая строка считается «не задано». */
function optional(name: string): string | undefined {
  return process.env[name]?.trim() || undefined
}

export const config = {
  token: required('DISCORD_TOKEN'),
  clientId: required('DISCORD_CLIENT_ID'),
  guildId: required('DISCORD_GUILD_ID'),
  /** Ключ Leetify API. Без него API работает, но с более жёсткими лимитами. */
  leetifyApiKey: optional('LEETIFY_API_KEY'),
  /** Путь к файлу базы SQLite. */
  databasePath: optional('DATABASE_PATH') ?? 'data/bot.sqlite',

  // ---- Еженедельные роли: «Снайпер» (лучший) и «Бот Джон» (худший) ----
  /** Канал, куда бот пишет итоги недели. */
  statsChannelId: optional('STATS_CHANNEL_ID'),
  /** Роль лучшему по убийствам за матч. Пусто = номинация выключена. */
  sniperRoleId: optional('SNIPER_ROLE_ID'),
  /** Шуточная роль худшему по убийствам за матч. Пусто = номинация выключена. */
  botJohnRoleId: optional('BOT_JOHN_ROLE_ID'),
  /** Минимум матчей за неделю, чтобы участвовать в номинациях. */
  minMatches: Number(optional('WEEKLY_MIN_MATCHES') ?? optional('SNIPER_MIN_MATCHES') ?? 3),
  /** Когда подводить итоги (формат cron). По умолчанию: понедельник, 12:00. */
  weeklyCron: optional('WEEKLY_CRON') ?? '0 12 * * 1',
  /** Часовой пояс для расписания. */
  timezone: optional('TIMEZONE') ?? 'Europe/Kyiv',
} as const
