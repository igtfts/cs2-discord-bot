import {EmbedBuilder, type Client, type Guild, type GuildMember} from 'discord.js'
import {config} from '../config.js'
import {getAllLinks} from '../db/links.js'
import {getCurrentHolder, saveAward} from '../db/awards.js'
import {getMatches, leetifyProfileUrl} from '../services/leetify.js'
import {matchesInLastDays, summarize, type PeriodStats} from '../services/weeklyStats.js'
import {withLeetifyBranding} from '../services/leetifyBranding.js'

const DAYS = 7

interface Candidate {
  discordId: string
  steam64Id: string
  stats: PeriodStats
}

let running = false

/**
 * Подводит итоги недели: лидер по убийствам получает роль «Снайпер»,
 * у прошлого владельца роль снимается, в канал уходит поздравление.
 * Возвращает короткий отчёт для админа.
 */
export async function runSniperOfWeek(client: Client): Promise<string> {
  if (!config.sniperRoleId || !config.statsChannelId) {
    return '⚠️ Номинация выключена: заполните SNIPER_ROLE_ID и STATS_CHANNEL_ID в .env.'
  }
  if (running) return '⏳ Итоги уже подводятся, подождите.'
  running = true
  try {
    return await run(client, config.sniperRoleId, config.statsChannelId)
  } finally {
    running = false
  }
}

async function run(client: Client, roleId: string, channelId: string): Promise<string> {
  const guild = await client.guilds.fetch(config.guildId)
  const role = await guild.roles.fetch(roleId)
  if (!role) return '❌ Роль из SNIPER_ROLE_ID не найдена на сервере.'
  if (!role.editable) {
    return '❌ Бот не может выдавать эту роль. Дайте боту право «Управлять ролями» и поднимите роль бота выше роли «Снайпер».'
  }

  // 1. Собираем статистику всех привязанных участников (по очереди, чтобы не упереться в лимиты Leetify)
  const candidates: Candidate[] = []
  for (const link of getAllLinks()) {
    try {
      const matches = await getMatches(link.steam64Id)
      if (!matches) continue
      const stats = summarize(matchesInLastDays(matches, DAYS), link.steam64Id)
      if (stats.matches >= config.sniperMinMatches) candidates.push({discordId: link.discordId, steam64Id: link.steam64Id, stats})
    } catch (error) {
      console.error(`Не удалось получить матчи ${link.steam64Id}:`, error)
    }
  }

  // 2. Сортируем по среднему числу убийств за матч; при равенстве по K/D
  candidates.sort((a, b) => b.stats.killsPerMatch - a.stats.killsPerMatch || b.stats.kd - a.stats.kd)

  // 3. Победитель: первый из списка, кто ещё состоит на сервере
  let winner: {candidate: Candidate; member: GuildMember} | undefined
  const ranked: {candidate: Candidate; member: GuildMember}[] = []
  for (const candidate of candidates) {
    const member = await fetchMember(guild, candidate.discordId)
    if (!member) continue
    ranked.push({candidate, member})
    winner ??= {candidate, member}
  }

  if (!winner) {
    console.log('🎯 Снайпер недели: нет участников с нужным числом матчей, роль остаётся у прежнего владельца')
    return `ℹ️ За неделю ни у кого нет ${config.sniperMinMatches}+ матчей. Роль осталась у прежнего владельца.`
  }

  // 4. Передаём роль
  const previousId = getCurrentHolder('sniper')
  const sameWinner = previousId === winner.member.id
  if (previousId && !sameWinner) {
    const previous = await fetchMember(guild, previousId)
    await previous?.roles.remove(role, 'Снайпер недели: роль передана новому лидеру')
  }
  // На случай, если роль кто-то выдал вручную: снимаем у всех, кого видим в кеше
  for (const member of role.members.values()) {
    if (member.id !== winner.member.id) await member.roles.remove(role, 'Снайпер недели: новый лидер')
  }
  if (!winner.member.roles.cache.has(role.id)) {
    await winner.member.roles.add(role, 'Снайпер недели: больше всех убийств за матч за 7 дней')
  }
  saveAward('sniper', winner.member.id)

  // 5. Поздравление
  const channel = await client.channels.fetch(channelId)
  if (!channel?.isSendable()) return '❌ Канал из STATS_CHANNEL_ID не найден или бот не может в нём писать.'

  const s = winner.candidate.stats
  const medals = ['🥇', '🥈', '🥉']
  const top = ranked
    .slice(0, 3)
    .map(({candidate, member}, i) => `${medals[i]} ${member} — **${candidate.stats.killsPerMatch.toFixed(1)}** убийств за матч (${candidate.stats.matches} матч., K/D ${candidate.stats.kd.toFixed(2)})`)
    .join('\n')

  const embed = new EmbedBuilder()
    .setColor(role.color || 0xf84982)
    .setTitle('🎯 Снайпер недели')
    .setThumbnail(winner.member.displayAvatarURL())
    .setDescription(
      [
        `Поздравляем ${winner.member}! ${sameWinner ? 'Роль остаётся у тебя ещё на неделю 💪' : `Ты получаешь роль ${role}.`}`,
        `За 7 дней: в среднем **${s.killsPerMatch.toFixed(1)}** убийств за матч (${s.kills} за ${s.matches} матч.), K/D ${s.kd.toFixed(2)}, ADR ${s.adr.toFixed(1)}.`,
        '',
        `**Топ недели** (убийств за матч, от ${config.sniperMinMatches} матчей)`,
        top,
      ].join('\n'),
    )
    .setTimestamp()

  await channel.send({
    content: `🎉 ${winner.member}`,
    ...withLeetifyBranding(embed, leetifyProfileUrl(winner.candidate.steam64Id)),
    // Пингуем только победителя, роли и остальных участников не трогаем
    allowedMentions: {users: [winner.member.id]},
  })

  return `✅ Снайпер недели: ${winner.member.displayName} (${s.killsPerMatch.toFixed(1)} убийств за матч). Участвовали: ${ranked.length}.`
}

async function fetchMember(guild: Guild, discordId: string): Promise<GuildMember | null> {
  try {
    return await guild.members.fetch(discordId)
  } catch {
    return null // участник покинул сервер
  }
}
