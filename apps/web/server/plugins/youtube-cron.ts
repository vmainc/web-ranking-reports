import { CronJob } from 'cron'
import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { runDueYoutubeSync } from '~/server/services/youtube/sync'

export const DEFAULT_YOUTUBE_CRON_EXPRESSION = '0 7 * * *'
export const DEFAULT_YOUTUBE_CRON_TZ = 'America/Chicago'

async function runScheduledYoutubeSync(): Promise<void> {
  const started = Date.now()
  console.info('[youtube.sync.started]', { scheduled: true })
  const pb = getAdminPb()
  try {
    await adminAuth(pb)
  } catch {
    console.error('[youtube.sync.failed]', { reason: 'admin_auth' })
    return
  }

  try {
    const result = await runDueYoutubeSync(pb)
    console.info('[youtube.sync.completed]', {
      processed: result.processed,
      failed: result.failed,
      ms: Date.now() - started,
    })
  } catch (e) {
    console.error('[youtube.sync.failed]', {
      reason: 'batch',
      message: e instanceof Error ? e.message.slice(0, 200) : 'unknown',
    })
  }
}

export default defineNitroPlugin(() => {
  if (process.env.SOCIAL_YOUTUBE_CRON_ENABLED !== 'true') return

  const tz = process.env.SOCIAL_YOUTUBE_CRON_TZ || DEFAULT_YOUTUBE_CRON_TZ
  const cronExpr = process.env.SOCIAL_YOUTUBE_CRON_EXPRESSION || DEFAULT_YOUTUBE_CRON_EXPRESSION

  try {
    const job = new CronJob(
      cronExpr,
      () => {
        void runScheduledYoutubeSync()
      },
      null,
      true,
      tz,
    )
    console.info(`[youtube.sync] cron enabled (${cronExpr}, ${tz}), running: ${job.running}`)
  } catch (e) {
    console.error('[youtube.sync.failed]', { reason: 'cron_start', message: e instanceof Error ? e.message : 'unknown' })
  }
})
