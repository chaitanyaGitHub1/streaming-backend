const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

/**
 * Generate an S3 pre-signed URL for direct client upload.
 * The client POSTs the file directly to S3 using this URL.
 */
async function getPresignedUploadUrl(key, contentType) {
  if (
    !process.env.AWS_ACCESS_KEY_ID ||
    process.env.AWS_ACCESS_KEY_ID === 'your_access_key'
  ) {
    // Return a stub in dev mode
    console.warn('[S3 DEV] AWS not configured — returning stub URL');
    return `https://stub-s3.example.com/${key}`;
  }

  const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET_NAME,
    Key: key,
    ContentType: contentType,
  });

  return getSignedUrl(s3Client, command, { expiresIn: 300 });
}

module.exports = { getPresignedUploadUrl };
