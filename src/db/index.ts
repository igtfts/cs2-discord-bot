import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import {config} from '../config.js'

// Создаём папку для базы, если её ещё нет
fs.mkdirSync(path.dirname(config.databasePath), {recursive: true})

export const db = new Database(config.databasePath)
db.pragma('journal_mode = WAL')

// Миграция: создаём таблицы, если их нет.
// Храним ТОЛЬКО связку Discord ↔ Steam. Матчи не храним: правила Leetify это запрещают.
db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    discord_id TEXT PRIMARY KEY,
    steam64_id TEXT NOT NULL UNIQUE,
    linked_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Итоги номинаций (это наши результаты, а не данные Leetify): кто и когда получил роль
  CREATE TABLE IF NOT EXISTS awards (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    award      TEXT NOT NULL,
    discord_id TEXT NOT NULL,
    awarded_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`)
