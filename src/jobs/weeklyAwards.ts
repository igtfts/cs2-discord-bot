import {EmbedBuilder, type Client, type Guild, type GuildMember, type Role} from 'discord.js'
import {config} from '../config.js'
import {getAllLinks} from '../db/links.js'
import {getCurrentHolder, saveAward, type AwardName} from '../db/awards.js'
import {getMatches, leetifyProfileUrl} from '../services/leetify.js'
import {matchesInLastDays, summarize, type PeriodStats} from '../services/weeklyStats.js'
import {withLeetifyBranding} from '../services/leetifyBranding.js'

const DAYS = 7

interface Player {
  member: GuildMember
  steam64Id: string
  stats: PeriodStats
}

interface AwardResult {
  award: AwardName
  role: Role
  player: Player
  /** Тот же человек, что и на прошлой неделе */
  kept: boolean
}

let running = false

/**
 * Итоги недели по среднему числу убийств за матч (минимум config.minMatches матчей):
 *  - «Снайпер»: лучший результат;
 *  - «Бот Джон»: худший результат (шуточная роль).
 * Роли передаются каждую неделю, в канал уходит одно сообщение с итогами.
 * Возвращает короткий отчёт для админа.
 */
export async function runWeeklyAwards(client: Client): Promise<string> {
  if (!config.statsChannelId || (!config.sniperRoleId && !config.botJohnRoleId)) {
    return '⚠️ Номинации выключены: заполните STATS_CHANNEL_ID и SNIPER_ROLE_ID и/или BOT_JOHN_ROLE_ID в .env.'
  }
  if (running) return '⏳ Итоги уже подводятся, подождите.'
  running = true
  try {
    return await run(client, config.statsChannelId)
  } finally {
    running = false
  }
}

async function run(client: Client, channelId: string): Promise<string> {
  const guild = await client.guilds.fetch(config.guildId)

  const sniperRole = config.sniperRoleId ? await guild.roles.fetch(config.sniperRoleId) : null
  const botJohnRole = config.botJohnRoleId ? await guild.roles.fetch(config.botJohnRoleId) : null
  for (const [envName, id, role] of [
    ['SNIPER_ROLE_ID', config.sniperRoleId, sniperRole],
    ['BOT_JOHN_ROLE_ID', config.botJohnRoleId, botJohnRole],
  ] as const) {
    if (!id) continue
    if (!role) return `❌ Роль из ${envName} не найдена на сервере.`
    if (!role.editable) {
      return `❌ Бот не может выдавать роль ${role.name}. Дайте боту право «Управлять ролями» и поднимите роль бота выше этой роли.`
    }
  }

  const ranked = await rankPlayers(guild)
  const best = ranked[0]
  const worst = ranked.at(-1)
  if (!best || !worst) {
    return `ℹ️ За неделю ни у кого нет ${config.minMatches}+ матчей. Роли остались у прежних владельцев.`
  }

  const results: AwardResult[] = []
  if (sniperRole) results.push(await giveRole(guild, 'sniper', sniperRole, best))
  // «Бота Джона» даём, только если участников хотя бы двое: иначе лучший был бы и худшим
  if (botJohnRole && ranked.length >= 2) results.push(await giveRole(guild, 'bot_john', botJohnRole, worst))

  const channel = await client.channels.fetch(channelId)
  if (!channel?.isSendable()) return '❌ Канал из STATS_CHANNEL_ID не найден или бот не может в нём писать.'

  const winners = results.map(r => r.player.member)
  await channel.send({
    content: winners.length ? `🏆 Итоги недели! ${winners.join(' ')}` : '🏆 Итоги недели!',
    ...withLeetifyBranding(buildEmbed(ranked, results), leetifyProfileUrl(best.steam64Id)),
    // Пингуем только получивших роли, сами роли и остальных участников не трогаем
    allowedMentions: {users: winners.map(m => m.id)},
  })

  const summary = results.map(r => `${r.role.name}: ${r.player.member.displayName} (${r.player.stats.killsPerMatch.toFixed(1)})`)
  return `✅ Итоги подведены. ${summary.join(', ')}. Участвовали: ${ranked.length}.`
}

