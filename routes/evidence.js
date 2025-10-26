import express from 'express'
import { initializeSupabase } from '../utils/supabase.js'
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import crypto from 'crypto'

const router = express.Router()

// Initialize Cloudflare R2 client
const r2Client = new S3Client({
  region: 'auto',
  endpoint: process.env.CLOUDFLARE_R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
  }
})

// =====================================================
// EVIDENCE CAPTURE ROUTES
// =====================================================

// Capture screenshot evidence
router.post('/screenshot', async (req, res) => {
  try {
    const { 
      agreementId, 
      screenshotData, 
      conversationData, 
      deviceInfo,
      locationInfo 
    } = req.body
    
    if (!agreementId || !screenshotData) {
      return res.status(400).json({ error: 'Missing agreementId or screenshotData' })
    }
    
    // Generate unique filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `evidence-${agreementId}-${timestamp}.png`
    
    // Convert base64 to buffer
    const imageBuffer = Buffer.from(screenshotData.split(',')[1], 'base64')
    
    // Upload to Cloudflare R2
    const uploadResult = await uploadToR2(filename, imageBuffer, 'image/png')
    
    if (!uploadResult.success) {
      return res.status(500).json({ error: 'Failed to upload screenshot' })
    }
    
    // Store evidence record
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .insert({
        agreement_id: agreementId,
        evidence_type: 'screenshot',
        storage_key: filename,
        storage_url: uploadResult.url,
        file_size: imageBuffer.length,
        mime_type: 'image/png',
        metadata: {
          device_info: deviceInfo,
          location_info: locationInfo,
          conversation_data: conversationData,
          captured_at: new Date().toISOString()
        },
        retention_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) // 90 days
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing evidence:', error)
      return res.status(500).json({ error: 'Failed to store evidence record' })
    }
    
    res.json({ 
      success: true, 
      evidenceId: evidence.id,
      storageUrl: uploadResult.url,
      retentionDate: evidence.retention_date
    })
  } catch (error) {
    console.error('Error in screenshot capture:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Capture conversation evidence
router.post('/conversation', async (req, res) => {
  try {
    const { 
      agreementId, 
      conversationText, 
      whatsappMessageId,
      senderPhone,
      messageContent,
      messageTimestamp,
      deviceInfo,
      locationInfo 
    } = req.body
    
    if (!agreementId || !conversationText) {
      return res.status(400).json({ error: 'Missing agreementId or conversationText' })
    }
    
    // Generate unique filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `conversation-${agreementId}-${timestamp}.json`
    
    // Create conversation data
    const conversationData = {
      agreement_id: agreementId,
      conversation_text: conversationText,
      whatsapp_message_id: whatsappMessageId,
      sender_phone: senderPhone,
      message_content: messageContent,
      message_timestamp: messageTimestamp,
      device_info: deviceInfo,
      location_info: locationInfo,
      captured_at: new Date().toISOString()
    }
    
    // Convert to JSON buffer
    const jsonBuffer = Buffer.from(JSON.stringify(conversationData, null, 2))
    
    // Upload to Cloudflare R2
    const uploadResult = await uploadToR2(filename, jsonBuffer, 'application/json')
    
    if (!uploadResult.success) {
      return res.status(500).json({ error: 'Failed to upload conversation' })
    }
    
    // Store evidence record
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .insert({
        agreement_id: agreementId,
        evidence_type: 'conversation',
        storage_key: filename,
        storage_url: uploadResult.url,
        file_size: jsonBuffer.length,
        mime_type: 'application/json',
        metadata: {
          device_info: deviceInfo,
          location_info: locationInfo,
          whatsapp_message_id: whatsappMessageId,
          sender_phone: senderPhone,
          captured_at: new Date().toISOString()
        },
        retention_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) // 90 days
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing evidence:', error)
      return res.status(500).json({ error: 'Failed to store evidence record' })
    }
    
    // Also store in communication_evidence table
    const { error: commError } = await initializeSupabase()
      .from('communication_evidence')
      .insert({
        agreement_id: agreementId,
        conversation_screenshot_url: uploadResult.url,
        conversation_text: conversationText,
        whatsapp_message_id: whatsappMessageId,
        sender_phone: senderPhone,
        message_content: messageContent,
        message_timestamp: messageTimestamp,
        evidence_metadata: {
          device_info: deviceInfo,
          location_info: locationInfo,
          captured_at: new Date().toISOString()
        }
      })
    
    if (commError) {
      console.error('Error storing communication evidence:', commError)
    }
    
    res.json({ 
      success: true, 
      evidenceId: evidence.id,
      storageUrl: uploadResult.url,
      retentionDate: evidence.retention_date
    })
  } catch (error) {
    console.error('Error in conversation capture:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Capture device fingerprint
router.post('/device-fingerprint', async (req, res) => {
  try {
    const { 
      agreementId, 
      deviceInfo, 
      locationInfo,
      securityAnalysis 
    } = req.body
    
    if (!agreementId || !deviceInfo) {
      return res.status(400).json({ error: 'Missing agreementId or deviceInfo' })
    }
    
    // Generate device fingerprint hash
    const fingerprintData = {
      user_agent: deviceInfo.userAgent,
      screen: deviceInfo.screen,
      platform: deviceInfo.platform,
      language: deviceInfo.language,
      timezone: deviceInfo.timezone,
      location: locationInfo,
      timestamp: new Date().toISOString()
    }
    
    const fingerprintHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(fingerprintData))
      .digest('hex')
    
    // Store device fingerprint
    const { data: fingerprint, error } = await initializeSupabase()
      .from('device_fingerprints')
      .insert({
        agreement_id: agreementId,
        device_info: deviceInfo,
        fingerprint_hash: fingerprintHash,
        security_analysis: securityAnalysis || {}
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing device fingerprint:', error)
      return res.status(500).json({ error: 'Failed to store device fingerprint' })
    }
    
    res.json({ 
      success: true, 
      fingerprintId: fingerprint.id,
      fingerprintHash: fingerprintHash
    })
  } catch (error) {
    console.error('Error in device fingerprint capture:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get evidence for agreement
router.get('/agreement/:agreementId', async (req, res) => {
  try {
    const { agreementId } = req.params
    
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .select('*')
      .eq('agreement_id', agreementId)
      .order('created_at', { ascending: false })
    
    if (error) {
      console.error('Error fetching evidence:', error)
      return res.status(500).json({ error: 'Failed to fetch evidence' })
    }
    
    res.json({ evidence })
  } catch (error) {
    console.error('Error in get evidence:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Download evidence file
router.get('/download/:evidenceId', async (req, res) => {
  try {
    const { evidenceId } = req.params
    
    // Get evidence record
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .select('*')
      .eq('id', evidenceId)
      .single()
    
    if (error || !evidence) {
      return res.status(404).json({ error: 'Evidence not found' })
    }
    
    // Download from Cloudflare R2
    const downloadResult = await downloadFromR2(evidence.storage_key)
    
    if (!downloadResult.success) {
      return res.status(500).json({ error: 'Failed to download evidence' })
    }
    
    res.setHeader('Content-Type', evidence.mime_type)
    res.setHeader('Content-Disposition', `attachment; filename="${evidence.storage_key}"`)
    res.send(downloadResult.data)
  } catch (error) {
    console.error('Error in download evidence:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Delete evidence (for cleanup)
router.delete('/:evidenceId', async (req, res) => {
  try {
    const { evidenceId } = req.params
    
    // Get evidence record
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .select('*')
      .eq('id', evidenceId)
      .single()
    
    if (error || !evidence) {
      return res.status(404).json({ error: 'Evidence not found' })
    }
    
    // Delete from Cloudflare R2
    const deleteResult = await deleteFromR2(evidence.storage_key)
    
    if (!deleteResult.success) {
      console.error('Failed to delete from R2:', deleteResult.error)
    }
    
    // Delete from database
    const { error: dbError } = await initializeSupabase()
      .from('evidence_logs')
      .delete()
      .eq('id', evidenceId)
    
    if (dbError) {
      console.error('Error deleting evidence from database:', dbError)
      return res.status(500).json({ error: 'Failed to delete evidence from database' })
    }
    
    res.json({ success: true, message: 'Evidence deleted successfully' })
  } catch (error) {
    console.error('Error in delete evidence:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// =====================================================
// CLOUDFLARE R2 UTILITY FUNCTIONS
// =====================================================

// Upload file to Cloudflare R2
async function uploadToR2(filename, buffer, mimeType) {
  try {
    const command = new PutObjectCommand({
      Bucket: process.env.CLOUDFLARE_R2_BUCKET_NAME,
      Key: `evidence/${filename}`,
      Body: buffer,
      ContentType: mimeType,
      Metadata: {
        'uploaded-at': new Date().toISOString(),
        'sealia-evidence': 'true'
      }
    })
    
    await r2Client.send(command)
    
    const url = `${process.env.CLOUDFLARE_R2_PUBLIC_URL}/evidence/${filename}`
    
    return { success: true, url }
  } catch (error) {
    console.error('Error uploading to R2:', error)
    return { success: false, error: error.message }
  }
}

// Download file from Cloudflare R2
async function downloadFromR2(key) {
  try {
    const command = new GetObjectCommand({
      Bucket: process.env.CLOUDFLARE_R2_BUCKET_NAME,
      Key: key
    })
    
    const response = await r2Client.send(command)
    const data = await response.Body.transformToByteArray()
    
    return { success: true, data: Buffer.from(data) }
  } catch (error) {
    console.error('Error downloading from R2:', error)
    return { success: false, error: error.message }
  }
}

// Delete file from Cloudflare R2
async function deleteFromR2(key) {
  try {
    const command = new DeleteObjectCommand({
      Bucket: process.env.CLOUDFLARE_R2_BUCKET_NAME,
      Key: key
    })
    
    await r2Client.send(command)
    
    return { success: true }
  } catch (error) {
    console.error('Error deleting from R2:', error)
    return { success: false, error: error.message }
  }
}

// =====================================================
// EVIDENCE CLEANUP FUNCTIONS
// =====================================================

// Get evidence ready for cleanup
export async function getEvidenceForCleanup() {
  try {
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .select('*')
      .lte('retention_date', new Date().toISOString())
      .order('retention_date', { ascending: true })
    
    if (error) {
      console.error('Error fetching evidence for cleanup:', error)
      return []
    }
    
    return evidence || []
  } catch (error) {
    console.error('Error in getEvidenceForCleanup:', error)
    return []
  }
}

// Clean up expired evidence
export async function cleanupExpiredEvidence() {
  try {
    const evidenceToCleanup = await getEvidenceForCleanup()
    let cleanedCount = 0
    
    for (const evidence of evidenceToCleanup) {
      try {
        // Delete from Cloudflare R2
        const deleteResult = await deleteFromR2(evidence.storage_key)
        
        if (deleteResult.success) {
          // Delete from database
          const { error } = await initializeSupabase()
            .from('evidence_logs')
            .delete()
            .eq('id', evidence.id)
          
          if (!error) {
            cleanedCount++
            console.log(`Cleaned up evidence: ${evidence.storage_key}`)
          }
        }
      } catch (error) {
        console.error(`Error cleaning up evidence ${evidence.id}:`, error)
      }
    }
    
    return { cleanedCount, totalFound: evidenceToCleanup.length }
  } catch (error) {
    console.error('Error in cleanupExpiredEvidence:', error)
    return { cleanedCount: 0, totalFound: 0 }
  }
}

export default router
