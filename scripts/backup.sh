#!/usr/bin/env bash
# ============================================================
# GenisOrcPanel — 备份远端数据（SQLite 一致性快照 + 壁纸 + .env）
# 用法: scripts/backup.sh <user@host>
# 备份位置: 远端 /root/backups/genisorc-panel/genisorc-panel-<时间戳>.tar.gz
# ============================================================
set -euo pipefail

HOST="${1:-${HOST:-}}"
if [ -z "$HOST" ]; then
  echo "用法: scripts/backup.sh <user@host>   （例如 scripts/backup.sh root@192.168.1.10）" >&2
  exit 2
fi
# 可选：SSH_KEY=/path/to/private_key 指定登录密钥
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new)
[ -n "${SSH_KEY:-}" ] && SSH_OPTS+=(-i "${SSH_KEY}")
ssh "${SSH_OPTS[@]}" "$HOST" 'bash -s' <<'EOS'
set -euo pipefail
ts=$(date +%Y%m%d-%H%M%S)
dir=/root/backups/genisorc-panel
mkdir -p "$dir"

# 使用 SQLite VACUUM INTO 生成一致性快照（避免直接拷贝 WAL 模式数据库造成的不一致）
docker exec genisorc-panel node -e 'const fs=require("node:fs");const {DatabaseSync}=require("node:sqlite");const dst="/app/data/.backup.db";fs.rmSync(dst,{force:true});const db=new DatabaseSync("/app/data/genisorc-panel.db");const q=String.fromCharCode(39);db.exec("VACUUM INTO "+q+dst+q);db.close();'

cd /opt/genisorc-panel
tar -czf "$dir/genisorc-panel-$ts.tar.gz" data/.backup.db data/wallpapers .env docker-compose.yml 2>/dev/null || tar -czf "$dir/genisorc-panel-$ts.tar.gz" data/.backup.db .env docker-compose.yml
rm -f data/.backup.db

echo "备份完成: $dir/genisorc-panel-$ts.tar.gz"
ls -lh "$dir" | tail -5
EOS
