import Koa from 'koa'
import Router from '@koa/router'
import { bodyParser } from '@koa/bodyparser'
import multer from '@koa/multer'
import { PrismaClient } from '@prisma/client'
import { startPoller } from './cron/invitation-poller'
import { env } from './config/env'
import { logger } from './utils/logger'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  addDepartment,
  createPromptTemplate,
  deletePromptTemplateByDepartment,
  ensureDefaultPromptTemplates,
  getSupportedDepartments,
  listPromptTemplates,
  upsertPromptTemplateByDepartment,
  updatePromptTemplateByDepartment,
} from './services/prompt-template.service'
import {
  downloadMarkdownFromS3,
  downloadRepoZipFromS3,
} from './services/s3.service'

const app = new Koa()
const router = new Router()
const upload = multer({ storage: multer.memoryStorage() })
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
})

// Global error handler
app.use(async (ctx, next) => {
  try {
    await next()
  } catch (err) {
    const error = err as Error
    logger.error(`Unhandled error: ${error.message}`, error.stack)
    ctx.status = 500
    ctx.body = { error: 'Internal server error' }
  }
})

app.use(bodyParser())

function getTemplateFromUploadedFile(
  file?: { buffer?: Buffer },
): string | null {
  if (!file?.buffer) {
    return null
  }

  const template = file.buffer.toString('utf-8').trim()
  if (!template) {
    return null
  }

  return template
}

// Health check (required for Render)
router.get('/health', (ctx) => {
  ctx.body = { status: 'ok', timestamp: new Date().toISOString() }
})

// List reviews (simple admin endpoint)
router.get('/reviews', async (ctx) => {
  const reviews = await prisma.review.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      repoFullName: true,
      candidateName: true,
      status: true,
      score: true,
      reviewedAt: true,
      createdAt: true,
    },
  })
  ctx.body = reviews
})

// Get single review detail
router.get('/reviews/:id', async (ctx) => {
  const review = await prisma.review.findUnique({
    where: { id: ctx.params['id'] },
  })
  if (!review) {
    ctx.status = 404
    ctx.body = { error: 'Review not found' }
    return
  }
  ctx.body = review
})

// Manual trigger (for testing)
router.post('/trigger-poll', async (ctx) => {
  const { getPendingInvitations } = await import('./services/github.service')
  const { processInvitation } = await import('./services/review.service')

  const invitations = await getPendingInvitations()
  for (const inv of invitations) {
    await processInvitation(inv)
  }
  ctx.body = { processed: invitations.length }
})

// Retry a failed review
router.post('/reviews/:id/retry', async (ctx) => {
  const reviewId = ctx.params['id']
  const { retryReview } = await import('./services/review.service')
  const body = (ctx.request.body ?? {}) as { department?: string }

  try {
    const result = await retryReview(reviewId, {
      department: body.department,
    })
    ctx.body = { success: true, message: 'Review retry initiated', review: result }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    ctx.status = 400
    ctx.body = { success: false, error: errorMessage }
  }
})

router.get('/reviews/:id/download-markdown', async (ctx) => {
  const reviewId = ctx.params['id']
  const review = await prisma.review.findUnique({ where: { id: reviewId } })

  if (!review) {
    ctx.status = 404
    ctx.body = { error: 'Review not found' }
    return
  }

  if (!review.markdownS3URL) {
    ctx.status = 400
    ctx.body = { error: 'Review markdown was not stored in S3' }
    return
  }

  const markdown = await downloadMarkdownFromS3(review.markdownS3URL)
  ctx.type = 'text/markdown'
  ctx.body = markdown
})

router.get('/reviews/:id/download-zip', async (ctx) => {
  const reviewId = ctx.params['id']
  const review = await prisma.review.findUnique({ where: { id: reviewId } })

  if (!review) {
    ctx.status = 404
    ctx.body = { error: 'Review not found' }
    return
  }

  if (!review.repoZipS3URL) {
    ctx.status = 400
    ctx.body = { error: 'Review zip was not stored in S3' }
    return
  }

  const filePath = await downloadRepoZipFromS3(review.repoZipS3URL)
  ctx.body = { success: true, filePath }
})

router.get('/prompt-templates', async (ctx) => {
  ctx.body = await listPromptTemplates()
})

router.post('/prompt-templates', upload.single('file'), async (ctx) => {
  const body = (ctx.request.body ?? {}) as { department?: string }
  const file = (ctx.request as Koa.Request & { file?: { buffer: Buffer } }).file
  const template = getTemplateFromUploadedFile(file)

  if (!body.department || !template) {
    ctx.status = 400
    ctx.body = {
      error:
        'department and file are required (multipart/form-data, field name: file)',
    }
    return
  }

  try {
    const created = await createPromptTemplate({
      department: body.department,
      template,
    })
    ctx.status = 201
    ctx.body = created
  } catch (error) {
    ctx.status = 400
    ctx.body = { error: error instanceof Error ? error.message : 'Unknown error' }
  }
})

router.get('/prompt-templates/:department', async (ctx) => {
  const department = ctx.params['department']
  const template = await prisma.prompt_template.findUnique({
    where: { department: department.toUpperCase() },
  })

  if (!template) {
    ctx.status = 404
    ctx.body = { error: 'Prompt template not found' }
    return
  }

  ctx.body = template
})

