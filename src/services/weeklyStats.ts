import type {LeetifyMatch} from './leetify.js'

export interface PeriodStats {
  matches: number
  wins: number
  losses: number
  draws: number
  kills: number
  deaths: number
  /** Среднее число убийств за матч */
  killsPerMatch: number
  /** K/D: убийства / смерти */
  kd: number
  /** ADR: средний урон за раунд */
  adr: number
  /** Доля убийств в голову, % */
  hsPercent: number
  aces: number
  mvps: number
  /** Самая частая карта и сколько раз на ней играли */
  topMap: {name: string; count: number} | null
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Какие режимы учитываем: Premier, Competitive, FACEIT. Wingman (2×2) не считаем:
 *  там меньше раундов и убийств, и он занижал бы среднее за матч. */
export function isCountedMatch(match: LeetifyMatch): boolean {
  return !match.data_source.toLowerCase().includes('wingman')
}

/** Учитываемые матчи игрока (без Wingman) за последние `days` дней. */
export function matchesInLastDays(matches: LeetifyMatch[], days: number, now = Date.now()): LeetifyMatch[] {
  return matches.filter(m => isCountedMatch(m) && now - Date.parse(m.finished_at) < days * DAY_MS)
}

/** Считает сводку по матчам. Статистику игрока ищем по его SteamID64. */
export function summarize(matches: LeetifyMatch[], steam64Id: string): PeriodStats {
  const s = {matches: 0, wins: 0, losses: 0, draws: 0, kills: 0, deaths: 0, damage: 0, rounds: 0, hs: 0, aces: 0, mvps: 0}
  const maps = new Map<string, number>()

  for (const match of matches) {
    const me = match.stats.find(p => p.steam64_id === steam64Id)
    if (!me) continue

    s.matches++
    if (me.rounds_won > me.rounds_lost) s.wins++
    else if (me.rounds_won < me.rounds_lost) s.losses++
    else s.draws++

    s.kills += me.total_kills
    s.deaths += me.total_deaths
    s.damage += me.total_damage
    s.rounds += me.rounds_count
    s.hs += me.total_hs_kills
    s.aces += me.multi5k
    s.mvps += me.mvps
    maps.set(match.map_name, (maps.get(match.map_name) ?? 0) + 1)
  }

  const top = [...maps].sort((a, b) => b[1] - a[1])[0]

  return {
    matches: s.matches,
    wins: s.wins,
    losses: s.losses,
    draws: s.draws,
    kills: s.kills,
    deaths: s.deaths,
    killsPerMatch: s.matches ? s.kills / s.matches : 0,
    kd: s.deaths ? s.kills / s.deaths : s.kills,
    adr: s.rounds ? s.damage / s.rounds : 0,
    hsPercent: s.kills ? (s.hs / s.kills) * 100 : 0,
    aces: s.aces,
    mvps: s.mvps,
    topMap: top ? {name: top[0], count: top[1]} : null,
  }
}

/** de_inferno → Inferno */
export function prettyMap(name: string): string {
  const base = name.replace(/^(de|cs|ar)_/, '')
  return base.charAt(0).toUpperCase() + base.slice(1)
}

/** «25.11 – 02.12»: даты последних `days` дней */
export function periodRange(days: number, timeZone: string, now = new Date()): string {
  const fmt = new Intl.DateTimeFormat('ru-RU', {day: '2-digit', month: '2-digit', timeZone})
  return `${fmt.format(new Date(now.getTime() - days * DAY_MS))} – ${fmt.format(now)}`
}

/** Полоска из 10 клеток: 🟩🟩🟩🟩🟩🟩⬛⬛⬛⬛ для 60% */
export function progressBar(percent: number, cells = 10): string {
  const filled = Math.round((Math.max(0, Math.min(100, percent)) / 100) * cells)
  return '🟩'.repeat(filled) + '⬛'.repeat(cells - filled)
}
