/**
 * Превращает то, что ввёл участник, в SteamID64 (17 цифр, начинается на 7656119).
 * Понимает:
 *  - сам SteamID64: 76561197989678071
 *  - ссылку на профиль: steamcommunity.com/profiles/76561197989678071
 *  - ссылку с коротким именем: steamcommunity.com/id/nickname
 *  - ссылку на Leetify: leetify.com/app/profile/76561197989678071
 *  - просто короткое имя: nickname
 */
export async function resolveSteam64(input: string): Promise<string | null> {
  const text = input.trim()

  const direct = text.match(/(?:^|\/)(7656119\d{10})(?:\/|$|\?)/)
  if (direct?.[1]) return direct[1]

  const vanity = text.match(/steamcommunity\.com\/id\/([\w-]+)/i)?.[1]
    ?? (/^[\w-]{2,32}$/.test(text) ? text : undefined)
  if (!vanity) return null

  return resolveVanity(vanity)
}

/** Короткое имя → SteamID64 через публичный XML профиля (ключ Steam API не нужен). */
async function resolveVanity(name: string): Promise<string | null> {
  try {
    const res = await fetch(`https://steamcommunity.com/id/${encodeURIComponent(name)}/?xml=1`, {
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) return null
    const xml = await res.text()
    return xml.match(/<steamID64>(7656119\d{10})<\/steamID64>/)?.[1] ?? null
  } catch {
    return null
  }
}
