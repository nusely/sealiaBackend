import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { supabase } from '../config/supabase.js'

const router = express.Router()

// Middleware to check if Supabase is configured
const checkSupabaseConfig = (req, res, next) => {
  if (!supabase.instance) {
    return res.status(503).json({ 
      error: 'Service temporarily unavailable',
      message: 'Database configuration is not available'
    })
  }
  next()
}

// Debug endpoint
router.get('/debug', (req, res) => {
  res.json({
    supabaseConfigured: !!supabase.instance,
    supabaseUrl: process.env.SUPABASE_URL ? 'Present' : 'Missing',
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ? 'Present' : 'Missing'
  })
})

// Debug endpoint to check super admin user
router.get('/debug/superadmin', checkSupabaseConfig, async (req, res) => {
  try {
    // Check if super admin exists in auth.users
    const { data: authUser, error: authError } = await supabase.instance.auth.admin.listUsers()
    const superAdminAuth = authUser?.users?.find(user => user.email === 'superadmin@sealia.com')
    
    // Check if super admin exists in public.users
    const { data: publicUser, error: publicError } = await supabase.instance
      .from('users')
      .select('*')
      .eq('email', 'superadmin@sealia.com')
      .single()
    
    res.json({
      authUser: superAdminAuth ? {
        id: superAdminAuth.id,
        email: superAdminAuth.email,
        created_at: superAdminAuth.created_at
      } : null,
      publicUser: publicUser,
      authError: authError?.message,
      publicError: publicError?.message
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// Note: Registration is now handled directly by Supabase client in frontend
// This endpoint is kept for backward compatibility but should not be used
router.post('/register', checkSupabaseConfig, async (req, res) => {
  res.status(400).json({ 
    error: 'Registration is now handled by Supabase directly. Please use the frontend registration form.' 
  })
})

// Resend verification email (using Supabase's built-in method)
router.post('/resend-verification', checkSupabaseConfig, async (req, res) => {
  try {
    const { email } = req.body

    if (!email) {
      return res.status(400).json({ error: 'Email is required' })
    }

    // Use Supabase's built-in resend method
    const { error } = await supabase.instance.auth.resend({
      type: 'signup',
      email: email
    })

    if (error) {
      return res.status(400).json({ error: error.message })
    }

    res.json({
      message: 'Verification email sent successfully!'
    })
  } catch (error) {
    console.error('Resend verification error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Note: Login is now handled directly by Supabase client in frontend
// This endpoint is kept for backward compatibility but should not be used
router.post('/login', checkSupabaseConfig, async (req, res) => {
  res.status(400).json({ 
    error: 'Login is now handled by Supabase directly. Please use the frontend login form.' 
  })
})

// Logout user
router.post('/logout', async (req, res) => {
  try {
    const { error } = await supabase.instance.auth.signOut()
    
    if (error) {
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Logged out successfully' })
  } catch (error) {
    console.error('Logout error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Reset password
router.post('/reset-password', async (req, res) => {
  try {
    const { email } = req.body

    if (!email) {
      return res.status(400).json({ error: 'Email is required' })
    }

    const { error } = await supabase.instance.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.FRONTEND_URL}/reset-password`
    })

    if (error) {
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Password reset email sent' })
  } catch (error) {
    console.error('Password reset error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get current user
router.get('/me', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '')
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' })
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    
    // Get user from Supabase
    const { data: user, error } = await supabase.instance.auth.admin.getUserById(decoded.userId)
    
    if (error) {
      return res.status(401).json({ error: 'Invalid token' })
    }

    res.json({
      user: {
        id: user.user.id,
        email: user.user.email,
        name: user.user.user_metadata?.name
      }
    })
  } catch (error) {
    console.error('Get user error:', error)
    res.status(401).json({ error: 'Invalid token' })
  }
})

export default router
