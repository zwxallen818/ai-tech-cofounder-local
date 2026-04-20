#!/usr/bin/env bash
set -euo pipefail

echo "[init] AI技术联合创始人平台 - 本地开发启动"
echo "[init] 当前目录: $(pwd)"

if [ ! -f package.json ]; then
  echo "[init] 未找到 package.json，请在项目根目录运行。"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "[init] 安装依赖..."
  npm install
fi

echo "[init] 启动桌面应用..."
npm run dev
