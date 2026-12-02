#!/usr/bin/env bash
# Обновление бота на сервере до свежей версии из main.
# Запуск на сервере: bash ~/cs2-discord-bot/deploy/update.sh
set -euo pipefail
cd "$HOME/cs2-discord-bot"
git pull --ff-only
npm ci
npm run build
sudo systemctl restart cs2-bot
sleep 3
sudo systemctl --no-pager status cs2-bot | head -5
