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

export const config = {
  token: required('DISCORD_TOKEN'),
  clientId: required('DISCORD_CLIENT_ID'),
  guildId: required('DISCORD_GUILD_ID'),
} as const
