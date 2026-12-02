import fs from 'node:fs'
import path from 'node:path'
import {AttachmentBuilder, type EmbedBuilder} from 'discord.js'

/**
 * Оформление по правилам Leetify: https://leetify.com/blog/leetify-api-developer-guidelines/
 *  - подпись «Data Provided by Leetify» с официальным логотипом, ведущая на https://leetify.com/;
 *  - заметная ссылка «View on Leetify».
 * Логотип скачайте из официальной папки (ссылка в README) и положите в assets/leetify-logo.png.
 */
const LOGO_PATH = path.resolve('assets/leetify-logo.png')
const LOGO_NAME = 'leetify-logo.png'

export interface BrandedMessage {
  embeds: EmbedBuilder[]
  files: AttachmentBuilder[]
}

export function withLeetifyBranding(embed: EmbedBuilder, profileUrl: string): BrandedMessage {
  const hasLogo = fs.existsSync(LOGO_PATH)

  embed
    .setAuthor({
      name: 'Data Provided by Leetify',
      url: 'https://leetify.com/',
      ...(hasLogo ? {iconURL: `attachment://${LOGO_NAME}`} : {}),
    })
    .addFields({name: '​', value: `**[View on Leetify](${profileUrl})**`})

  return {
    embeds: [embed],
    files: hasLogo ? [new AttachmentBuilder(LOGO_PATH, {name: LOGO_NAME})] : [],
  }
}
