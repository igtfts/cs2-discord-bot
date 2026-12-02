import type {Command} from './types.js'
import {ping} from './ping.js'
import {link} from './link.js'
import {unlink} from './unlink.js'
import {stats} from './stats.js'
import {weeklyRun} from './weeklyRun.js'

/** Все команды бота. Новую команду достаточно добавить в этот список. */
export const commands: Command[] = [ping, link, unlink, stats, weeklyRun]

export const commandsByName = new Map(commands.map(c => [c.data.name, c]))
