import type {Command} from './types.js'
import {ping} from './ping.js'

/** Все команды бота. Новую команду достаточно добавить в этот список. */
export const commands: Command[] = [ping]

export const commandsByName = new Map(commands.map(c => [c.data.name, c]))
