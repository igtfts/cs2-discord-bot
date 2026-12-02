import {MessageFlags, PermissionFlagsBits, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'
import {runSniperOfWeek} from '../jobs/sniperOfWeek.js'

export const weeklyRun: Command = {
  data: new SlashCommandBuilder()
    .setName('weekly-run')
    .setDescription('Подвести итоги недели прямо сейчас (для админов)')
    // Видна только тем, у кого есть право «Управлять сервером»
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    await interaction.deferReply({flags: MessageFlags.Ephemeral})
    const report = await runSniperOfWeek(interaction.client)
    await interaction.editReply(report)
  },
}
