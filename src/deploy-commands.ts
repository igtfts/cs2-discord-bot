import {REST, Routes} from 'discord.js'
import {config} from './config.js'
import {commands} from './commands/index.js'

/**
 * Регистрирует слэш-команды на вашем сервере.
 * Запускать один раз после добавления или изменения команд: npm run deploy-commands
 * Команды для одного сервера (guild) появляются сразу, без ожидания.
 */
const rest = new REST().setToken(config.token)
const body = commands.map(c => c.data.toJSON())

try {
  await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), {body})
  console.log(`✅ Зарегистрировано команд: ${body.length} (${commands.map(c => '/' + c.data.name).join(', ')})`)
} catch (error) {
  console.error('❌ Не удалось зарегистрировать команды:', error)
  process.exit(1)
}
