import {db} from './index.js'

export type AwardName = 'sniper' | 'bot_john'

const insert = db.prepare<[string, string]>('INSERT INTO awards (award, discord_id) VALUES (?, ?)')
const selectLast = db.prepare<[string], {discord_id: string}>(
  'SELECT discord_id FROM awards WHERE award = ? ORDER BY id DESC LIMIT 1',
)

/** Кто получил награду последним (то есть держит роль сейчас). */
export function getCurrentHolder(award: AwardName): string | undefined {
  return selectLast.get(award)?.discord_id
}

export function saveAward(award: AwardName, discordId: string): void {
  insert.run(award, discordId)
}
