#!/usr/bin/env bash
# ============================================================
# GenisOrcPanel — 一键部署到远程 Docker 主机
# 用法: scripts/deploy.sh <user@host>
#   需已配置 SSH 密钥免密登录；主机为必填参数（也可用环境变量 HOST）
#   可通过环境变量 REMOTE_DIR 覆盖远端目录（默认 /opt/genisorc-panel）
# ============================================================
set -euo pipefail

HOST="${1:-${HOST:-}}"
if [ -z "$HOST" ]; then
  echo "用法: scripts/deploy.sh <user@host>   （例如 scripts/deploy.sh root@192.168.1.10）" >&2
  exit 2
fi
# 可选：SSH_KEY=/path/to/private_key 指定登录密钥
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new)
[ -n "${SSH_KEY:-}" ] && SSH_OPTS+=(-i "${SSH_KEY}")
REMOTE_DIR="${REMOTE_DIR:-/opt/genisorc-panel}"
PORT="${HOST_PORT:-18083}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "==> 1/4 准备远端目录 ${HOST}:${REMOTE_DIR}"
ssh "${SSH_OPTS[@]}" "$HOST" "mkdir -p '${REMOTE_DIR}/data' && chown 1000:1000 '${REMOTE_DIR}/data'"

echo "==> 2/4 同步项目文件（排除依赖与构建产物）"
tar -C "$ROOT" -czf - \
  --exclude='./node_modules' \
  --exclude='./server/node_modules' \
  --exclude='./web/node_modules' \
  --exclude='./web/dist' \
  --exclude='./.devdata' \
  --exclude='./.devtools' \
  --exclude='./.git' \
  --exclude='./.workbuddy' \
  --exclude='./server/data' \
  --exclude='./data' \
  --exclude='./docs/screenshots' \
  . | ssh "${SSH_OPTS[@]}" "$HOST" "tar -xzf - -C '${REMOTE_DIR}'"

echo "==> 3/4 确保 .env（JWT_SECRET）存在"
ssh "${SSH_OPTS[@]}" "$HOST" "cd '${REMOTE_DIR}' && if [ ! -f .env ]; then printf 'JWT_SECRET=%s\n' \"\$(openssl rand -hex 32)\" > .env && chmod 600 .env && echo '已生成 .env（随机 JWT_SECRET）'; else echo '.env 已存在，保持不变'; fi"

echo "==> 4/4 构建镜像并启动容器"
ssh "${SSH_OPTS[@]}" "$HOST" "cd '${REMOTE_DIR}' && docker compose up -d --build --remove-orphans && docker compose ps"

echo "==> 健康检查 http://127.0.0.1:${PORT}/api/health"
ssh "${SSH_OPTS[@]}" "$HOST" "for i in \$(seq 1 40); do code=\$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:${PORT}/api/health || true); if [ \"\$code\" = 200 ]; then echo '✓ 健康检查通过 (HTTP 200)'; exit 0; fi; sleep 1; done; echo '✗ 健康检查超时，最近日志：'; docker logs --tail 60 genisorc-panel; exit 1"
