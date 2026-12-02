import {
  EmbedBuilder,
  type BaseMessageOptions,
  type Client,
  type Guild,
  type GuildMember,
  type Role,
} from 'discord.js'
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

export interface WeeklyAwardsResult {
  /** Короткий отчёт для админа */
  report: string
  /** Сообщение с итогами (в режиме предпросмотра его можно показать админу) */
  message?: BaseMessageOptions
}

let running = false

/**
 * Итоги недели по среднему числу убийств за матч (минимум config.minMatches матчей):
 *  - «Снайпер»: лучший результат;
 *  - «Бот Джон»: худший результат (шуточная роль).
 * Роли передаются каждую неделю, в канал уходит одно сообщение с итогами.
 * preview = true: ничего не меняет и не публикует, только собирает сообщение для просмотра.
 */
export async function runWeeklyAwards(client: Client, {preview = false} = {}): Promise<WeeklyAwardsResult> {
  if (!config.statsChannelId || (!config.sniperRoleId && !config.botJohnRoleId)) {
    return {report: '⚠️ Номинации выключены: заполните STATS_CHANNEL_ID и SNIPER_ROLE_ID и/или BOT_JOHN_ROLE_ID в .env.'}
  }
  if (running) return {report: '⏳ Итоги уже подводятся, подождите.'}
  running = true
  try {
    return await run(client, config.statsChannelId, preview)
  } finally {
    running = false
  }
}

async function run(client: Client, channelId: string, preview: boolean): Promise<WeeklyAwardsResult> {
  const guild = await client.guilds.fetch(config.guildId)

  const sniperRole = config.sniperRoleId ? await guild.roles.fetch(config.sniperRoleId) : null
  const botJohnRole = config.botJohnRoleId ? await guild.roles.fetch(config.botJohnRoleId) : null
  for (const [envName, id, role] of [
    ['SNIPER_ROLE_ID', config.sniperRoleId, sniperRole],
    ['BOT_JOHN_ROLE_ID', config.botJohnRoleId, botJohnRole],
  ] as const) {
    if (!id) continue
    if (!role) return {report: `❌ Роль из ${envName} не найдена на сервере.`}
    if (!role.editable) {
      return {report: `❌ Бот не может выдавать роль ${role.name}. Дайте боту право «Управлять ролями» и поднимите роль бота выше этой роли.`}
    }
  }

  const ranked = await rankPlayers(guild)
  const best = ranked[0]
  const worst = ranked.at(-1)
  if (!best || !worst) {
    return {report: `ℹ️ За неделю ни у кого нет ${config.minMatches}+ матчей. Роли остались у прежних владельцев.`}
  }

  const give = preview ? previewRole : giveRole
  const results: AwardResult[] = []
  if (sniperRole) results.push(await give(guild, 'sniper', sniperRole, best))
  // «Бота Джона» даём, только если участников хотя бы двое: иначе лучший был бы и худшим
  if (botJohnRole && ranked.length >= 2) results.push(await give(guild, 'bot_john', botJohnRole, worst))

  const message = buildMessage(ranked, results, best)
  const summary = results.map(r => `${r.role.name}: ${r.player.member.displayName} (${r.player.stats.killsPerMatch.toFixed(1)})`)

  if (preview) {
    return {report: `👀 Предпросмотр: роли не выданы, в канал ничего не отправлено. ${summary.join(', ')}.`, message}
  }

  const channel = await client.channels.fetch(channelId)
  if (!channel?.isSendable()) return {report: '❌ Канал из STATS_CHANNEL_ID не найден или бот не может в нём писать.'}
  await channel.send(message)

  return {report: `✅ Итоги подведены. ${summary.join(', ')}. Участвовали: ${ranked.length}.`}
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

/** То же, что giveRole, но ничего не меняет. */
async function previewRole(_guild: Guild, award: AwardName, role: Role, player: Player): Promise<AwardResult> {
  return {award, role, player, kept: getCurrentHolder(award) === player.member.id}
}

// ---------- Оформление ----------

const GOLD = 0xf5b301
const GREY = 0x99aab5
const PINK = 0xf84982

/** Шуточные подписи для «Бота Джона»: по-доброму, без издевательств. */
const BOT_JOHN_LINES = [
  'Бот Джон передаёт привет и напоминает: разминка на aim_botz ещё никому не вредила 🤖',
  'Эту неделю противники запомнят как самую спокойную в своей жизни 😇',
  'Главное не фраги, а атмосфера. Но фраги тоже неплохо 😉',
  'Говорят, Бот Джон просто приберегает силы на следующую неделю 💤',
  'Мир, дружба, раскидки. На следующей неделе отыграешься 💪',
]

const SNIPER_LINES = [
  'Каждый выстрел в цель. Противники уже ищут тебя в демках 👀',
  'Прицел откалиброван, рука твёрдая. Так держать! 🔥',
  'Эта неделя была твоей. Удержишь корону? 👑',
]

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)] ?? ''

