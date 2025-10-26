import express from 'express'
import { supabase } from '../config/supabase.js'
import crypto from 'crypto'

const router = express.Router()

// Generate a random code for signing links
function generateRandomCode(length = 32) {
  return crypto.randomBytes(length).toString('hex').substring(0, length)
}

// POST /api/signing-links/generate - Generate a new signing link
router.post('/generate', async (req, res) => {
  try {
    const { agreementId, userType } = req.body
    
    if (!agreementId || !userType) {
      return res.status(400).json({ error: 'agreementId and userType are required' })
    }
    
    // Generate unique code
    const linkCode = generateRandomCode(32)
    
    // Create signing link with 30-second expiration
    const { data, error } = await supabase.instance
      .from('signing_links')
      .insert({
        agreement_id: agreementId,
        link_code: linkCode,
        link_type: 'signing',
        user_type: userType, // 'client' or 'witness'
        expires_at: new Date(Date.now() + 30 * 1000) // 30 seconds
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error creating signing link:', error)
      return res.status(500).json({ error: 'Failed to create signing link' })
    }
    
    res.json({
      success: true,
      link: {
        url: `https://app.sealia.com/sign/${linkCode}`,
        code: linkCode,
        expires_in: 30,
        expires_at: data.expires_at
      }
    })
  } catch (error) {
    console.error('Generate signing link error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// GET /api/signing-links/:code/verify - Verify if a signing link is valid
router.get('/:code/verify', async (req, res) => {
  try {
    const { code } = req.params
    
    const { data, error } = await supabase.instance
      .from('signing_links')
      .select('*')
      .eq('link_code', code)
      .single()
    
    if (error || !data) {
      return res.status(404).json({ 
        valid: false, 
        error: 'Link not found' 
      })
    }
    
    // Check if already used
    if (data.used_at) {
      return res.status(400).json({ 
        valid: false, 
        error: 'Link already used' 
      })
    }
    
    // Check if expired
    if (new Date() > new Date(data.expires_at)) {
      return res.status(400).json({ 
        valid: false, 
        error: 'Link expired' 
      })
    }
    
    // Return link info
    res.json({
      valid: true,
      agreement_id: data.agreement_id,
      user_type: data.user_type,
      expires_at: data.expires_at,
      expires_in: Math.max(0, Math.floor((new Date(data.expires_at) - new Date()) / 1000))
    })
  } catch (error) {
    console.error('Verify signing link error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// POST /api/signing-links/:code/use - Mark signing link as used
router.post('/:code/use', async (req, res) => {
  try {
    const { code } = req.params
    const { ip_address, location, device_info } = req.body
    
    // Mark as used
    const { data, error } = await supabase.instance
      .from('signing_links')
      .update({ 
        used_at: new Date(),
        ip_address,
        location,
        device_info
      })
      .eq('link_code', code)
      .select()
      .single()
    
    if (error) {
      console.error('Error marking link as used:', error)
      return res.status(500).json({ error: 'Failed to mark link as used' })
    }
    
    res.json({ success: true, agreement_id: data.agreement_id })
  } catch (error) {
    console.error('Use signing link error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// POST /api/signing-links/generate-verification - Generate permanent verification link
router.post('/generate-verification', async (req, res) => {
  try {
    const { agreementId } = req.body
    
    if (!agreementId) {
      return res.status(400).json({ error: 'agreementId is required' })
    }
    
    // Generate unique code
    const linkCode = generateRandomCode(24)
    
    // Create permanent verification link
    const { data, error } = await supabase.instance
      .from('signing_links')
      .insert({
        agreement_id: agreementId,
        link_code: linkCode,
        link_type: 'verification',
        user_type: 'public',
        expires_at: new Date('2099-12-31') // Effectively permanent
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error creating verification link:', error)
      return res.status(500).json({ error: 'Failed to create verification link' })
    }
    
    res.json({
      success: true,
      link: {
        url: `https://app.sealia.com/verify/${linkCode}`,
        code: linkCode
      }
    })
  } catch (error) {
    console.error('Generate verification link error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// GET /api/signing-links/verify/:code - Get verification info
router.get('/verify/:code', async (req, res) => {
  try {
    const { code } = req.params
    
    const { data, error } = await supabase.instance
      .from('signing_links')
      .select(`
        *,
        agreements (
          id,
          title,
          content,
          signer_name,
          signer_email,
          created_at,
          status
        )
      `)
      .eq('link_code', code)
      .eq('link_type', 'verification')
      .single()
    
    if (error || !data) {
      return res.status(404).json({ error: 'Verification link not found' })
    }
    
    res.json({
      success: true,
      agreement: data.agreements,
      verified: true
    })
  } catch (error) {
    console.error('Get verification error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
