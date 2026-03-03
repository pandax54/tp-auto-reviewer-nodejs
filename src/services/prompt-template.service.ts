import { PrismaClient } from '@prisma/client'
import fs from 'fs-extra'
import path from 'path'
import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '../config/env'
import { logger } from '../utils/logger'
import { uploadToS3PromptTemplate } from './prompt-template-storage.service'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
})

const runtimeDepartments = new Set(
  env.SUPPORTED_DEPARTMENTS.split(',')
    .map((department) => department.trim().toUpperCase())
    .filter(Boolean),
)

export function normalizeDepartment(input?: string | null): string | null {
  if (!input) return null
  return input.trim().toUpperCase()
}

export function getSupportedDepartments(): string[] {
  return Array.from(runtimeDepartments).sort()
}

export function addDepartment(input: string): string[] {
  const department = normalizeDepartment(input)
  if (!department) {
    throw new Error('Department is required')
  }
  runtimeDepartments.add(department)
  return getSupportedDepartments()
}

export function assertSupportedDepartment(department: string): void {
  const normalized = normalizeDepartment(department)
  if (!normalized) {
    throw new Error('Department is required')
  }

  if (!getSupportedDepartments().includes(normalized)) {
    throw new Error(
      `Unsupported department "${normalized}". Add it to SUPPORTED_DEPARTMENTS before using it.`,
    )
  }
}

export async function ensureDefaultPromptTemplates(): Promise<void> {
  const beTemplate = await prisma.prompt_template.findUnique({
    where: { department: 'BE' },
  })

  if (beTemplate) {
    return
  }

  const defaultPath = path.join(__dirname, '../prompts/tp-review.md')
  if (!(await fs.pathExists(defaultPath))) {
    logger.warn('Default prompt template file not found; skipping BE seed')
    return
  }

  const template = await fs.readFile(defaultPath, 'utf-8')
  const markdownS3URL = await uploadToS3PromptTemplate('BE', template)

  await prisma.prompt_template.create({
    data: {
      department: 'BE',
      template,
      markdownS3URL,
    },
  })

  logger.info('Seeded default BE prompt template')
}

export async function getPromptTemplateByDepartment(
  department?: string | null,
): Promise<string | null> {
  const normalized = normalizeDepartment(department)
  if (!normalized) {
    return null
  }

  const promptTemplate = await prisma.prompt_template.findUnique({
    where: { department: normalized },
  })

  return promptTemplate?.template ?? null
}

export async function listPromptTemplates() {
  return prisma.prompt_template.findMany({
    orderBy: { department: 'asc' },
  })
}

export async function createPromptTemplate(input: {
  department: string
  template: string
}) {
  const department = normalizeDepartment(input.department)
  if (!department) {
    throw new Error('Department is required')
  }
  assertSupportedDepartment(department)

  const existing = await prisma.prompt_template.findUnique({
    where: { department },
  })
  if (existing) {
    throw new Error(`Prompt template for ${department} already exists`)
  }

  const markdownS3URL = await uploadToS3PromptTemplate(department, input.template)
  return prisma.prompt_template.create({
    data: {
      department,
      template: input.template,
      markdownS3URL,
    },
  })
}

export async function updatePromptTemplateByDepartment(
  department: string,
  template: string,
) {
  const normalized = normalizeDepartment(department)
  if (!normalized) {
    throw new Error('Department is required')
  }
  assertSupportedDepartment(normalized)

  const markdownS3URL = await uploadToS3PromptTemplate(normalized, template)
  return prisma.prompt_template.update({
    where: { department: normalized },
    data: {
      template,
      ...(markdownS3URL ? { markdownS3URL } : {}),
    },
  })
}

export async function upsertPromptTemplateByDepartment(
  department: string,
  template: string,
) {
  const normalized = normalizeDepartment(department)
  if (!normalized) {
    throw new Error('Department is required')
  }
  assertSupportedDepartment(normalized)

  const markdownS3URL = await uploadToS3PromptTemplate(normalized, template)
  return prisma.prompt_template.upsert({
    where: { department: normalized },
    create: {
      department: normalized,
      template,
      markdownS3URL,
    },
    update: {
      template,
      ...(markdownS3URL ? { markdownS3URL } : {}),
    },
  })
}

export async function deletePromptTemplateByDepartment(department: string) {
  const normalized = normalizeDepartment(department)
  if (!normalized) {
    throw new Error('Department is required')
  }

  return prisma.prompt_template.delete({
    where: { department: normalized },
  })
}