const dateFmt = new Intl.DateTimeFormat('ru-RU', {day: '2-digit', month: '2-digit', timeZone: config.timezone})

function weekRange(now = new Date()): string {
  const from = new Date(now.getTime() - DAYS * 24 * 60 * 60 * 1000)
  return `${dateFmt.format(from)} – ${dateFmt.format(now)}`
}

/** Крупно: убийства за матч; ниже строкой K/D, ADR, HS%, число матчей */
function statLine(s: PeriodStats): string {
  return [
    `## ${s.killsPerMatch.toFixed(1)} убийств за матч`,
    `**K/D** ${s.kd.toFixed(2)}  •  **ADR** ${s.adr.toFixed(0)}  •  **HS** ${Math.round(s.hsPercent)}%  •  **Матчей** ${s.matches}`,
  ].join('\n')
}

function awardEmbed(r: AwardResult): EmbedBuilder {
  const {member, stats} = r.player
  const embed = new EmbedBuilder().setThumbnail(member.displayAvatarURL({size: 256}))

  if (r.award === 'sniper') {
    return embed.setColor(r.role.color || GOLD).setDescription(
      [
        '# 🎯 Снайпер недели',
        `## ${member}`,
        r.kept ? '**Защитил титул и остаётся Снайпером ещё на неделю!** 💪' : `**Получает роль ${r.role}!** Поздравляем! 🎉`,
        '',
        statLine(stats),
        '',
        `-# ${pick(SNIPER_LINES)}`,
      ].join('\n'),
    )
  }

  return embed.setColor(r.role.color || GREY).setDescription(
    [
      '# 🤖 Бот Джон недели',
      `## ${member}`,
      r.kept ? '**Бот Джон остаётся на второй срок** 😅' : `**Роль ${r.role} переходит к тебе**`,
      '',
      statLine(stats),
      '',
      `-# ${pick(BOT_JOHN_LINES)}`,
    ].join('\n'),
  )
}

function tableEmbed(ranked: Player[]): EmbedBuilder {
  const medals = ['🥇', '🥈', '🥉']
  const rows = ranked.map((p, i) => {
    const place = medals[i] ?? `\`${String(i + 1).padStart(2, ' ')}.\``
    return `${place} ${p.member} — **${p.stats.killsPerMatch.toFixed(1)}** за матч · K/D ${p.stats.kd.toFixed(2)} · ${p.stats.matches} матч.`
  })
  return new EmbedBuilder()
    .setColor(PINK)
    .setDescription(
      ['### 📊 Таблица недели', ...rows, '', `-# Среднее число убийств за матч, учитываются игроки с ${config.minMatches}+ матчами`]
        .join('\n')
        .slice(0, 4096),
    )
}

function buildMessage(ranked: Player[], results: AwardResult[], best: Player): BaseMessageOptions {
  const winners = results.map(r => r.player.member)
  const embeds = [...results.map(awardEmbed), tableEmbed(ranked)]

  return {
    content: [`# 🏆 Итоги недели CS2`, `-# ${weekRange()}`, winners.join(' ')].filter(Boolean).join('\n'),
    ...withLeetifyBranding(embeds, leetifyProfileUrl(best.steam64Id)),
    // Пингуем только получивших роли, сами роли и остальных участников не трогаем
    allowedMentions: {users: winners.map(m => m.id)},
  }
}

async function fetchMember(guild: Guild, discordId: string): Promise<GuildMember | null> {
  try {
    return await guild.members.fetch(discordId)
  } catch {
    return null // участник покинул сервер
  }
}