/** Участники, которые ещё на сервере и сыграли достаточно матчей, от лучшего к худшему. */
async function rankPlayers(guild: Guild): Promise<Player[]> {
  const players: Player[] = []
  // По очереди, чтобы не упереться в лимиты Leetify
  for (const link of getAllLinks()) {
    try {
      const matches = await getMatches(link.steam64Id)
      if (!matches) continue
      const stats = summarize(matchesInLastDays(matches, DAYS), link.steam64Id)
      if (stats.matches < config.minMatches) continue
      const member = await fetchMember(guild, link.discordId)
      if (member) players.push({member, steam64Id: link.steam64Id, stats})
    } catch (error) {
      console.error(`Не удалось получить матчи ${link.steam64Id}:`, error)
    }
  }
  // Больше убийств за матч выше; при равенстве выше тот, у кого лучше K/D
  return players.sort((a, b) => b.stats.killsPerMatch - a.stats.killsPerMatch || b.stats.kd - a.stats.kd)
}

/** Снимает роль с прошлого владельца и выдаёт новому. */
async function giveRole(guild: Guild, award: AwardName, role: Role, player: Player): Promise<AwardResult> {
  const previousId = getCurrentHolder(award)
  const kept = previousId === player.member.id

  if (previousId && !kept) {
    const previous = await fetchMember(guild, previousId)
    await previous?.roles.remove(role, `${role.name}: роль передана новому владельцу`)
  }
  // На случай, если роль кто-то выдал вручную: снимаем у всех, кого видим в кеше
  for (const member of role.members.values()) {
    if (member.id !== player.member.id) await member.roles.remove(role, `${role.name}: новый владелец`)
  }
  if (!player.member.roles.cache.has(role.id)) {
    await player.member.roles.add(role, `${role.name}: итоги недели`)
  }
  saveAward(award, player.member.id)
  return {award, role, player, kept}
}

const fmt = (s: PeriodStats) =>
  `**${s.killsPerMatch.toFixed(1)}** убийств за матч (${s.matches} матч., K/D ${s.kd.toFixed(2)})`

/** Шуточные подписи для «Бота Джона»: по-доброму, без издевательств. */
const BOT_JOHN_LINES = [
  'Бот Джон передаёт привет и напоминает: разминка на aim_botz ещё никому не вредила 🤖',
  'Эту неделю противники запомнят как самую спокойную в своей жизни 😇',
  'Главное не фраги, а атмосфера. Но фраги тоже неплохо 😉',
  'Говорят, Бот Джон просто приберегает силы на следующую неделю 💤',
  'Мир, дружба, раскидки. На следующей неделе отыграешься 💪',
]

function buildEmbed(ranked: Player[], results: AwardResult[]): EmbedBuilder {
  const lines: string[] = []

  for (const r of results) {
    if (r.award === 'sniper') {
      lines.push(
        `🎯 **Снайпер недели: ${r.player.member}**`,
        r.kept ? 'Роль остаётся у тебя ещё на неделю 💪' : `Получаешь роль ${r.role}. Поздравляем!`,
        fmt(r.player.stats),
        '',
      )
    } else {
      const joke = BOT_JOHN_LINES[Math.floor(Math.random() * BOT_JOHN_LINES.length)]
      lines.push(
        `🤖 **Бот Джон недели: ${r.player.member}**`,
        r.kept ? 'Бот Джон остаётся на второй срок 😅' : `Роль ${r.role} переходит к тебе.`,
        fmt(r.player.stats),
        `_${joke}_`,
        '',
      )
    }
  }

  const medals = ['🥇', '🥈', '🥉']
  lines.push(
    `**Таблица недели** (убийств за матч, от ${config.minMatches} матчей)`,
    ...ranked.map((p, i) => `${medals[i] ?? `${i + 1}.`} ${p.member} — ${fmt(p.stats)}`),
  )

  const sniper = results.find(r => r.award === 'sniper')
  return new EmbedBuilder()
    .setColor(sniper?.role.color || 0xf84982)
    .setTitle('🏆 Итоги недели CS2')
    .setDescription(lines.join('\n').slice(0, 4096))
    .setTimestamp()
}

async function fetchMember(guild: Guild, discordId: string): Promise<GuildMember | null> {
  try {
    return await guild.members.fetch(discordId)
  } catch {
    return null // участник покинул сервер
  }
}
