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
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    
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

// GET /api/analytics - Get user analytics
router.get('/', authenticateUser, async (req, res) => {
  try {
    // For testing, return mock analytics data
    const mockAnalytics = {
      overview: {
        totalAgreements: 15,
        signedAgreements: 12,
        pendingAgreements: 2,
        totalSignatures: 12,
        completionRate: 80.0,
        totalRevenue: 12500
      },
      dailyActivity: [
        { date: '2024-01-15', count: 2 },
        { date: '2024-01-16', count: 1 },
        { date: '2024-01-17', count: 3 },
        { date: '2024-01-18', count: 2 },
        { date: '2024-01-19', count: 1 },
        { date: '2024-01-20', count: 4 },
        { date: '2024-01-21', count: 2 }
      ],
      timeRange: '30d'
    }

    res.json({ analytics: mockAnalytics })
  } catch (error) {
    console.error('Analytics error:', error)
    res.status(500).json({ error: 'Failed to fetch analytics' })
  }
})

// GET /api/analytics/admin - Get platform analytics (Super Admin only)
router.get('/admin', async (req, res) => {
  try {
    // For testing, return mock admin analytics data
    const mockAdminAnalytics = {
      platformOverview: {
        totalUsers: 1250,
        totalAgreements: 3450,
        totalSignatures: 3200,
        activeUsers: 890,
        completionRate: 92.8
      },
      userGrowth: [
        { date: '2024-01-15', count: 12 },
        { date: '2024-01-16', count: 8 },
        { date: '2024-01-17', count: 15 },
        { date: '2024-01-18', count: 22 },
        { date: '2024-01-19', count: 18 },
        { date: '2024-01-20', count: 25 },
        { date: '2024-01-21', count: 19 }
      ],
      agreementTrends: [
        { date: '2024-01-15', count: 45 },
        { date: '2024-01-16', count: 38 },
        { date: '2024-01-17', count: 52 },
        { date: '2024-01-18', count: 67 },
        { date: '2024-01-19', count: 58 },
        { date: '2024-01-20', count: 73 },
        { date: '2024-01-21', count: 61 }
      ],
      topSectors: [
        { sector: 'Photography', count: 450, percentage: 35.2 },
        { sector: 'Web Development', count: 320, percentage: 25.1 },
        { sector: 'Graphic Design', count: 280, percentage: 21.9 },
        { sector: 'Consulting', count: 150, percentage: 11.7 },
        { sector: 'Other', count: 80, percentage: 6.1 }
      ],
      timeRange: '30d'
    }

    res.json({ analytics: mockAdminAnalytics })
  } catch (error) {
    console.error('Admin analytics error:', error)
    res.status(500).json({ error: 'Failed to fetch admin analytics' })
  }
})

export default router
