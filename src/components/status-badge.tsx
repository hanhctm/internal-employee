import { Badge, type Tone } from '@/components/ui/badge'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/constants'

type Entity = keyof typeof STATUS_TONE

export function StatusBadge({ entity, status, label }: { entity: Entity; status: string; label?: string }) {
  const tones = STATUS_TONE[entity] as Record<string, Tone>
  return <Badge tone={tones[status] ?? 'neutral'}>{label ?? STATUS_LABEL[entity][status] ?? status}</Badge>
}

export function GradeBadge({ grade }: { grade: 'A' | 'B' | 'C' | null | undefined }) {
  return <StatusBadge entity="grade" status={grade ?? 'NONE'} />
}
