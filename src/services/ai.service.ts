import Anthropic from '@anthropic-ai/sdk'
import { env } from '../config/env'
import { logger } from '../utils/logger'
import { getPromptTemplateByDepartment } from './prompt-template.service'

const anthropic = new Anthropic({
  apiKey: env.ANTHROPIC_API_KEY,
})

export async function reviewRepo(
  repoContext: string,
  repoFullName: string,
  department?: string | null,
): Promise<string> {
  const promptTemplate = await getPromptTemplateByDepartment(department)
  const baseInstruction = promptTemplate
    ? `${promptTemplate}\n\n---\n\n`
    : ''

  logger.info(
    `Sending ${repoFullName} to Claude for review (context size: ${repoContext.length} chars, department: ${department ?? 'undefined'})`,
  )

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 8000,
      messages: [
        {
          role: 'user',
          content: `${baseInstruction}## Repository to Evaluate: ${repoFullName}

${repoContext}`,
        },
      ],
    })

    // Extract text from response
    const review = message.content
      .filter(
        (block): block is Anthropic.TextBlock => block.type === 'text',
      )
      .map((block) => block.text)
      .join('\n')

    logger.info(
      `Review completed for ${repoFullName} (${review.length} chars)`,
    )

    return review
  } catch (error) {
    logger.error(
      `Claude API error for ${repoFullName}:`,
      error instanceof Error ? error.message : error,
    )
    throw error
  }
}
