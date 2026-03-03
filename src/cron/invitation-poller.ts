import cron from 'node-cron'
import * as github from '../services/github.service'
import { processInvitation } from '../services/review.service'
import { logger } from '../utils/logger'
import { env } from '../config/env'

let isProcessing = false

async function pollInvitations(): Promise<void> {
  if (isProcessing) {
    logger.info('Previous poll still running, skipping')
    return
  }

  isProcessing = true

  try {
    const invitations = await github.getPendingInvitations()

    if (invitations.length === 0) {
      logger.debug('No pending invitations')
      return
    }

    logger.info(`Found ${invitations.length} pending invitation(s)`)

    for (const invitation of invitations) {
      await processInvitation(invitation)
    }
  } catch (error) {
    logger.error(
      'Poll error:',
      error instanceof Error ? error.message : error,
    )
  } finally {
    isProcessing = false
  }
}

export function startPoller(): void {
  logger.info(
    `Starting invitation poller with schedule: ${env.POLL_INTERVAL_CRON}`,
  )
  cron.schedule(env.POLL_INTERVAL_CRON, pollInvitations)

  // Also run immediately on startup
  pollInvitations()
}
