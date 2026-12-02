import type {
  ChatInputCommandInteraction,
  SlashCommandOptionsOnlyBuilder,
} from 'discord.js'

/** Одна слэш-команда: её описание для Discord и код, который выполняется при вызове. */
export interface Command {
  data: SlashCommandOptionsOnlyBuilder
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>
}
