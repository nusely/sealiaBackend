import express from 'express'
import { supabase } from '../config/supabase.js'
import jwt from 'jsonwebtoken'

const router = express.Router()

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '')
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' })
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    req.userId = decoded.userId
    next()
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' })
  }
}

// Get user's verification method
router.get('/verification-method', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase.instance
      .from('users')
      .select('verification_method')
      .eq('id', req.userId)
      .single()

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch verification method' })
    }

    res.json({ 
      verification_method: data.verification_method || 'fingerprint' 
    })
  } catch (error) {
    console.error('Get verification method error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Update user's verification method
router.put('/verification-method', authenticateToken, async (req, res) => {
  try {
    const { verification_method } = req.body

    if (!verification_method || !['fingerprint', 'face-id', 'password'].includes(verification_method)) {
      return res.status(400).json({ error: 'Invalid verification method' })
    }

    // Update verification method using the database function
    const { data, error } = await supabase.instance
      .rpc('update_user_verification_method', {
        user_id: req.userId,
        new_method: verification_method
      })

    if (error) {
      return res.status(500).json({ error: 'Failed to update verification method' })
    }

    res.json({ 
      message: 'Verification method updated successfully',
      verification_method 
    })
  } catch (error) {
    console.error('Update verification method error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Business owner signs an agreement
router.post('/sign-agreement', authenticateToken, async (req, res) => {
  try {
    const { agreement_id, signature_data, verification_method } = req.body

    if (!agreement_id || !signature_data) {
      return res.status(400).json({ error: 'Missing required fields' })
    }

    // Get user's verification method
    const { data: userData, error: userError } = await supabase.instance
      .from('users')
      .select('verification_method')
      .eq('id', req.userId)
      .single()

    if (userError) {
      return res.status(500).json({ error: 'Failed to fetch user verification method' })
    }

    const userVerificationMethod = userData.verification_method || 'fingerprint'

    // Validate that the provided verification method matches user's preference
    if (verification_method && verification_method !== userVerificationMethod) {
      return res.status(400).json({ 
        error: 'Verification method mismatch',
        expected: userVerificationMethod,
        provided: verification_method
      })
    }

    // Create signature record
    const { data: signature, error: signatureError } = await supabase.instance
      .from('signatures')
      .insert({
        agreement_id,
        signer_id: req.userId,
        signature_type: userVerificationMethod,
        signature_hash: signature_data.hash,
        ip_address: req.ip,
        location: signature_data.location,
        signed_at: new Date().toISOString()
      })
      .select()
      .single()

    if (signatureError) {
      return res.status(500).json({ error: 'Failed to create signature' })
    }

    // Update agreement status to signed
    const { error: agreementError } = await supabase.instance
      .from('agreements')
      .update({ 
        status: 'signed',
        signed_at: new Date().toISOString()
      })
      .eq('id', agreement_id)

    if (agreementError) {
      return res.status(500).json({ error: 'Failed to update agreement status' })
    }

    // Log the signing activity
    await supabase.instance
      .from('business_activity_log')
      .insert({
        business_owner_id: req.userId,
        activity_type: 'agreement_signed',
        description: `Business owner signed agreement ${agreement_id} using ${userVerificationMethod}`,
        verification_method: userVerificationMethod,
        created_at: new Date().toISOString()
      })

    res.json({
      message: 'Agreement signed successfully',
      signature_id: signature.id,
      verification_method: userVerificationMethod
    })
  } catch (error) {
    console.error('Sign agreement error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get business owner's signing history
router.get('/signing-history', authenticateToken, async (req, res) => {
  try {
    const { data: signatures, error } = await supabase.instance
      .from('signatures')
      .select(`
        id,
        signature_type,
        signed_at,
        agreements (
          id,
          title,
          status
        )
      `)
      .eq('signer_id', req.userId)
      .order('signed_at', { ascending: false })

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch signing history' })
    }

    res.json({ signatures })
  } catch (error) {
    console.error('Get signing history error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router


