import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'

// Cloudflare R2 configuration
const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.CLOUDFLARE_ACCESS_KEY_ID,
    secretAccessKey: process.env.CLOUDFLARE_SECRET_ACCESS_KEY
  }
})

const BUCKET_NAME = process.env.CLOUDFLARE_R2_BUCKET || 'sealia'
const CUSTOM_DOMAIN = process.env.CLOUDFLARE_CUSTOM_DOMAIN || ''

/**
 * Upload a file to Cloudflare R2
 * @param {Buffer} fileBuffer - The file buffer
 * @param {string} fileName - The file name/path
 * @param {string} contentType - The content type (e.g., 'image/jpeg')
 * @returns {Promise<string>} The public URL of the uploaded file
 */
export async function uploadFile(fileBuffer, fileName, contentType) {
  try {
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: fileName,
      Body: fileBuffer,
      ContentType: contentType
    })
    
    await r2Client.send(command)
    
    // Return public URL
    if (CUSTOM_DOMAIN) {
      return `${CUSTOM_DOMAIN}/${fileName}`
    } else {
      return `https://pub-${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.dev/${fileName}`
    }
  } catch (error) {
    console.error('Error uploading file to R2:', error)
    throw error
  }
}

/**
 * Delete a file from Cloudflare R2
 * @param {string} fileName - The file name/path to delete
 */
export async function deleteFile(fileName) {
  try {
    const command = new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: fileName
    })
    
    await r2Client.send(command)
  } catch (error) {
    console.error('Error deleting file from R2:', error)
    throw error
  }
}

/**
 * Get a file from Cloudflare R2
 * @param {string} fileName - The file name/path
 * @returns {Promise<Buffer>} The file buffer
 */
export async function getFile(fileName) {
  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: fileName
    })
    
    const response = await r2Client.send(command)
    const chunks = []
    
    for await (const chunk of response.Body) {
      chunks.push(chunk)
    }
    
    return Buffer.concat(chunks)
  } catch (error) {
    console.error('Error getting file from R2:', error)
    throw error
  }
}
