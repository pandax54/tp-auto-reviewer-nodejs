import { Score } from '@prisma/client'

const SCORE_MAP: Record<string, Score> = {
  no: Score.NO,
  'not sure': Score.NOT_SURE,
  yes: Score.YES,
  'strong yes': Score.STRONG_YES,
}

export function extractEvaluationScore(evaluation: string): Score | null {
  const normalized = evaluation.toLowerCase()
  const sectionMatch = normalized.match(
    /##\s*evaluation score[\s\S]*?\*\*`([^`]+)`\*\*/i,
  )

  if (!sectionMatch?.[1]) {
    return null
  }

  const key = sectionMatch[1].trim().toLowerCase()
  return SCORE_MAP[key] ?? null
}
