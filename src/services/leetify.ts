import {config} from '../config.js'

/**
 * Клиент Leetify Public API.
 * Документация: https://api-public-docs.cs-prod.leetify.com/
 * Правила: https://leetify.com/blog/leetify-api-developer-guidelines/
 *  - данные можно держать только во временном кеше (до 8 часов), архив матчей хранить нельзя;
 *  - API отдаёт данные только игроков, зарегистрированных на leetify.com.
 */

const BASE_URL = 'https://api-public.cs-prod.leetify.com'
/** Сколько держим ответ в памяти. Правила разрешают до 8 часов, берём 1 час. */
const CACHE_TTL_MS = 60 * 60 * 1000

// ---- Типы: только поля, которые использует бот ----

export interface LeetifyProfile {
  name: string
  steam64_id: string
  privacy_mode: string
  total_matches: number
  winrate: number
  ranks: {
    leetify: number | null
    premier: number | null
    faceit: number | null
    faceit_elo: number | null
  }
}

export interface LeetifyPlayerStats {
  steam64_id: string
  name: string
  total_kills: number
  total_deaths: number
  total_assists: number
  total_damage: number
  total_hs_kills: number
  rounds_count: number
  rounds_won: number
  rounds_lost: number
  multi5k: number
  mvps: number
  leetify_rating: number | null
}

export interface LeetifyMatch {
  id: string
  finished_at: string
  data_source: string
  map_name: string
  team_scores: {team_number: number; score: number}[]
  stats: LeetifyPlayerStats[]
}

export class LeetifyError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

// ---- Простой кеш в памяти: при перезапуске бота очищается ----

const cache = new Map<string, {expiresAt: number; data: unknown}>()

function cleanupCache(): void {
  const now = Date.now()
  for (const [key, entry] of cache) if (entry.expiresAt <= now) cache.delete(key)
}

async function request<T>(path: string): Promise<T | null> {
  cleanupCache()
  const cached = cache.get(path)
  if (cached) return cached.data as T

  const headers: Record<string, string> = {Accept: 'application/json'}
  if (config.leetifyApiKey) headers.Authorization = `Bearer ${config.leetifyApiKey}`

  const res = await fetch(BASE_URL + path, {headers, signal: AbortSignal.timeout(15_000)})

  // 404 = игрок не зарегистрирован на Leetify (или скрыл профиль)
  if (res.status === 404) return null
  if (res.status === 429) throw new LeetifyError('Leetify ограничил число запросов, попробуйте через минуту', 429)
  if (!res.ok) throw new LeetifyError(`Leetify вернул ошибку ${res.status}`, res.status)

  const data = (await res.json()) as T
  cache.set(path, {expiresAt: Date.now() + CACHE_TTL_MS, data})
  return data
}

/** Профиль игрока или null, если игрока нет на Leetify. */
export function getProfile(steam64Id: string): Promise<LeetifyProfile | null> {
  return request<LeetifyProfile>(`/v3/profile?steam64_id=${steam64Id}`)
}

/** Последние матчи игрока (API отдаёт до 100 штук), в stats только сам игрок. */
export async function getMatches(steam64Id: string): Promise<LeetifyMatch[] | null> {
  return request<LeetifyMatch[]>(`/v3/profile/matches?steam64_id=${steam64Id}`)
}

export const leetifyProfileUrl = (steam64Id: string) => `https://leetify.com/app/profile/${steam64Id}`
