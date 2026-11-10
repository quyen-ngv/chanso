#!/bin/sh
#
# Xcode Cloud chạy file này ngay sau khi clone. Sinh lại project từ project.yml để
# bản build luôn khớp project.yml, kể cả khi quên `xcodegen generate` trước khi commit.
#
set -eu

export HOMEBREW_NO_AUTO_UPDATE=1
brew install xcodegen
cd "$CI_PRIMARY_REPOSITORY_PATH"
xcodegen generate
