#!/bin/zsh
# Chụp các màn demo trên simulator iPhone 17 Pro Max (1320×2868) cho App Store, hai ngôn ngữ.
# Dùng: Scripts/screenshots.sh   (cần build simulator sẵn trong build/DerivedData)
set -e
cd "$(dirname "$0")/.."
UDID=${UDID:-E1686049-DBDE-4DD0-9646-D914C3C153D3}
APP=build/DerivedData/Build/Products/Debug-iphonesimulator/chanso.app
xcrun simctl boot $UDID 2>/dev/null || true
xcrun simctl status_bar $UDID override --time "9:41" --batteryState charged --batteryLevel 100 --cellularMode active --cellularBars 4 --wifiBars 3
xcrun simctl uninstall $UDID buzz.livyatan.chanso 2>/dev/null || true
xcrun simctl install $UDID $APP
routes=(welcome home addBlock scan suggestions loading done list community communityDetail settings paywall)
for lang in vi en; do
  i=1
  for r in $routes; do
    xcrun simctl terminate $UDID buzz.livyatan.chanso 2>/dev/null || true
    xcrun simctl launch $UDID buzz.livyatan.chanso -chansoDemo -chansoDemoRoute $r -AppleLanguages "($lang)" -AppleLocale "${lang}_$( [ $lang = vi ] && echo VN || echo US )" >/dev/null
    sleep 3; [ $r = done ] && sleep 6
    xcrun simctl io $UDID screenshot --type png "screenshots/raw/$lang/$(printf %02d $i)-$r.png" >/dev/null
    i=$((i+1))
  done
done
echo "Đã chụp $(ls screenshots/raw/vi | wc -l | tr -d ' ') màn mỗi ngôn ngữ"
