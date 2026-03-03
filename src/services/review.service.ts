import { PrismaClient } from '@prisma/client'
import * as github from './github.service'
import * as ai from './ai.service'
import * as email from './email.service'
import * as slack from './slack.service'
import { readRepoAsContext } from '../utils/repo-reader'
import { logger } from '../utils/logger'
import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '../config/env'
import { extractEvaluationScore } from './score.service'
import { uploadRepoZip, uploadReviewMarkdown } from './s3.service'
import {
  assertSupportedDepartment,
  normalizeDepartment,
} from './prompt-template.service'
import { selectDepartmentFromRepoName } from './department-selector.service'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL })
})

export async function retryReview(
  reviewId: string,
  options?: { department?: string },
): Promise<any> {
  // Find the review
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
  })

  if (!review) {
    throw new Error('Review not found')
  }

  if (review.status !== 'FAILED') {
    throw new Error(`Review is not in FAILED state (current status: ${review.status})`)
  }

  const requestedDepartment = normalizeDepartment(options?.department)
  if (requestedDepartment) {
    assertSupportedDepartment(requestedDepartment)
  }
  const detectedDepartment = selectDepartmentFromRepoName(review.repoFullName).department

  logger.info(`Retrying failed review for ${review.repoFullName}`)

  // Reset the review status and clear error message
  await prisma.review.update({
    where: { id: review.id },
    data: {
      status: 'PENDING',
      errorMessage: null,
      ...(requestedDepartment
        ? { department: requestedDepartment }
        : review.department
          ? {}
          : detectedDepartment
            ? { department: detectedDepartment }
            : {}),
    },
  })

  let cloneDir: string | null = null

  try {
    // Step 1: Clone repo (skip invitation acceptance since it should already be accepted)
    await prisma.review.update({
      where: { id: review.id },
      data: { status: 'CLONING' },
    })

    logger.info(`Cloning ${review.repoFullName} for retry`)
    cloneDir = await github.cloneRepo(review.repoFullName)
    const repoZipS3URL = await uploadRepoZip(review.repoFullName, cloneDir)

    // Step 2: Read repo contents
    const repoContext = readRepoAsContext(cloneDir)
    logger.info(
      `Read ${repoContext.length} chars of context from ${review.repoFullName}`,
    )

    // Step 3: AI Review
    await prisma.review.update({
      where: { id: review.id },
      data: { status: 'REVIEWING' },
    })

    logger.info(`Reviewing ${review.repoFullName} with Claude (retry)`)
    const effectiveDepartment =
      requestedDepartment ?? review.department ?? detectedDepartment
    const evaluation = await ai.reviewRepo(
      repoContext,
      review.repoFullName,
      effectiveDepartment,
    )
    const score = extractEvaluationScore(evaluation)
    const markdownS3URL = await uploadReviewMarkdown(review.repoFullName, evaluation)

    // Step 4: Save result
    await prisma.review.update({
      where: { id: review.id },
      data: {
        status: 'COMPLETED',
        evaluation,
        score,
        markdownS3URL,
        repoZipS3URL,
        reviewedAt: new Date(),
      },
    })

    logger.info(`Review retry completed for ${review.repoFullName}`)

    // Step 5: Notify
    logger.info(`Sending notifications for ${review.repoFullName} (retry)`)

    try {
      await email.sendReviewEmail(
        review.repoFullName,
        review.repoUrl,
        review.candidateName,
        evaluation,
      )
    } catch (emailError) {
      logger.error(
        `Email notification failed for ${review.repoFullName}, continuing...`,
        emailError instanceof Error ? emailError.message : emailError,
      )
    }

    await slack.sendSlackNotification(
      review.repoFullName,
      review.repoUrl,
      review.candidateName,
      evaluation,
      score,
      markdownS3URL,
      repoZipS3URL,
      effectiveDepartment ?? null,
    )

    await prisma.review.update({
      where: { id: review.id },
      data: {
        status: 'NOTIFIED',
        notifiedAt: new Date(),
      },
    })

    logger.info(`Review retry complete for ${review.repoFullName}`)

    // Return the updated review
    return await prisma.review.findUnique({
      where: { id: review.id },
    })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    logger.error(`Review retry failed for ${review.repoFullName}: ${errorMessage}`)

    await prisma.review.update({
      where: { id: review.id },
      data: {
        status: 'FAILED',
        errorMessage,
      },
    })
    throw error
  } finally {
    // Cleanup cloned repo
    if (cloneDir) {
      github.cleanupClone(cloneDir)
    }
  }
}

