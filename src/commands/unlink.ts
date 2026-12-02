import {MessageFlags, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'
import {deleteLink} from '../db/links.js'

export const unlink: Command = {
  data: new SlashCommandBuilder()
    .setName('unlink')
    .setDescription('Отвязать Steam и удалить свои данные из бота'),

  async execute(interaction) {
    const removed = deleteLink(interaction.user.id)
    await interaction.reply({
      content: removed
        ? '✅ Привязка удалена. Вы больше не участвуете в статистике. Вернуться можно через `/link`.'
        : 'ℹ️ У вас и так нет привязанного Steam.',
      flags: MessageFlags.Ephemeral,
    })
  },
}
