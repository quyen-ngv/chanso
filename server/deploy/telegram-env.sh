#!/usr/bin/env bash
# Đặt TELEGRAM_BOT_TOKEN và TELEGRAM_ADMIN_IDS vào ~/chanso-server/.env trên VM rồi khởi động lại dịch vụ.
# Token nhập ẩn, đi qua stdin của ssh (không nằm trong dòng lệnh, không in ra). Để trống = giữ giá trị cũ.
#   ./server/deploy/telegram-env.sh
set -euo pipefail
VM=tcbs-agent
ZONE=us-central1-a

read -rsp 'Token bot (từ @BotFather, Enter để giữ nguyên): ' TOKEN; echo
read -rp 'ID Telegram người quản trị, cách nhau dấu phẩy (Enter để giữ nguyên): ' IDS
if [ -n "$TOKEN" ] && ! [[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]]; then echo 'Token không đúng dạng 123456:ABC…'; exit 1; fi
if [ -n "$IDS" ] && ! [[ "$IDS" =~ ^[0-9]+([,[:space:]]+[0-9]+)*$ ]]; then echo 'ID chỉ gồm chữ số, cách nhau dấu phẩy.'; exit 1; fi

printf '%s\n%s\n' "$TOKEN" "$IDS" | gcloud compute ssh "$VM" --zone "$ZONE" --tunnel-through-iap --quiet --command '
set -euo pipefail
cd ~/chanso-server
IFS= read -r T; IFS= read -r I
umask 077
upd() { { grep -v "^$1=" .env || true; } > .env.tmp; printf "%s=%s\n" "$1" "$2" >> .env.tmp; mv .env.tmp .env; }
if [ -n "$T" ]; then upd TELEGRAM_BOT_TOKEN "$T"; fi
if [ -n "$I" ]; then upd TELEGRAM_ADMIN_IDS "$I"; fi
grep -q "^PUBLIC_URL=" .env || upd PUBLIC_URL https://chanso.livyatan.buzz
chmod 600 .env
echo "Trong .env: token $(grep -q "^TELEGRAM_BOT_TOKEN=." .env && echo có || echo chưa có), quản trị: $(grep "^TELEGRAM_ADMIN_IDS=" .env | cut -d= -f2-)"
sudo systemctl restart chanso-server
sleep 4
systemctl is-active chanso-server
sudo journalctl -u chanso-server --since "-10s" --no-pager -o cat | grep -i telegram || true'
