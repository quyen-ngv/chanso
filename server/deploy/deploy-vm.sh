#!/usr/bin/env bash
# Triển khai server/ lên VM tcbs-agent (GCP, us-central1-a) qua IAP, cùng cách tcbs-agent.
# Không đụng tcbs-agent: thư mục riêng ~/chanso-server, Node riêng, cổng 127.0.0.1:8001, dịch vụ chanso-server.
# Chạy từ máy local:  ./server/deploy/deploy-vm.sh
# Lần đầu tạo ~/chanso-server/.env với ADMIN_PIN ngẫu nhiên (không in ra). Xem PIN:
#   gcloud compute ssh tcbs-agent --zone us-central1-a --tunnel-through-iap --command 'grep ^ADMIN_PIN= ~/chanso-server/.env'
set -euo pipefail

VM=tcbs-agent
ZONE=us-central1-a
NODE_VERSION=v24.22.2
NODE_SHA256=48cc0e21e048790e54c0cf5749c2725005313d652651c40b7a21feb9697aaf75  # node-v24.22.2-linux-x64.tar.xz
SSH=(gcloud compute ssh "$VM" --zone "$ZONE" --tunnel-through-iap --quiet --command)
SCP=(gcloud compute scp --zone "$ZONE" --tunnel-through-iap --quiet)

cd "$(dirname "$0")/.."
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

echo "== Đóng gói mã (không kèm data, .env, node_modules)"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$TMP/chanso-server.tgz" src package.json package-lock.json deploy/chanso-server.service

echo "== Chép lên VM"
"${SCP[@]}" "$TMP/chanso-server.tgz" "$VM:/tmp/chanso-server.tgz"

echo "== Cài trên VM"
"${SSH[@]}" "set -euo pipefail
APP=\$HOME/chanso-server
mkdir -p \$APP/data && cd \$APP
F=node-$NODE_VERSION-linux-x64.tar.xz
if [ \"\$(node/bin/node -v 2>/dev/null)\" != \"$NODE_VERSION\" ]; then
  curl -fsSLo /tmp/\$F https://nodejs.org/dist/$NODE_VERSION/\$F
  echo \"$NODE_SHA256  /tmp/\$F\" | sha256sum -c -
  rm -rf node && mkdir node && tar xJf /tmp/\$F -C node --strip-components=1 && rm /tmp/\$F
fi
rm -rf src && tar xzf /tmp/chanso-server.tgz && rm /tmp/chanso-server.tgz
export PATH=\$APP/node/bin:\$PATH
npm ci --omit=dev --no-audit --no-fund --loglevel=error
if [ ! -f .env ]; then
  umask 077
  PIN=\$(node -e \"console.log(String(require('crypto').randomInt(1e8)).padStart(8,'0'))\")
  printf 'ADMIN_PIN=%s\nSESSION_SECRET=%s\nPORT=8001\nHOST=127.0.0.1\nDATABASE_PATH=%s/data/chanso.db\n' \"\$PIN\" \"\$(node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\")\" \"\$APP\" > .env
  echo 'Đã tạo .env với ADMIN_PIN ngẫu nhiên (không in ra).'
fi
node -e \"import('./src/app.js').then(()=>console.log('import OK'))\"
sudo install -m 644 deploy/chanso-server.service /etc/systemd/system/chanso-server.service
sudo systemctl daemon-reload
sudo systemctl enable --quiet chanso-server
sudo systemctl restart chanso-server
sleep 3
systemctl is-active chanso-server
curl -fsS 'http://127.0.0.1:8001/api/v1/lists?country=VN' | cut -c1-300
free -m | sed -n 2p"
echo "== Xong. Ra Internet: thêm Public Hostname chanso.livyatan.buzz -> http://localhost:8001 vào Cloudflare Tunnel (xem server/README.md)."
