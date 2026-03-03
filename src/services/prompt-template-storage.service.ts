import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getS3BucketName, isS3Enabled, s3Client } from '../config/s3'
import { logger } from '../utils/logger'

export async function uploadToS3PromptTemplate(
  department: string,
  template: string,
): Promise<string | null> {
  if (!isS3Enabled()) {
    return null
  }

  const key = `prompt-templates/${department.toUpperCase()}/${Date.now()}.md`
  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: getS3BucketName(),
        Key: key,
        Body: template,
        ContentType: 'text/markdown; charset=utf-8',
      }),
    )
    return `https://${getS3BucketName()}.s3.amazonaws.com/${key}`
  } catch (error) {
    logger.error(
      `Failed to upload prompt template for ${department}:`,
      error instanceof Error ? error.message : error,
    )
    return null
  }
}
