import express from 'express'
import { supabase } from '../config/supabase.js'
import multer from 'multer'
import { uploadFile } from '../utils/r2-storage.js'

const router = express.Router()

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
})

// Middleware to authenticate user
const authenticateUser = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '')
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' })
    }

    // TODO: Verify JWT token
    // For now, extract user ID from token or use a placeholder
    req.user = { id: 'demo-user-id' } // This should be replaced with actual JWT verification
    
    next()
  } catch (error) {
    console.error('Authentication error:', error)
    res.status(401).json({ error: 'Invalid token' })
  }
}

// GET /api/profile - Get user profile
router.get('/', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id
    
    const { data, error } = await supabase.instance
      .from('users')
      .select('*')
      .eq('id', userId)
      .single()
    
    if (error) {
      console.error('Error fetching profile:', error)
      return res.status(500).json({ error: 'Failed to fetch profile' })
    }
    
    res.json({ profile: data })
  } catch (error) {
    console.error('Profile fetch error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// PUT /api/profile - Update user profile
router.put('/', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id
    const profileData = req.body
    
    // Remove fields that shouldn't be updated directly
    delete profileData.id
    delete profileData.created_at
    delete profileData.updated_at
    
    const { data, error } = await supabase.instance
      .from('users')
      .update(profileData)
      .eq('id', userId)
      .select()
      .single()
    
    if (error) {
      console.error('Error updating profile:', error)
      return res.status(500).json({ error: 'Failed to update profile' })
    }
    
    res.json({ profile: data })
  } catch (error) {
    console.error('Profile update error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// POST /api/profile/picture - Upload profile picture
router.post('/picture', authenticateUser, upload.single('profilePicture'), async (req, res) => {
  try {
    const userId = req.user.id
    
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' })
    }
    
    // Upload to Cloudflare R2
    const fileName = `profile-pictures/${userId}-${Date.now()}.${req.file.originalname.split('.').pop()}`
    const fileUrl = await uploadFile(req.file.buffer, fileName, req.file.mimetype)
    
    // Update profile_picture_url in users table
    const { data, error } = await supabase.instance
      .from('users')
      .update({ profile_picture_url: fileUrl })
      .eq('id', userId)
      .select()
      .single()
    
    if (error) {
      console.error('Error updating profile picture:', error)
      return res.status(500).json({ error: 'Failed to update profile picture' })
    }
    
    res.json({ profile: data, pictureUrl: fileUrl })
  } catch (error) {
    console.error('Profile picture upload error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
