import express from 'express'
import { supabase } from '../config/supabase.js'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'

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
    req.userEmail = decoded.email
    next()
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' })
  }
}

// Create signature for an agreement
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { agreement_id, signature_type, signature_data, location, ip_address } = req.body

    if (!agreement_id || !signature_type || !signature_data) {
      return res.status(400).json({ error: 'Missing required fields' })
    }

    // Verify the agreement exists and user is authorized to sign
    const { data: agreement, error: agreementError } = await supabase
      .from('agreements')
      .select('*')
      .eq('id', agreement_id)
      .single()

    if (agreementError) {
      return res.status(404).json({ error: 'Agreement not found' })
    }

    // Check if user is the signer
    if (agreement.signer_email !== req.userEmail) {
      return res.status(403).json({ error: 'You are not authorized to sign this agreement' })
    }

    // Check if agreement is still pending
    if (agreement.status !== 'pending') {
      return res.status(400).json({ error: 'Agreement is no longer pending' })
    }

    // Hash the signature data for security
    const signature_hash = crypto.createHash('sha256').update(signature_data).digest('hex')

    // Create signature record
    const { data: signature, error: signatureError } = await supabase
      .from('signatures')
      .insert({
        agreement_id,
        signer_id: req.userId,
        signature_type,
        signature_hash,
        ip_address,
        location
      })
      .select()
      .single()

    if (signatureError) {
      return res.status(400).json({ error: signatureError.message })
    }

    // Update agreement status to signed
    const { error: updateError } = await supabase
      .from('agreements')
      .update({ status: 'signed' })
      .eq('id', agreement_id)

    if (updateError) {
      return res.status(400).json({ error: updateError.message })
    }

    res.status(201).json(signature)
  } catch (error) {
    console.error('Create signature error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get signatures for an agreement
router.get('/agreement/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params

    // Check if user has access to this agreement
    const { data: agreement, error: agreementError } = await supabase
      .from('agreements')
      .select('creator_id, signer_email')
      .eq('id', id)
      .single()

    if (agreementError) {
      return res.status(404).json({ error: 'Agreement not found' })
    }

    if (agreement.creator_id !== req.userId && agreement.signer_email !== req.userEmail) {
      return res.status(403).json({ error: 'Access denied' })
    }

    const { data: signatures, error } = await supabase
      .from('signatures')
      .select(`
        *,
        signer:users!signatures_signer_id_fkey(name, email)
      `)
      .eq('agreement_id', id)
      .order('signed_at', { ascending: false })

    if (error) {
      return res.status(400).json({ error: error.message })
    }

    res.json(signatures)
  } catch (error) {
    console.error('Get signatures error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Verify signature authenticity
router.post('/verify', async (req, res) => {
  try {
    const { signature_hash, agreement_id } = req.body

    if (!signature_hash || !agreement_id) {
      return res.status(400).json({ error: 'Missing required fields' })
    }

    const { data: signature, error } = await supabase
      .from('signatures')
      .select(`
        *,
        agreement:agreements!signatures_agreement_id_fkey(*),
        signer:users!signatures_signer_id_fkey(name, email)
      `)
      .eq('signature_hash', signature_hash)
      .eq('agreement_id', agreement_id)
      .single()

    if (error) {
      return res.status(404).json({ error: 'Signature not found' })
    }

    res.json({
      valid: true,
      signature,
      verified_at: new Date().toISOString()
    })
  } catch (error) {
    console.error('Verify signature error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
