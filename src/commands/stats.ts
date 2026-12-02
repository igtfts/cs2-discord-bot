import {EmbedBuilder, MessageFlags, SlashCommandBuilder} from 'discord.js'
import type {Command} from './types.js'
import {config} from '../config.js'
import {getLinkByDiscordId} from '../db/links.js'
import {getCurrentHolder} from '../db/awards.js'
import {getMatches, getProfile, LeetifyError, leetifyProfileUrl, type LeetifyProfile} from '../services/leetify.js'
import {
  matchesInLastDays,
  periodRange,
  prettyMap,
  progressBar,
  summarize,
  type PeriodStats,
} from '../services/weeklyStats.js'
import {withLeetifyBranding} from '../services/leetifyBranding.js'

const DAYS = 7
const GREEN = 0x3ba55d
const RED = 0xed4245
const PINK = 0xf84982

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
      const member = interaction.guild?.members.cache.get(target.id)
      const name = member?.displayName ?? target.displayName

      const embed = new EmbedBuilder()
        .setThumbnail(target.displayAvatarURL({size: 256}))
        .setDescription(buildDescription(name, target.id, s, profile))
        .setTimestamp()

      if (s.matches === 0) {
        embed.setColor(PINK)
      } else {
        embed.setColor(s.wins >= s.losses ? GREEN : RED).addFields(...buildFields(s, profile))
      }

      await interaction.editReply(withLeetifyBranding(embed, leetifyProfileUrl(link.steam64Id)))
    } catch (error) {
      if (error instanceof LeetifyError) {
        await interaction.editReply(`⚠️ ${error.message}`)
        return
      }
      throw error
    }
  },
}

function buildDescription(name: string, discordId: string, s: PeriodStats, profile: LeetifyProfile): string {
  const lines = [`# 📊 ${name}`, `-# CS2 · последние ${DAYS} дней · ${periodRange(DAYS, config.timezone)} · Premier, Competitive, FACEIT`]

  // Действующие награды недели
  const badges = [
    getCurrentHolder('sniper') === discordId ? '🎯 **Действующий Снайпер недели**' : null,
    getCurrentHolder('bot_john') === discordId ? '🤖 **Действующий Бот Джон недели**' : null,
  ].filter((b): b is string => b !== null)
  if (badges.length) lines.push(...badges)

  if (s.matches === 0) {
    lines.push('', '## 💤 Матчей за неделю нет', 'Самое время собраться! 🎮')
    if (profile.ranks.premier) lines.push('', `🏅 **Premier:** ${profile.ranks.premier.toLocaleString('ru-RU')}`)
    return lines.join('\n')
  }

  const winrate = Math.round((s.wins / s.matches) * 100)
  lines.push(
    '',
    `## 🔫 ${s.killsPerMatch.toFixed(1)} убийств за матч`,
    '',
    `**Винрейт ${winrate}%**`,
    progressBar(winrate),
    `-# ✅ Победы: ${s.wins} · ❌ Поражения: ${s.losses}${s.draws ? ` · 🤝 Ничьи: ${s.draws}` : ''}`,
  )
  return lines.join('\n')
}

function buildFields(s: PeriodStats, profile: LeetifyProfile) {
  const fields = [
    {name: '🎮 Матчи', value: `**${s.matches}**`, inline: true},
    {name: '⚔️ K/D', value: `**${s.kd.toFixed(2)}** (${s.kills}/${s.deaths})`, inline: true},
    {name: '💥 ADR', value: `**${s.adr.toFixed(0)}**`, inline: true},
    {name: '🎯 Хедшоты', value: `**${Math.round(s.hsPercent)}%**`, inline: true},
    {name: '🔥 Эйсы', value: `**${s.aces}**`, inline: true},
    {name: '⭐ MVP', value: `**${s.mvps}**`, inline: true},
  ]
  if (s.topMap) {
    fields.push({name: '🗺️ Карта недели', value: `**${prettyMap(s.topMap.name)}** (${s.topMap.count})`, inline: true})
  }
  if (profile.ranks.premier) {
    fields.push({name: '🏅 Premier', value: `**${profile.ranks.premier.toLocaleString('ru-RU')}**`, inline: true})
  }
  if (profile.ranks.leetify !== null) {
    fields.push({name: '📈 Leetify Rating', value: `**${profile.ranks.leetify}**`, inline: true})
  }
  return fields
}
