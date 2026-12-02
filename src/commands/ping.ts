import {MessageFlags, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'

export const ping: Command = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Проверить, что бот жив, и узнать задержку'),

  async execute(interaction) {
    // Ephemeral: ответ видит только тот, кто вызвал команду, чат не засоряется
    await interaction.reply({
      content: `🏓 Понг! Задержка до Discord: ${interaction.client.ws.ping} мс`,
      flags: MessageFlags.Ephemeral,
    })
  },
}
