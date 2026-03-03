import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import fs from 'fs-extra'
import path from 'path'
import { execFileSync } from 'child_process'
import { getS3BucketName, isS3Enabled, s3Client } from '../config/s3'
import { logger } from '../utils/logger'

function getObjectUrl(key: string): string {
  const bucket = getS3BucketName()
  return `https://${bucket}.s3.amazonaws.com/${key}`
}

async function uploadToS3(
  key: string,
  body: string | Buffer,
  contentType: string,
): Promise<string | null> {
  if (!isS3Enabled()) {
    return null
  }

  await s3Client.send(
    new PutObjectCommand({
      Bucket: getS3BucketName(),
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  )

  return getObjectUrl(key)
}

export async function uploadReviewMarkdown(
  repoFullName: string,
  evaluation: string,
): Promise<string | null> {
  try {
    const safeRepo = repoFullName.replace('/', '_')
    const key = `reviews/${safeRepo}/${Date.now()}-evaluation.md`
    return await uploadToS3(key, evaluation, 'text/markdown; charset=utf-8')
  } catch (error) {
    logger.error(
      `Failed to upload markdown for ${repoFullName}:`,
      error instanceof Error ? error.message : error,
    )
    return null
  }
}

export async function uploadRepoZip(
  repoFullName: string,
  cloneDir: string,
): Promise<string | null> {
  if (!isS3Enabled()) {
    return null
  }

  const safeRepo = repoFullName.replace('/', '_')
  const zipDir = path.join('/tmp', 'review-zips')
  const zipPath = path.join(zipDir, `${safeRepo}-${Date.now()}.zip`)

  try {
    await fs.ensureDir(zipDir)
    execFileSync('zip', ['-r', zipPath, '.'], { cwd: cloneDir, stdio: 'pipe' })
    const bytes = await fs.readFile(zipPath)
    const key = `repos/${safeRepo}/${path.basename(zipPath)}`
    return await uploadToS3(key, bytes, 'application/zip')
  } catch (error) {
    logger.error(
      `Failed to upload repository zip for ${repoFullName}:`,
      error instanceof Error ? error.message : error,
    )
    return null
  } finally {
    if (await fs.pathExists(zipPath)) {
      await fs.remove(zipPath)
    }
  }
}

function extractS3KeyFromUrl(url: string): string {
  const marker = '.amazonaws.com/'
  const markerIndex = url.indexOf(marker)
  if (markerIndex === -1) {
    throw new Error(`Invalid S3 URL format: ${url}`)
  }

  return url.slice(markerIndex + marker.length)
}

export async function downloadMarkdownFromS3(markdownS3URL: string): Promise<string> {
  if (!isS3Enabled()) {
    throw new Error('S3 storage is disabled')
  }

  const key = extractS3KeyFromUrl(markdownS3URL)
  const result = await s3Client.send(
    new GetObjectCommand({
      Bucket: getS3BucketName(),
      Key: key,
    }),
  )

  return await result.Body?.transformToString('utf-8')!
}

export async function downloadRepoZipFromS3(
  repoZipS3URL: string,
  outputDir = path.join('/tmp', 'review-downloads'),
): Promise<string> {
  if (!isS3Enabled()) {
    throw new Error('S3 storage is disabled')
  }

  const key = extractS3KeyFromUrl(repoZipS3URL)
  const result = await s3Client.send(
    new GetObjectCommand({
      Bucket: getS3BucketName(),
      Key: key,
    }),
  )

  const bytes = Buffer.from(await result.Body?.transformToByteArray()!)
  await fs.ensureDir(outputDir)

  const filePath = path.join(outputDir, path.basename(key))
  await fs.writeFile(filePath, bytes)

  return filePath
}
