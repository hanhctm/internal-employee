import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/generated/prisma/client'

// Phiên kết nối luôn ở UTC: adapter-pg trao đổi timestamptz dạng chuỗi không kèm múi giờ,
// nên múi giờ phiên phải là UTC để giá trị lưu trong CSDL đúng thời điểm thực.
// Mọi phép tính theo giờ Việt Nam làm ở tầng ứng dụng (src/lib/time.ts).
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, options: '-c TimeZone=UTC' })
const g = globalThis as unknown as { prisma?: PrismaClient }
export const db = g.prisma ?? new PrismaClient({ adapter })
if (process.env.NODE_ENV !== 'production') g.prisma = db

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0]
