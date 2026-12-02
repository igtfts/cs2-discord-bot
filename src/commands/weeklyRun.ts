import {MessageFlags, PermissionFlagsBits, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'
import {runWeeklyAwards} from '../jobs/weeklyAwards.js'

export const weeklyRun: Command = {
  data: new SlashCommandBuilder()
    .setName('weekly-run')
    .setDescription('Подвести итоги недели прямо сейчас (для админов)')
    .addBooleanOption(o =>
      o
        .setName('preview')
        .setDescription('Только показать мне, как будет выглядеть пост: роли не выдавать, в канал не писать'),
    )
    // Видна только тем, у кого есть право «Управлять сервером»
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const preview = interaction.options.getBoolean('preview') ?? false
    await interaction.deferReply({flags: MessageFlags.Ephemeral})

    const {report, message} = await runWeeklyAwards(interaction.client, {preview})
    await interaction.editReply({content: report, allowedMentions: {parse: []}})

    // В режиме предпросмотра показываем сам пост только вызвавшему, без пингов
    if (preview && message) {
      await interaction.followUp({...message, allowedMentions: {parse: []}, flags: MessageFlags.Ephemeral})
    }
  },
}
