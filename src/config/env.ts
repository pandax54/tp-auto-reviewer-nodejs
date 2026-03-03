import dotenv from 'dotenv'
dotenv.config()
import { z } from 'zod'

const envSchema = z.object({
  // GitHub bot account PAT (needs 'repo' scope)
  GITHUB_TOKEN: z.string().min(1),

  // Anthropic API key
  ANTHROPIC_API_KEY: z.string().startsWith('sk-ant-'),

  // Resend API key
  RESEND_API_KEY: z.string().startsWith('re_'),

  // Email to receive review notifications
  NOTIFICATION_EMAIL: z.string().email(),

  // Email sender (must be from verified Resend domain, or use onboarding@resend.dev for testing)
  FROM_EMAIL: z.string().email().default('onboarding@resend.dev'),

  // Optional: Slack webhook URL
  SLACK_WEBHOOK_URL: z.string().url().optional(),

  // Database
  DATABASE_URL: z.string().min(1),

  // Cron interval (default: every 5 minutes)
  POLL_INTERVAL_CRON: z.string().default('*/5 * * * *'),

  // Port
  PORT: z.string().default('3008'),

  // Feature flag: Generate markdown files for reviews
  GENERATE_MARKDOWN_FILES: z.string().default('false'),

  // Feature flag: Upload review artifacts to S3
  ENABLE_S3_STORAGE: z.string().default('false'),
  AWS_REGION: z.string().default('us-east-1'),
  AWS_S3_BUCKET: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  // Comma-separated list of valid departments
  SUPPORTED_DEPARTMENTS: z.string().default('BE'),
})

export type Env = z.infer<typeof envSchema>

export const env: Env = envSchema.parse(process.env)
