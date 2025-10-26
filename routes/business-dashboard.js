import express from 'express'
import { supabase } from '../config/supabase.js'

const router = express.Router()

// Middleware to check authentication
const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' })
    }

    const token = authHeader.substring(7)
    const client = supabase.instance
    if (!client) {
      return res.status(500).json({ error: 'Database connection not available' })
    }
    
    const { data: { user }, error: authError } = await client.auth.getUser(token)
    
    if (authError || !user) {
      return res.status(401).json({ error: 'Invalid token' })
    }

    req.user = user
    next()
  } catch (error) {
    console.error('Auth error:', error)
    res.status(500).json({ error: 'Authentication failed' })
  }
}

// GET /api/business-dashboard/overview - Get business owner dashboard overview
router.get('/overview', authenticateUser, async (req, res) => {
  try {
    // For testing, return mock data
    const mockData = {
      overview: {
        stats: {
          totalAgreements: 3,
          signedAgreements: 2,
          pendingAgreements: 1,
          totalTemplates: 4,
          agreementsThisMonth: 2,
          agreementsThisWeek: 1,
          agreementsToday: 0
        },
        whatsappStatus: {
          connected: true,
          phoneNumber: '+233500000000',
          activeSessions: 1,
          lastActivity: new Date().toISOString(),
          totalMessagesSent: 15
        },
        recentAgreements: [
          {
            id: 1,
            title: "Photography Service Contract",
            signer_name: "John Doe",
            signer_email: "john@example.com",
            status: "signed",
            verification_id: "SEALIA-001",
            created_at: "2024-01-20T10:00:00Z",
            signed_at: "2024-01-21T14:30:00Z",
            expiration_date: "2024-02-20T10:00:00Z"
          }
        ],
        popularTemplates: [
          { id: 1, name: "Photography Contract", total_uses: 15, last_used_at: "2024-01-20" },
          { id: 2, name: "Freelance Project", total_uses: 8, last_used_at: "2024-01-14" }
        ],
        recentActivity: []
      }
    }

    res.json(mockData)
  } catch (error) {
    console.error('Overview error:', error)
    res.status(500).json({ error: 'Failed to fetch dashboard overview' })
  }
})

export default router
