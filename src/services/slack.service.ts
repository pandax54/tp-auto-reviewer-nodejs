import { Score } from '@prisma/client'
import { env } from '../config/env'
import { logger } from '../utils/logger'

export async function sendSlackNotification(
  repoFullName: string,
  repoUrl: string,
  candidateName: string,
  evaluation: string,
  evaluationScore: Score | null,
  evaluationMarkdownS3URL: string | null,
  repoZipS3URL: string | null,
  department: string | null,
): Promise<void> {
  if (!env.SLACK_WEBHOOK_URL) {
    logger.debug('Slack webhook URL not configured, skipping notification')
    return
  }

  // Truncate for Slack (max ~3000 chars for readability)
  const truncated =
    evaluation.length > 3000
      ? evaluation.slice(0, 3000) +
        '\n\n... [truncated — see email for full review]'
      : evaluation

  try {
    const response = await fetch(env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: `📋 TP Review: ${repoFullName}`,
            },
          },
          {
            type: 'section',
            fields: [
              {
                type: 'mrkdwn',
                text: `*Candidate:*\n${candidateName}`,
              },
              {
                type: 'mrkdwn',
                text: `*Repo:*\n<${repoUrl}|${repoFullName}>`,
              },
              {
                type: 'mrkdwn',
                text: `*Department:*\n${department ?? 'UNDEFINED'}`,
              },
              {
                type: 'mrkdwn',
                text: `*Evaluation Score:*\n${evaluationScore ?? 'NOT_EXTRACTED'}`,
              },
              {
                type: 'mrkdwn',
                text: evaluationMarkdownS3URL
                  ? `*Evaluation Markdown:*\n<${evaluationMarkdownS3URL}|Open markdown>`
                  : '*Evaluation Markdown:*\nNot uploaded',
              },
              {
                type: 'mrkdwn',
                text: repoZipS3URL
                  ? `*Repository ZIP:*\n<${repoZipS3URL}|Open zip>`
                  : '*Repository ZIP:*\nNot uploaded',
              },
            ],
          },
          { type: 'divider' },
          {
            type: 'section',
            text: { type: 'mrkdwn', text: truncated },
          },
        ],
      }),
    })

    if (!response.ok) {
      throw new Error(`Slack webhook returned ${response.status}: ${await response.text()}`)
    }

    logger.info(`Slack notification sent for ${repoFullName}`)
  } catch (error) {
    logger.error(
      `Failed to send Slack notification for ${repoFullName}:`,
      error instanceof Error ? error.message : error,
    )
    // Don't throw — Slack is optional, we don't want it to fail the pipeline
  }
}
