import { S3Client } from '@aws-sdk/client-s3'
import { env } from './env'

const s3Enabled =
  env.ENABLE_S3_STORAGE === 'true' &&
  Boolean(env.AWS_S3_BUCKET) &&
  Boolean(env.AWS_ACCESS_KEY_ID) &&
  Boolean(env.AWS_SECRET_ACCESS_KEY)

export function isS3Enabled(): boolean {
  return s3Enabled
}

export function getS3BucketName(): string {
  if (!env.AWS_S3_BUCKET) {
    throw new Error('AWS_S3_BUCKET is required when S3 is enabled')
  }
  return env.AWS_S3_BUCKET
}

export const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials:
    env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        }
      : undefined,
})