export async function processInvitation(
  invitation: github.Invitation,
): Promise<void> {
  const { id, repository } = invitation
  const repoFullName = repository.full_name
  const repoUrl = repository.html_url
  const candidateName = repository.owner.login
  const selection = selectDepartmentFromRepoName(repoFullName)
  const detectedDepartment = normalizeDepartment(selection.department)
  if (detectedDepartment) {
    assertSupportedDepartment(detectedDepartment)
    logger.info(
      `Department "${detectedDepartment}" selected for ${repoFullName} using rule "${selection.rule}"`,
    )
  }

  // Check if already processed
  const existing = await prisma.review.findUnique({
    where: { repoFullName },
  })

  if (existing) {
    logger.info(`Repo ${repoFullName} already processed, skipping`)
    // Still accept the invitation to avoid it lingering
    try {
      await github.acceptInvitation(id)
    } catch {
      // Ignore — may already be accepted
    }
    return
  }

  // Create review record
  const review = await prisma.review.create({
    data: {
      repoFullName,
      repoUrl,
      invitationId: id,
      candidateName,
      status: 'PENDING',
      department: detectedDepartment,
    },
  })

  let cloneDir: string | null = null

  try {
    // Step 1: Accept invitation
    logger.info(`Accepting invitation for ${repoFullName}`)
    await github.acceptInvitation(id)

    // Small delay to ensure GitHub propagates the access
    await new Promise((resolve) => setTimeout(resolve, 3000))

    // Step 2: Clone repo
    await prisma.review.update({
      where: { id: review.id },
      data: { status: 'CLONING' },
    })

    logger.info(`Cloning ${repoFullName}`)
    cloneDir = await github.cloneRepo(repoFullName)
    const repoZipS3URL = await uploadRepoZip(repoFullName, cloneDir)

    // Step 3: Read repo contents
    const repoContext = readRepoAsContext(cloneDir)
    logger.info(
      `Read ${repoContext.length} chars of context from ${repoFullName}`,
    )

    // Step 4: AI Review
    await prisma.review.update({
      where: { id: review.id },
      data: { status: 'REVIEWING' },
    })

    logger.info(`Reviewing ${repoFullName} with Claude`)
    const evaluation = await ai.reviewRepo(repoContext, repoFullName, review.department)
    const score = extractEvaluationScore(evaluation)
    const markdownS3URL = await uploadReviewMarkdown(repoFullName, evaluation)

    // Step 5: Save result
    await prisma.review.update({
      where: { id: review.id },
      data: {
        status: 'COMPLETED',
        evaluation,
        score,
        markdownS3URL,
        repoZipS3URL,
        reviewedAt: new Date(),
      },
    })

    logger.info(`Review saved for ${repoFullName}`)

    // Step 6: Notify
    logger.info(`Sending notifications for ${repoFullName}`)

    try {
      await email.sendReviewEmail(
        repoFullName,
        repoUrl,
        candidateName,
        evaluation,
      )
    } catch (emailError) {
      logger.error(
        `Email notification failed for ${repoFullName}, continuing...`,
        emailError instanceof Error ? emailError.message : emailError,
      )
    }

    await slack.sendSlackNotification(
      repoFullName,
      repoUrl,
      candidateName,
      evaluation,
      score,
      markdownS3URL,
      repoZipS3URL,
      review.department ?? null,
    )

    await prisma.review.update({
      where: { id: review.id },
      data: {
        status: 'NOTIFIED',
        notifiedAt: new Date(),
      },
    })

    logger.info(`Review complete for ${repoFullName}`)
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    logger.error(`Review failed for ${repoFullName}: ${errorMessage}`)

    await prisma.review.update({
      where: { id: review.id },
      data: {
        status: 'FAILED',
        errorMessage,
      },
    })
  } finally {
    // Cleanup cloned repo
    if (cloneDir) {
      github.cleanupClone(cloneDir)
    }
  }
}
