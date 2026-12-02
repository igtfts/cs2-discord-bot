import fs from 'node:fs'
import path from 'node:path'
import {AttachmentBuilder, type EmbedBuilder} from 'discord.js'

/**
 * Оформление по правилам Leetify: https://leetify.com/blog/leetify-api-developer-guidelines/
 *  - подпись «Data Provided by Leetify» с официальным значком, ведущая на https://leetify.com/;
 *  - заметная ссылка «View on Leetify».
 * Значок «Leetify Badge White Small.png» скачайте из официальной папки (ссылка в README)
 * и положите в assets/leetify-logo.png.
 */
const LOGO_PATH = path.resolve('assets/leetify-logo.png')
const LOGO_NAME = 'leetify-logo.png'

export interface BrandedMessage {
  embeds: EmbedBuilder[]
  files: AttachmentBuilder[]
}

/**
 * Добавляет подпись Leetify. Если передано несколько карточек (embeds),
 * подпись и значок ставятся на последнюю.
 */
export function withLeetifyBranding(embeds: EmbedBuilder | EmbedBuilder[], profileUrl: string): BrandedMessage {
  const list = Array.isArray(embeds) ? embeds : [embeds]
  const embed = list.at(-1)
  if (!embed) return {embeds: [], files: []}
  const hasLogo = fs.existsSync(LOGO_PATH)

  embed
    .setAuthor({name: 'Data Provided by Leetify', url: 'https://leetify.com/'})
    .addFields({name: '​', value: `**[View on Leetify](${profileUrl})**`})

  // Официальный значок Leetify широкий, поэтому показываем его картинкой внизу сообщения
  if (hasLogo) embed.setImage(`attachment://${LOGO_NAME}`)

  return {
    embeds: list,
    files: hasLogo ? [new AttachmentBuilder(LOGO_PATH, {name: LOGO_NAME})] : [],
  }
}
