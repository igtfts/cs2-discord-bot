import {db} from './index.js'

export interface Link {
  discordId: string
  steam64Id: string
  linkedAt: string
}

interface LinkRow {
  discord_id: string
  steam64_id: string
  linked_at: string
}

const toLink = (row: LinkRow): Link => ({
  discordId: row.discord_id,
  steam64Id: row.steam64_id,
  linkedAt: row.linked_at,
})

const selectByDiscord = db.prepare<[string], LinkRow>('SELECT * FROM links WHERE discord_id = ?')
const selectBySteam = db.prepare<[string], LinkRow>('SELECT * FROM links WHERE steam64_id = ?')
const selectAll = db.prepare<[], LinkRow>('SELECT * FROM links')
const upsert = db.prepare<[string, string]>(`
  INSERT INTO links (discord_id, steam64_id) VALUES (?, ?)
  ON CONFLICT(discord_id) DO UPDATE SET steam64_id = excluded.steam64_id, linked_at = datetime('now')
`)
const remove = db.prepare<[string]>('DELETE FROM links WHERE discord_id = ?')

export function getLinkByDiscordId(discordId: string): Link | undefined {
  const row = selectByDiscord.get(discordId)
  return row && toLink(row)
}

export function getLinkBySteamId(steam64Id: string): Link | undefined {
  const row = selectBySteam.get(steam64Id)
  return row && toLink(row)
}

export function getAllLinks(): Link[] {
  return selectAll.all().map(toLink)
}

export function saveLink(discordId: string, steam64Id: string): void {
  upsert.run(discordId, steam64Id)
}

/** Возвращает true, если привязка была и её удалили. */
export function deleteLink(discordId: string): boolean {
  return remove.run(discordId).changes > 0
}
