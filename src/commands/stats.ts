import {EmbedBuilder, MessageFlags, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'
import {getLinkByDiscordId} from '../db/links.js'
import {getMatches, getProfile, LeetifyError, leetifyProfileUrl} from '../services/leetify.js'
import {matchesInLastDays, prettyMap, summarize} from '../services/weeklyStats.js'
import {withLeetifyBranding} from '../services/leetifyBranding.js'

const DAYS = 7

export const stats: Command = {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Статистика CS2 за последние 7 дней')
    .addUserOption(o => o.setName('player').setDescription('Чью статистику показать (по умолчанию вашу)')),

  async execute(interaction) {
    const target = interaction.options.getUser('player') ?? interaction.user
    const isSelf = target.id === interaction.user.id

    const link = getLinkByDiscordId(target.id)
    if (!link) {
      await interaction.reply({
        content: isSelf
          ? 'ℹ️ Сначала привяжите Steam: `/link steam:<ссылка на профиль>`'
          : `ℹ️ ${target.displayName} ещё не привязал Steam.`,
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply()

    try {
      const [profile, matches] = await Promise.all([getProfile(link.steam64Id), getMatches(link.steam64Id)])
      if (!profile || !matches) {
        await interaction.editReply('⚠️ Leetify не отдаёт данные этого профиля. Возможно, аккаунт на Leetify удалён или скрыт.')
        return
      }

      const s = summarize(matchesInLastDays(matches, DAYS), link.steam64Id)
      const profileUrl = leetifyProfileUrl(link.steam64Id)

      const embed = new EmbedBuilder()
        .setColor(0xf84982)
        .setTitle(`📊 ${target.displayName}: CS2 за ${DAYS} дней`)
        .setThumbnail(target.displayAvatarURL())
        .setTimestamp()

      if (s.matches === 0) {
        embed.setDescription('За последнюю неделю матчей нет. Самое время собраться! 🎮')
      } else {
        embed.addFields(
          {name: 'Матчи', value: `${s.matches} (✅ ${s.wins} / ❌ ${s.losses}${s.draws ? ` / 🤝 ${s.draws}` : ''})`, inline: true},
          {name: 'Винрейт', value: `${Math.round((s.wins / s.matches) * 100)}%`, inline: true},
          {name: 'Убийств за матч', value: s.killsPerMatch.toFixed(1), inline: true},
          {name: 'K/D', value: `${s.kd.toFixed(2)} (${s.kills}/${s.deaths})`, inline: true},
          {name: 'ADR', value: s.adr.toFixed(1), inline: true},
          {name: 'HS%', value: `${Math.round(s.hsPercent)}%`, inline: true},
          {name: 'Эйсы', value: String(s.aces), inline: true},
        )
        if (s.topMap) {
          embed.addFields({name: 'Любимая карта недели', value: `${prettyMap(s.topMap.name)} (${s.topMap.count})`, inline: true})
        }
      }

      if (profile.ranks.leetify !== null) {
        embed.addFields({name: 'Leetify Rating', value: String(profile.ranks.leetify), inline: true})
      }
      if (profile.ranks.premier) {
        embed.addFields({name: 'Premier', value: String(profile.ranks.premier), inline: true})
      }

      await interaction.editReply(withLeetifyBranding(embed, profileUrl))
    } catch (error) {
      if (error instanceof LeetifyError) {
        await interaction.editReply(`⚠️ ${error.message}`)
        return
      }
      throw error
    }
  },
}
