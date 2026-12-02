#!/usr/bin/env bash
# Первичная настройка сервера Ubuntu 24.04 (Google Cloud e2-micro или любой другой VPS).
# Запуск на сервере: curl -fsSL https://raw.githubusercontent.com/igtfts/cs2-discord-bot/main/deploy/setup-server.sh | bash
set -euo pipefail

APP_DIR="$HOME/cs2-discord-bot"

echo "==> Обновляю систему и ставлю инструменты сборки"
sudo apt-get update -y
sudo apt-get install -y git curl build-essential python3

# У e2-micro всего 1 ГБ памяти: добавляем 1 ГБ подкачки, чтобы npm install не упал
if ! swapon --show | grep -q /swapfile; then
  echo "==> Создаю файл подкачки 1 ГБ"
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Ставлю Node.js 22 LTS"
if ! command -v node >/dev/null || [[ "$(node -v)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v

echo "==> Скачиваю бота"
if [[ ! -d "$APP_DIR" ]]; then
  git clone https://github.com/igtfts/cs2-discord-bot.git "$APP_DIR"
fi
cd "$APP_DIR"
git pull --ff-only
mkdir -p data

echo "==> Устанавливаю зависимости и собираю"
npm ci
npm run build

echo "==> Устанавливаю сервис systemd"
sed -e "s#__USER__#$USER#" -e "s#__DIR__#$APP_DIR#" deploy/cs2-bot.service | sudo tee /etc/systemd/system/cs2-bot.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable cs2-bot

echo
echo "✅ Готово. Осталось положить .env (и data/bot.sqlite) в $APP_DIR"
echo "   и запустить: sudo systemctl start cs2-bot"
