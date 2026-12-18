#!/bin/sh
# Sao lưu Internal Employee (Tech Stack 15, Plan Phase 12):
#   pg_dump (định dạng custom) + nén thư mục file đính kèm → 1 gói tar → mã hóa bằng age → giữ BACKUP_KEEP bản mới nhất.
# Chạy trong container backup (cron 01:00) hoặc tay: docker compose --env-file .env.production -f docker-compose.prod.yml exec backup backup.sh
# Biến: PGHOST PGUSER PGPASSWORD PGDATABASE (pg_dump), BACKUP_AGE_RECIPIENT (khóa công khai age1…, bắt buộc),
#       FILES_DIR (/data/files), BACKUP_DIR (/backups), BACKUP_KEEP (30).
# Bản sao lưu chứa dữ liệu đã mã hóa bằng DATA_ENCRYPTION_KEY — khóa này phải được lưu ngoại tuyến riêng (runbook).
set -eu
BACKUP_DIR=${BACKUP_DIR:-/backups}
FILES_DIR=${FILES_DIR:-/data/files}
BACKUP_KEEP=${BACKUP_KEEP:-30}
if [ -z "${BACKUP_AGE_RECIPIENT:-}" ]; then
  echo "[backup] Thiếu BACKUP_AGE_RECIPIENT (khóa công khai age) — không sao lưu dữ liệu chưa mã hóa." >&2
  exit 1
fi
umask 077
stamp=$(date +%Y%m%d-%H%M%S)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT INT TERM

pg_dump --format=custom --no-owner --no-privileges --file="$work/db.dump"
if [ -d "$FILES_DIR" ]; then tar -C "$FILES_DIR" -czf "$work/files.tar.gz" .; else tar -czf "$work/files.tar.gz" -T /dev/null; fi
{
  echo "created=$stamp"
  echo "database=${PGDATABASE:-}"
  echo "pg_dump=$(pg_dump --version)"
} > "$work/MANIFEST"
(cd "$work" && sha256sum db.dump files.tar.gz > SHA256SUMS)

mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/ie-$stamp.tar.age"
tar -C "$work" -cf - MANIFEST SHA256SUMS db.dump files.tar.gz | age -r "$BACKUP_AGE_RECIPIENT" -o "$out.part"
mv "$out.part" "$out"

# Giữ BACKUP_KEEP bản mới nhất
ls -1t "$BACKUP_DIR"/ie-*.tar.age 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))" | while read -r old; do rm -f "$old"; done

echo "[backup] $(date '+%Y-%m-%dT%H:%M:%S%z') OK $out ($(du -h "$out" | cut -f1)), giữ $(ls -1 "$BACKUP_DIR"/ie-*.tar.age | wc -l) bản"
