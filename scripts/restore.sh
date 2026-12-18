#!/bin/sh
# Khôi phục Internal Employee từ một bản sao lưu của scripts/backup.sh.
#   restore.sh /backups/ie-YYYYmmdd-HHMMSS.tar.age [--yes]
# Cần khóa bí mật age (BACKUP_AGE_IDENTITY, mặc định /run/secrets/age-identity — gắn read-only khi chạy, KHÔNG để trên máy chủ).
# Trước khi chạy: dừng web và worker (runbook mục “Khôi phục sao lưu”). Ghi đè toàn bộ CSDL PGDATABASE và thư mục FILES_DIR.
set -eu
file=${1:-}
if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo "Cách dùng: restore.sh /backups/ie-YYYYmmdd-HHMMSS.tar.age [--yes]" >&2
  exit 2
fi
identity=${BACKUP_AGE_IDENTITY:-/run/secrets/age-identity}
FILES_DIR=${FILES_DIR:-/data/files}
APP_UID=${APP_UID:-1000}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT INT TERM

age -d -i "$identity" "$file" | tar -C "$work" -xf -
(cd "$work" && sha256sum -c SHA256SUMS)
echo "--- $(basename "$file")"
cat "$work/MANIFEST"

if [ "${2:-}" != "--yes" ]; then
  printf 'Ghi đè CSDL "%s" và thư mục %s bằng bản này? Gõ YES để tiếp tục: ' "${PGDATABASE:-}" "$FILES_DIR"
  read -r answer
  [ "$answer" = "YES" ] || { echo "Đã hủy."; exit 1; }
fi

# Tạo lại CSDL trống rồi khôi phục (pg_restore --clean không xử lý được bảng phân vùng của pg-boss).
# Thử khôi phục vào CSDL tạm trước → bản hỏng không làm mất CSDL đang có.
tmpdb="${PGDATABASE}_restore_$$"
psql -X -q -v ON_ERROR_STOP=1 --dbname=postgres -c "DROP DATABASE IF EXISTS \"$tmpdb\"" -c "CREATE DATABASE \"$tmpdb\""
if ! pg_restore --no-owner --no-privileges --single-transaction --exit-on-error --dbname="$tmpdb" "$work/db.dump"; then
  psql -X -q --dbname=postgres -c "DROP DATABASE IF EXISTS \"$tmpdb\""
  echo "[restore] Lỗi khi khôi phục — CSDL ${PGDATABASE} giữ nguyên." >&2
  exit 1
fi
psql -X -q -v ON_ERROR_STOP=1 --dbname=postgres \
  -c "DROP DATABASE IF EXISTS \"${PGDATABASE}\" WITH (FORCE)" \
  -c "ALTER DATABASE \"$tmpdb\" RENAME TO \"${PGDATABASE}\""
mkdir -p "$FILES_DIR"
find "$FILES_DIR" -mindepth 1 -delete
tar -C "$FILES_DIR" -xzf "$work/files.tar.gz"
chown -R "$APP_UID:$APP_UID" "$FILES_DIR"
echo "[restore] $(date '+%Y-%m-%dT%H:%M:%S%z') OK — khởi động lại web và worker."
