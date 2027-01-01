import { CronJob } from 'cron'
import { runAiVisibilityMonthlyJob } from '~/server/utils/runAiVisibilityMonthlyJob'

/**
 * Monthly DataForSEO AI visibility refresh for sites that opted in.
 * Default: 1st of each month at 01:00 in AI_VISIBILITY_CRON_TZ (America/Chicago).
 * Sites stay off until someone enables the toggle on the AI visibility page.
 * Set AI_VISIBILITY_MONTHLY_CRON_ENABLED=false to disable the scheduler.
 */
export default defineNitroPlugin(() => {
  if (process.env.AI_VISIBILITY_MONTHLY_CRON_ENABLED === 'false') return

  const tz = process.env.AI_VISIBILITY_CRON_TZ || 'America/Chicago'
  const cronExpr = process.env.AI_VISIBILITY_CRON_EXPRESSION || '0 1 1 * *'

  try {
    const job = new CronJob(
      cronExpr,
      () => {
        void runAiVisibilityMonthlyJob()
      },
      null,
      true,
      tz,
    )
    console.info(`[ai-visibility-cron] monthly enabled (${cronExpr}, ${tz}), running: ${job.running}`)
  } catch (e) {
    console.error(
      '[ai-visibility-cron] failed to start monthly cron (invalid expression or timezone?). Set AI_VISIBILITY_MONTHLY_CRON_ENABLED=false to skip.',
      e,
    )
  }
})
