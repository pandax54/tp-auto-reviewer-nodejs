import { Octokit } from '@octokit/rest'
import { execSync } from 'child_process'
import path from 'path'
import fs from 'fs-extra'
import { env } from '../config/env'
import { logger } from '../utils/logger'

const octokit = new Octokit({ auth: env.GITHUB_TOKEN })

export interface Invitation {
  id: number
  repository: {
    full_name: string
    html_url: string
    owner: {
      login: string
    }
  }
}

export async function getPendingInvitations(): Promise<Invitation[]> {
  try {
    const { data } =
      await octokit.rest.repos.listInvitationsForAuthenticatedUser()
    return data as unknown as Invitation[]
  } catch (error) {
    logger.error(
      'Failed to fetch pending invitations:',
      error instanceof Error ? error.message : error,
    )
    throw error
  }
}

export async function acceptInvitation(invitationId: number): Promise<void> {
  try {
    await octokit.rest.repos.acceptInvitationForAuthenticatedUser({
      invitation_id: invitationId,
    })
    logger.info(`Accepted invitation ${invitationId}`)
  } catch (error) {
    logger.error(
      `Failed to accept invitation ${invitationId}:`,
      error instanceof Error ? error.message : error,
    )
    throw error
  }
}

export async function cloneRepo(repoFullName: string): Promise<string> {
  const cloneDir = path.join('/tmp', 'reviews', repoFullName.replace('/', '_'))

  // Clean up if exists from previous attempt
  if (fs.existsSync(cloneDir)) {
    fs.removeSync(cloneDir)
  }

  // Ensure parent directory exists
  fs.ensureDirSync(path.dirname(cloneDir))

  const cloneUrl = `https://x-access-token:${env.GITHUB_TOKEN}@github.com/${repoFullName}.git`

  try {
    execSync(`git clone --depth 1 ${cloneUrl} ${cloneDir}`, {
      timeout: 120_000, // 2 min timeout
      stdio: 'pipe',
    })
    logger.info(`Cloned ${repoFullName} to ${cloneDir}`)
  } catch (error) {
    logger.error(
      `Failed to clone ${repoFullName}:`,
      error instanceof Error ? error.message : error,
    )
    throw new Error(`Clone failed for ${repoFullName}`)
  }

  return cloneDir
}

export function cleanupClone(cloneDir: string): void {
  try {
    if (fs.existsSync(cloneDir)) {
      fs.removeSync(cloneDir)
      logger.debug(`Cleaned up clone directory: ${cloneDir}`)
    }
  } catch (error) {
    logger.warn(
      `Failed to cleanup clone directory ${cloneDir}:`,
      error instanceof Error ? error.message : error,
    )
  }
}
