import {Client, Events, GatewayIntentBits, MessageFlags} from 'discord.js'
import {config} from './config.js'
import cron from 'node-cron'
import {commandsByName} from './commands/index.js'
import {runWeeklyAwards} from './jobs/weeklyAwards.js'

// Intents: какие события бот получает от Discord. Для слэш-команд хватает Guilds,
// поэтому в Developer Portal не нужно включать «привилегированные» intents.
const client = new Client({intents: [GatewayIntentBits.Guilds]})

client.once(Events.ClientReady, readyClient => {
  console.log(`🤖 Бот ${readyClient.user.tag} запущен и готов к работе`)

  // Еженедельные итоги по расписанию
  if (!cron.validate(config.weeklyCron)) {
    console.error(`❌ Неверное расписание WEEKLY_CRON: ${config.weeklyCron}`)
    return
  }
  cron.schedule(
    config.weeklyCron,
    async () => {
      console.log('⏳ Подвожу итоги недели...')
      try {
        console.log((await runWeeklyAwards(readyClient)).report)
      } catch (error) {
        console.error('Ошибка при подведении итогов недели:', error)
      }
    },
    {timezone: config.timezone, noOverlap: true},
  )
  console.log(`📅 Итоги недели по расписанию «${config.weeklyCron}» (${config.timezone})`)
})

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return

  const command = commandsByName.get(interaction.commandName)
  if (!command) {
    console.warn(`Неизвестная команда: /${interaction.commandName}`)
    return
  }

  try {
    await command.execute(interaction)
  } catch (error) {
    console.error(`Ошибка в команде /${interaction.commandName}:`, error)
    const reply = {content: '⚠️ Что-то пошло не так, попробуйте позже.', flags: MessageFlags.Ephemeral} as const
    if (interaction.replied || interaction.deferred) await interaction.followUp(reply)
    else await interaction.reply(reply)
  }
})

// Корректное завершение по Ctrl+C или при остановке сервиса
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    console.log('👋 Останавливаю бота...')
    void client.destroy().finally(() => process.exit(0))
  })
}

try {
  await client.login(config.token)
} catch (error) {
  console.error('❌ Не удалось подключиться к Discord. Проверьте DISCORD_TOKEN в .env и интернет.', error)
  process.exit(1)
}
