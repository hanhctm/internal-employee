# Sao lưu hằng ngày 01:00 (Tech Stack 15): pg_dump + thư mục file → mã hóa age → giữ 30 bản.
FROM postgres:17-alpine
RUN apk add --no-cache age tzdata
ENV TZ=Asia/Ho_Chi_Minh
COPY --chmod=755 scripts/backup.sh /usr/local/bin/backup.sh
COPY --chmod=755 scripts/restore.sh /usr/local/bin/restore.sh
# Đổi giờ chạy bằng BACKUP_CRON (mặc định "0 1 * * *")
CMD ["sh", "-c", "echo \"${BACKUP_CRON:-0 1 * * *} /usr/local/bin/backup.sh > /proc/1/fd/1 2>&1\" > /etc/crontabs/root && exec crond -f -l 8"]
