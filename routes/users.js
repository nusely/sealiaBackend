import express from 'express'
import { supabase } from '../config/supabase.js'

const router = express.Router()

// GET /api/users/profile - Get current user profile
router.get('/profile', async (req, res) => {
  try {
    const userId = req.user?.id
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const { data: user, error } = await supabase.instance
      .from('users')
      .select('*')
      .eq('id', userId)
      .single()

    if (error) {
      console.error('Error fetching user profile:', error)
      return res.status(500).json({ error: 'Failed to fetch user profile' })
    }

    if (!user) {
      return res.status(404).json({ error: 'User profile not found' })
    }

    res.json({ user })
  } catch (error) {
    console.error('User profile error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// PUT /api/users/profile - Update current user profile
router.put('/profile', async (req, res) => {
  try {
    const userId = req.user?.id
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const {
      first_name,
      last_name,
      business_name,
      sector_id,
      phone,
      city,
      state,
      country,
      preferred_contact
    } = req.body

    // Validate required fields
    if (!first_name || !last_name) {
      return res.status(400).json({ error: 'First name and last name are required' })
    }

    const { data, error } = await supabase.instance
      .from('users')
      .update({
        name: `${first_name} ${last_name}`,
        full_name: `${first_name} ${last_name}`,
        first_name,
        last_name,
        business_name: business_name || null,
        sector_id: sector_id === 'other' ? null : sector_id,
        phone: phone || null,
        city: city || null,
        state: state || null,
        country: country || null,
        preferred_contact: preferred_contact || 'email',
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select()

    if (error) {
      console.error('Error updating user profile:', error)
      return res.status(500).json({ error: 'Failed to update user profile' })
    }

    res.json({ 
      message: 'Profile updated successfully',
      user: data[0]
    })
  } catch (error) {
    console.error('User profile update error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// GET /api/users/verify-email - Verify email address
router.post('/verify-email', async (req, res) => {
  try {
    const { email } = req.body

    if (!email) {
      return res.status(400).json({ error: 'Email is required' })
    }

    // Check if email already exists
    const { data: existingUser, error: checkError } = await supabase.instance
      .from('users')
      .select('id, email')
      .eq('email', email)
      .single()

    if (checkError && checkError.code !== 'PGRST116') {
      console.error('Error checking email:', checkError)
      return res.status(500).json({ error: 'Failed to verify email' })
    }

    if (existingUser) {
      return res.status(409).json({ error: 'Email already exists' })
    }

    res.json({ message: 'Email is available' })
  } catch (error) {
    console.error('Email verification error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router