router.put('/prompt-templates/:department', upload.single('file'), async (ctx) => {
  const department = ctx.params['department']
  const file = (ctx.request as Koa.Request & { file?: { buffer: Buffer } }).file
  const template = getTemplateFromUploadedFile(file)
  if (!template) {
    ctx.status = 400
    ctx.body = {
      error: 'file is required (multipart/form-data, field name: file)',
    }
    return
  }

  try {
    const updated = await updatePromptTemplateByDepartment(department, template)
    ctx.body = updated
  } catch (error) {
    ctx.status = 400
    ctx.body = { error: error instanceof Error ? error.message : 'Unknown error' }
  }
})

router.put('/prompt-templates/:department/upsert', upload.single('file'), async (ctx) => {
  const department = ctx.params['department']
  const file = (ctx.request as Koa.Request & { file?: { buffer: Buffer } }).file
  const template = getTemplateFromUploadedFile(file)
  if (!template) {
    ctx.status = 400
    ctx.body = {
      error: 'file is required (multipart/form-data, field name: file)',
    }
    return
  }

  try {
    const upserted = await upsertPromptTemplateByDepartment(department, template)
    ctx.body = upserted
  } catch (error) {
    ctx.status = 400
    ctx.body = { error: error instanceof Error ? error.message : 'Unknown error' }
  }
})

router.post(
  '/prompt-templates/:department/upsert',
  upload.single('file'),
  async (ctx) => {
    const department = ctx.params['department']
    const file = (ctx.request as Koa.Request & { file?: { buffer: Buffer } }).file
    const template = getTemplateFromUploadedFile(file)

    if (!template) {
      ctx.status = 400
      ctx.body = {
        error: 'file is required (multipart/form-data, field name: file)',
      }
      return
    }

    try {
      const upserted = await upsertPromptTemplateByDepartment(department, template)
      ctx.body = upserted
    } catch (error) {
      ctx.status = 400
      ctx.body = { error: error instanceof Error ? error.message : 'Unknown error' }
    }
  },
)

router.delete('/prompt-templates/:department', async (ctx) => {
  const department = ctx.params['department']
  try {
    const deleted = await deletePromptTemplateByDepartment(department)
    ctx.body = deleted
  } catch (error) {
    ctx.status = 404
    ctx.body = { error: error instanceof Error ? error.message : 'Unknown error' }
  }
})

router.get('/departments', (ctx) => {
  ctx.body = {
    supported: getSupportedDepartments(),
    note: 'Use POST /departments to add departments at runtime',
  }
})

router.post('/departments', (ctx) => {
  const body = (ctx.request.body ?? {}) as { department?: string }
  if (!body.department) {
    ctx.status = 400
    ctx.body = { error: 'department is required' }
    return
  }

  try {
    ctx.body = {
      supported: addDepartment(body.department),
      message: 'Department added. You can now create a prompt template for it.',
    }
  } catch (error) {
    ctx.status = 400
    ctx.body = { error: error instanceof Error ? error.message : 'Unknown error' }
  }
})

// Resend email notification for a review
router.post('/reviews/:id/resend-email', async (ctx) => {
  const reviewId = ctx.params['id']
  const { resendReviewEmail } = await import('./services/email.service')
  const prisma = (await import('@prisma/client')).PrismaClient
  const { PrismaPg } = await import('@prisma/adapter-pg')
  const { env } = await import('./config/env')

  const prismaClient = new prisma({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL })
  })

  try {
    const review = await prismaClient.review.findUnique({
      where: { id: reviewId },
    })

    if (!review) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Review not found' }
      return
    }

    if (!review.evaluation) {
      ctx.status = 400
      ctx.body = { success: false, error: 'Review has no evaluation content' }
      return
    }

    await resendReviewEmail(
      review.repoFullName,
      review.repoUrl,
      review.candidateName,
      review.evaluation,
    )

    ctx.body = { success: true, message: 'Email resent successfully' }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    ctx.status = 500
    ctx.body = { success: false, error: errorMessage }
  } finally {
    await prismaClient.$disconnect()
  }
})

// Generate markdown file for a review
router.post('/reviews/:id/generate-markdown', async (ctx) => {
  const reviewId = ctx.params['id']
  const { generateMarkdownFromReview } = await import('./services/email.service')

  try {
    const filePath = await generateMarkdownFromReview(reviewId)

    if (!filePath) {
      ctx.status = 400
      ctx.body = { success: false, error: 'Markdown generation is disabled or review not found' }
      return
    }

    ctx.body = { success: true, message: 'Markdown file generated', filePath }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    ctx.status = 500
    ctx.body = { success: false, error: errorMessage }
  }
})

app.use(router.routes())
app.use(router.allowedMethods())

// Graceful shutdown
async function shutdown(): Promise<void> {
  logger.info('Shutting down...')
  await prisma.$disconnect()
  process.exit(0)
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

app.listen(Number(env.PORT), () => {
  logger.info(`Server running on port ${env.PORT}`)
  void ensureDefaultPromptTemplates()
  startPoller()
})
