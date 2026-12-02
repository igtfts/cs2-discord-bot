#!/usr/bin/env bash
# Первичная настройка сервера Ubuntu 24.04 (Oracle Cloud) для бота.
# Запуск на сервере: bash setup-server.sh
set -euo pipefail

echo "==> Обновляю систему и ставлю инструменты сборки"
sudo apt-get update -y
sudo apt-get install -y git curl build-essential python3

echo "==> Ставлю Node.js 22 LTS"
if ! command -v node >/dev/null || [[ "$(node -v)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v

echo "==> Скачиваю бота"
cd "$HOME"
if [[ ! -d cs2-discord-bot ]]; then
  git clone https://github.com/igtfts/cs2-discord-bot.git
fi
cd cs2-discord-bot
git pull --ff-only

echo "==> Устанавливаю зависимости и собираю"
npm ci
npm run build

echo "==> Устанавливаю сервис systemd"
sudo cp deploy/cs2-bot.service /etc/systemd/system/cs2-bot.service
sudo systemctl daemon-reload
sudo systemctl enable cs2-bot

echo
echo "✅ Готово. Осталось положить .env (и при желании data/bot.sqlite) в ~/cs2-discord-bot"
echo "   и запустить: sudo systemctl start cs2-bot"
