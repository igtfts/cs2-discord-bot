import {MessageFlags, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'
import {resolveSteam64} from '../services/steamId.js'
import {getProfile, leetifyProfileUrl} from '../services/leetify.js'
import {getLinkBySteamId, saveLink} from '../db/links.js'

export const link: Command = {
  data: new SlashCommandBuilder()
    .setName('link')
    .setDescription('Привязать свой Steam, чтобы попасть в статистику CS2')
    .addStringOption(o =>
      o
        .setName('steam')
        .setDescription('Ссылка на профиль Steam или Leetify, либо SteamID64')
        .setRequired(true),
    ),

  async execute(interaction) {
    // Проверка может занять пару секунд, поэтому сначала говорим Discord «думаю...»
    await interaction.deferReply({flags: MessageFlags.Ephemeral})

    const input = interaction.options.getString('steam', true)
    const steam64Id = await resolveSteam64(input)
    if (!steam64Id) {
      await interaction.editReply(
        '❌ Не получилось распознать профиль. Пришлите ссылку вида `https://steamcommunity.com/profiles/7656119...` или `https://steamcommunity.com/id/ваш_ник`.',
      )
      return
    }

    const owner = getLinkBySteamId(steam64Id)
    if (owner && owner.discordId !== interaction.user.id) {
      await interaction.editReply('❌ Этот Steam уже привязан к другому участнику. Если это ошибка, напишите администратору.')
      return
    }

    const profile = await getProfile(steam64Id)
    if (!profile) {
      await interaction.editReply(
        [
          '⚠️ Этого профиля нет на Leetify. Бот берёт статистику оттуда, поэтому нужно один раз зарегистрироваться:',
          '1. Откройте https://leetify.com и нажмите **Sign in with Steam**.',
          '2. Подождите, пока Leetify загрузит ваши матчи (обычно несколько минут).',
          '3. Снова выполните `/link`.',
        ].join('\n'),
      )
      return
    }

    saveLink(interaction.user.id, steam64Id)
    await interaction.editReply(
      [
        `✅ Готово! Привязан профиль **${profile.name}** ([Leetify](${leetifyProfileUrl(steam64Id)})).`,
        '',
        '🔒 Бот хранит только связку «ваш Discord ↔ SteamID». Статистику он берёт из Leetify в момент запроса и не сохраняет.',
        'Посмотреть статистику: `/stats`. Отвязать и удалить данные: `/unlink`.',
      ].join('\n'),
    )
  },
}
