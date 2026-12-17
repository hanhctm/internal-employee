import type { PgBoss } from 'pg-boss'
import type { QueueName } from '@/server/jobs'

type Handler = (jobs: { data: unknown }[]) => Promise<unknown>

/** Handler nghiệp vụ (nhập chấm công, nhắc giải trình, xếp loại, cảnh báo…) đăng ký ở các phase sau. */
export function registerBusinessHandlers(handlers: Map<QueueName, { handler: Handler }>, boss: PgBoss) {
  void handlers
  void boss
}
