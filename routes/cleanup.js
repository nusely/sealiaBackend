import express from 'express'
import { initializeSupabase } from '../utils/supabase.js'
import { cleanupExpiredEvidence } from './evidence.js'
import cron from 'node-cron'

const router = express.Router()

// =====================================================
// CLEANUP SYSTEM ROUTES
// =====================================================

// Get cleanup status for user
router.get('/status/:userId', async (req, res) => {
  try {
    const { userId } = req.params
    
    // Get agreements with evidence approaching cleanup
    const { data: agreements, error } = await initializeSupabase()
      .from('agreements')
      .select(`
        id,
        title,
        evidence_cleanup_date,
        evidence_logs (
          id,
          evidence_type,
          created_at,
          retention_date
        )
      `)
      .eq('creator_id', userId)
      .not('evidence_cleanup_date', 'is', null)
      .order('evidence_cleanup_date', { ascending: true })
    
    if (error) {
      console.error('Error fetching cleanup status:', error)
      return res.status(500).json({ error: 'Failed to fetch cleanup status' })
    }
    
    // Categorize by cleanup timeline
    const now = new Date()
    const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    
    const status = {
      immediate: [], // Cleanup in 7 days
      warning: [],   // Cleanup in 30 days
      future: [],    // Cleanup beyond 30 days
      total: agreements.length
    }
    
    agreements.forEach(agreement => {
      const cleanupDate = new Date(agreement.evidence_cleanup_date)
      
      if (cleanupDate <= sevenDays) {
        status.immediate.push(agreement)
      } else if (cleanupDate <= thirtyDays) {
        status.warning.push(agreement)
      } else {
        status.future.push(agreement)
      }
    })
    
    res.json({ status })
  } catch (error) {
    console.error('Error in get cleanup status:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get evidence for download before cleanup
router.get('/download/:agreementId', async (req, res) => {
  try {
    const { agreementId } = req.params
    
    // Get all evidence for this agreement
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .select('*')
      .eq('agreement_id', agreementId)
      .order('created_at', { ascending: false })
    
    if (error) {
      console.error('Error fetching evidence for download:', error)
      return res.status(500).json({ error: 'Failed to fetch evidence' })
    }
    
    // Create download package
    const downloadPackage = {
      agreement_id: agreementId,
      evidence_count: evidence.length,
      total_size: evidence.reduce((sum, item) => sum + (item.file_size || 0), 0),
      evidence: evidence.map(item => ({
        id: item.id,
        type: item.evidence_type,
        created_at: item.created_at,
        retention_date: item.retention_date,
        download_url: item.storage_url
      })),
      generated_at: new Date().toISOString()
    }
    
    res.json({ downloadPackage })
  } catch (error) {
    console.error('Error in get evidence download:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Extend evidence retention
router.post('/extend/:agreementId', async (req, res) => {
  try {
    const { agreementId } = req.params
    const { extensionDays = 30 } = req.body
    
    if (extensionDays < 1 || extensionDays > 365) {
      return res.status(400).json({ error: 'Extension must be between 1 and 365 days' })
    }
    
    // Update agreement cleanup date
    const newCleanupDate = new Date(Date.now() + extensionDays * 24 * 60 * 60 * 1000)
    
    const { error: agreementError } = await initializeSupabase()
      .from('agreements')
      .update({ evidence_cleanup_date: newCleanupDate })
      .eq('id', agreementId)
    
    if (agreementError) {
      console.error('Error updating agreement cleanup date:', agreementError)
      return res.status(500).json({ error: 'Failed to update cleanup date' })
    }
    
    // Update evidence retention dates
    const { error: evidenceError } = await initializeSupabase()
      .from('evidence_logs')
      .update({ retention_date: newCleanupDate })
      .eq('agreement_id', agreementId)
    
    if (evidenceError) {
      console.error('Error updating evidence retention:', evidenceError)
      return res.status(500).json({ error: 'Failed to update evidence retention' })
    }
    
    res.json({ 
      success: true, 
      newCleanupDate: newCleanupDate,
      extensionDays 
    })
  } catch (error) {
    console.error('Error in extend retention:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Manual cleanup trigger
router.post('/trigger', async (req, res) => {
  try {
    const { agreementId } = req.body
    
    if (agreementId) {
      // Cleanup specific agreement
      const result = await cleanupAgreementEvidence(agreementId)
      res.json({ 
        success: true, 
        agreementId,
        cleanedCount: result.cleanedCount 
      })
    } else {
      // Cleanup all expired evidence
      const result = await cleanupExpiredEvidence()
      res.json({ 
        success: true, 
        cleanedCount: result.cleanedCount,
        totalFound: result.totalFound 
      })
    }
  } catch (error) {
    console.error('Error in manual cleanup trigger:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// =====================================================
// CLEANUP SYSTEM FUNCTIONS
// =====================================================

// Cleanup evidence for specific agreement
async function cleanupAgreementEvidence(agreementId) {
  try {
    // Get all evidence for this agreement
    const { data: evidence, error } = await initializeSupabase()
      .from('evidence_logs')
      .select('*')
      .eq('agreement_id', agreementId)
    
    if (error) {
      console.error('Error fetching evidence for cleanup:', error)
      return { cleanedCount: 0 }
    }
    
    let cleanedCount = 0
    
    for (const item of evidence) {
      try {
        // Delete from Cloudflare R2 (if implemented)
        // const deleteResult = await deleteFromR2(item.storage_key)
        
        // Delete from database
        const { error: deleteError } = await initializeSupabase()
          .from('evidence_logs')
          .delete()
          .eq('id', item.id)
        
        if (!deleteError) {
          cleanedCount++
          console.log(`Cleaned up evidence: ${item.storage_key}`)
        }
      } catch (error) {
        console.error(`Error cleaning up evidence ${item.id}:`, error)
      }
    }
    
    // Update agreement
    await initializeSupabase()
      .from('agreements')
      .update({ 
        evidence_cleanup_date: null,
        evidence_storage_url: null 
      })
      .eq('id', agreementId)
    
    return { cleanedCount }
  } catch (error) {
    console.error('Error in cleanupAgreementEvidence:', error)
    return { cleanedCount: 0 }
  }
}

// Send cleanup notifications
async function sendCleanupNotifications() {
  try {
    const now = new Date()
    const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    
    // Get agreements with evidence approaching cleanup
    const { data: agreements, error } = await initializeSupabase()
      .from('agreements')
      .select(`
        id,
        title,
        creator_id,
        evidence_cleanup_date,
        users!agreements_creator_id_fkey (
          id,
          email,
          full_name,
          notification_preferences
        )
      `)
      .not('evidence_cleanup_date', 'is', null)
      .lte('evidence_cleanup_date', thirtyDays)
      .order('evidence_cleanup_date', { ascending: true })
    
    if (error) {
      console.error('Error fetching agreements for notifications:', error)
      return
    }
    
    for (const agreement of agreements) {
      const cleanupDate = new Date(agreement.evidence_cleanup_date)
      const user = agreement.users
      
      if (!user) continue
      
      // Check if user wants notifications
      const prefs = user.notification_preferences || {}
      if (!prefs.evidence_cleanup) continue
      
      // Determine notification type
      let notificationType = 'evidence_cleanup_warning'
      let title = 'Evidence Cleanup Warning'
      let message = `Evidence for agreement "${agreement.title}" will be cleaned up in 30 days.`
      
      if (cleanupDate <= sevenDays) {
        notificationType = 'evidence_cleanup_final'
        title = 'Evidence Cleanup Final Warning'
        message = `Evidence for agreement "${agreement.title}" will be cleaned up in 7 days.`
      }
      
      // Check if notification already sent
      const { data: existingNotification } = await initializeSupabase()
        .from('cleanup_notifications')
        .select('id')
        .eq('agreement_id', agreement.id)
        .eq('notification_type', notificationType)
        .single()
      
      if (existingNotification) continue
      
      // Create notification
      const { error: notificationError } = await initializeSupabase()
        .from('notifications')
        .insert({
          user_id: user.id,
          type: notificationType,
          title: title,
          message: message,
          data: {
            agreement_id: agreement.id,
            agreement_title: agreement.title,
            cleanup_date: agreement.evidence_cleanup_date
          }
        })
      
      if (notificationError) {
        console.error('Error creating notification:', notificationError)
        continue
      }
      
      // Create cleanup notification record
      await initializeSupabase()
        .from('cleanup_notifications')
        .insert({
          agreement_id: agreement.id,
          user_id: user.id,
          notification_type: notificationType,
          notification_method: prefs.email ? 'email' : 'whatsapp'
        })
      
      console.log(`Sent ${notificationType} for agreement ${agreement.id}`)
    }
  } catch (error) {
    console.error('Error in sendCleanupNotifications:', error)
  }
}

// =====================================================
// CRON JOB SCHEDULING
// =====================================================

// Schedule cleanup notifications (daily at 9 AM)
cron.schedule('0 9 * * *', async () => {
  console.log('Running daily cleanup notifications...')
  await sendCleanupNotifications()
})

// Schedule evidence cleanup (daily at 2 AM)
cron.schedule('0 2 * * *', async () => {
  console.log('Running daily evidence cleanup...')
  const result = await cleanupExpiredEvidence()
  console.log(`Cleaned up ${result.cleanedCount} evidence items`)
})

// =====================================================
// CLEANUP SYSTEM STATUS
// =====================================================

// Get system cleanup status
router.get('/system/status', async (req, res) => {
  try {
    const now = new Date()
    const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    
    // Get cleanup statistics
    const { data: stats, error } = await initializeSupabase()
      .from('agreements')
      .select(`
        id,
        evidence_cleanup_date,
        evidence_logs (
          id,
          file_size
        )
      `)
      .not('evidence_cleanup_date', 'is', null)
    
    if (error) {
      console.error('Error fetching cleanup stats:', error)
      return res.status(500).json({ error: 'Failed to fetch cleanup stats' })
    }
    
    const systemStatus = {
      totalAgreements: stats.length,
      immediateCleanup: stats.filter(a => new Date(a.evidence_cleanup_date) <= sevenDays).length,
      warningCleanup: stats.filter(a => {
        const date = new Date(a.evidence_cleanup_date)
        return date > sevenDays && date <= thirtyDays
      }).length,
      totalEvidenceSize: stats.reduce((sum, agreement) => {
        return sum + (agreement.evidence_logs?.reduce((logSum, log) => logSum + (log.file_size || 0), 0) || 0)
      }, 0),
      lastCleanup: new Date().toISOString() // This would be stored in a system table
    }
    
    res.json({ systemStatus })
  } catch (error) {
    console.error('Error in get system status:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
