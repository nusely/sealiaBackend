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

// Get all agreements for the authenticated user
router.get('/', authenticateToken, async (req, res) => {
  try {
    // For testing, return mock data
    const mockAgreements = [
      {
        id: 1,
        title: "Photography Service Contract",
        content: "Professional photography service agreement...",
        status: "signed",
        signer_name: "John Doe",
        signer_email: "john@example.com",
        signer_phone: "+1234567890",
        verification_id: "SEALIA-001",
        created_at: "2024-01-20T10:00:00Z",
        signed_at: "2024-01-21T14:30:00Z",
        expiration_date: "2024-02-20T10:00:00Z"
      },
      {
        id: 2,
        title: "Freelance Project Agreement",
        content: "Freelance work agreement...",
        status: "pending",
        signer_name: "Jane Smith",
        signer_email: "jane@example.com",
        signer_phone: "+1234567891",
        verification_id: "SEALIA-002",
        created_at: "2024-01-22T09:00:00Z",
        signed_at: null,
        expiration_date: "2024-02-22T09:00:00Z"
      }
    ]

    res.json({ agreements: mockAgreements })
  } catch (error) {
    console.error('Get agreements error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get a specific agreement
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params

    const { data: agreement, error } = await supabase.instance
      .from('agreements')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      return res.status(404).json({ error: 'Agreement not found' })
    }

    // Check if user has access to this agreement
    if (agreement.creator_id !== req.userId) {
      return res.status(403).json({ error: 'Access denied' })
    }

    res.json({ agreement })
  } catch (error) {
    console.error('Get agreement error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Create new agreement
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { title, content, signer_email, signer_name } = req.body

    if (!title || !content || !signer_email) {
      return res.status(400).json({ error: 'Missing required fields' })
    }

    // Generate verification ID
    const verification_id = require('crypto').randomBytes(16).toString('hex')

    const { data: agreement, error } = await supabase.instance
      .from('agreements')
      .insert({
        title,
        content,
        creator_id: req.userId,
        signer_email,
        signer_name: signer_name || signer_email,
        verification_id,
        status: 'pending'
      })
      .select()
      .single()

    if (error) {
      console.error('Create agreement error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.status(201).json({ agreement })
  } catch (error) {
    console.error('Create agreement error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Update agreement status
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params
    const { status } = req.body

    if (!['pending', 'signed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' })
    }

    const { data: agreement, error } = await supabase.instance
      .from('agreements')
      .update({ status })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return res.status(400).json({ error: error.message })
    }

    res.json({ agreement })
  } catch (error) {
    console.error('Update agreement error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Delete agreement
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params

    // Check if user is the creator
    const { data: agreement, error: fetchError } = await supabase.instance
      .from('agreements')
      .select('creator_id')
      .eq('id', id)
      .single()

    if (fetchError) {
      return res.status(404).json({ error: 'Agreement not found' })
    }

    if (agreement.creator_id !== req.userId) {
      return res.status(403).json({ error: 'Access denied' })
    }

    const { error } = await supabase.instance
      .from('agreements')
      .delete()
      .eq('id', id)

    if (error) {
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Agreement deleted successfully' })
  } catch (error) {
    console.error('Delete agreement error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
