import * as React from 'react'
import { render, toPlainText } from '@react-email/render'
import { fillVars, TEMPLATE_BY_CODE, type TemplateCode } from './catalog'
import type { EmailProps } from './layout'
import AccountActivation from './templates/account-activation'
import PasswordReset from './templates/password-reset'
import LateExplanationRequest from './templates/late-explanation-request'
import LateExplanationReminder from './templates/late-explanation-reminder'
import LateExplanationSubmitted from './templates/late-explanation-submitted'
import LateExplanationDecision from './templates/late-explanation-decision'
import LateWarning from './templates/late-warning'
import MakeupRequestSubmitted from './templates/makeup-request-submitted'
import MakeupRequestDecision from './templates/makeup-request-decision'
import RatingPeriodOpen from './templates/rating-period-open'
import RatingReminder from './templates/rating-reminder'
import RatingPublished from './templates/rating-published'
import ProfileChangeDecision from './templates/profile-change-decision'
import TripReportDue from './templates/trip-report-due'
import DailyHrDigest from './templates/daily-hr-digest'

const COMPONENTS: Record<TemplateCode, (p: EmailProps) => React.ReactElement> = {
  'account-activation': AccountActivation,
  'password-reset': PasswordReset,
  'late-explanation-request': LateExplanationRequest,
  'late-explanation-reminder': LateExplanationReminder,
  'late-explanation-submitted': LateExplanationSubmitted,
  'late-explanation-decision': LateExplanationDecision,
  'late-warning': LateWarning,
  'makeup-request-submitted': MakeupRequestSubmitted,
  'makeup-request-decision': MakeupRequestDecision,
  'rating-period-open': RatingPeriodOpen,
  'rating-reminder': RatingReminder,
  'rating-published': RatingPublished,
  'profile-change-decision': ProfileChangeDecision,
  'trip-report-due': TripReportDue,
  'daily-hr-digest': DailyHrDigest,
}

export function isTemplateCode(code: string): code is TemplateCode {
  return TEMPLATE_BY_CODE.has(code as TemplateCode)
}

/** Render mail: tiêu đề và intro (đã thay biến) + HTML từ component React cố định. */
export async function renderEmail(
  code: TemplateCode,
  texts: { subject: string; intro: string },
  raw: Record<string, unknown>,
): Promise<{ subject: string; html: string; text: string }> {
  const data = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v == null ? '' : String(v)]))
  const subject = fillVars(texts.subject, data)
  const intro = fillVars(texts.intro, data)
  const Component = COMPONENTS[code]
  const html = await render(<Component intro={intro} data={data} />)
  return { subject, html, text: toPlainText(html) }
}
