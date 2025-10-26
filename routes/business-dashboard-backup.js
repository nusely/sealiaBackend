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

// GET /api/business-dashboard/overview - Get business owner dashboard overview
router.get('/overview', async (req, res) => {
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

// GET /api/business-dashboard/agreements - Get business owner agreements
    const { data: recentAgreements, error: agreementsError } = await supabase.instance
      .from('agreements')
      .select(`
        id,
        title,
        content,
        status,
        signer_name,
        signer_email,
        signer_phone,
        verification_id,
        created_at,
        updated_at,
        signed_at,
        expiration_date,
        creator_id
      `)
      .eq('creator_id', userId)
      .order('created_at', { ascending: false })
      .limit(5)

    if (agreementsError) {
      console.error('Recent agreements error:', agreementsError)
      return res.status(400).json({ error: agreementsError.message })
    }

    // Get popular templates
    const { data: popularTemplates, error: templatesError } = await supabase.instance
      .from('agreement_templates')
      .select(`
        id,
        name,
        title,
        content,
        user_id,
        use_count,
        is_public,
        created_at,
        updated_at
      `)
      .eq('user_id', userId)
      .order('use_count', { ascending: false })
      .limit(3)

    if (templatesError) {
      console.error('Popular templates error:', templatesError)
      return res.status(400).json({ error: templatesError.message })
    }

    // Get WhatsApp status
    const { data: whatsappStatus, error: whatsappError } = await supabase.instance
      .from('users')
      .select(`
        id,
        whatsapp_connected,
        whatsapp_phone_number
      `)
      .eq('id', userId)
      .single()

    if (whatsappError) {
      console.error('WhatsApp status error:', whatsappError)
      return res.status(400).json({ error: whatsappError.message })
    }

    // Get recent activity
    const { data: recentActivity, error: activityError } = await supabase.instance
      .from('business_activity_log')
      .select('*')
      .eq('business_owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(10)

    if (activityError) {
      console.error('Recent activity error:', activityError)
      return res.status(400).json({ error: activityError.message })
    }

    const overview = {
      stats: {
        totalAgreements: stats.total_agreements,
        signedAgreements: stats.signed_agreements,
        pendingAgreements: stats.pending_agreements,
        totalTemplates: stats.total_templates,
        agreementsThisMonth: stats.agreements_this_month,
        agreementsThisWeek: stats.agreements_this_week,
        agreementsToday: stats.agreements_today
      },
      whatsappStatus: {
        connected: whatsappStatus?.whatsapp_connected || false,
        phoneNumber: whatsappStatus?.whatsapp_phone_number,
        activeSessions: whatsappStatus?.active_sessions || 0,
        lastActivity: whatsappStatus?.last_whatsapp_activity,
        totalMessagesSent: whatsappStatus?.total_messages_sent || 0
      },
      recentAgreements: recentAgreements || [],
      popularTemplates: popularTemplates || [],
      recentActivity: recentActivity || []
    }

    res.json({ overview })
  } catch (error) {
    console.error('Business dashboard overview error:', error)
    res.status(500).json({ error: 'Failed to fetch dashboard overview' })
  }
})

// GET /api/business-dashboard/agreements - Get business owner agreements
router.get('/agreements', authenticateUser, async (req, res) => {
  try {
    const { page = 1, limit = 20, status, search } = req.query
    const userId = req.user.id
    const offset = (page - 1) * limit

    let query = supabase.instance
      .from('agreements')
      .select(`
        id,
        title,
        content,
        status,
        signer_name,
        signer_email,
        signer_phone,
        verification_id,
        created_at,
        updated_at,
        signed_at,
        expiration_date,
        creator_id
      `, { count: 'exact' })
      .eq('creator_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }

    if (search) {
      query = query.or(`title.ilike.%${search}%,signer_name.ilike.%${search}%,signer_email.ilike.%${search}%`)
    }

    const { data: agreements, count, error } = await query

    if (error) {
      console.error('Business agreements error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({
      agreements: agreements || [],
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0,
        pages: Math.ceil((count || 0) / limit)
      }
    })
  } catch (error) {
    console.error('Business agreements error:', error)
    res.status(500).json({ error: 'Failed to fetch agreements' })
  }
})

// GET /api/business-dashboard/templates - Get business owner templates
router.get('/templates', authenticateUser, async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query
    const userId = req.user.id
    const offset = (page - 1) * limit

    let query = supabase.instance
      .from('agreement_templates')
      .select(`
        id,
        name,
        title,
        content,
        user_id,
        use_count,
        is_public,
        created_at,
        updated_at
      `, { count: 'exact' })
      .eq('user_id', userId)
      .order('use_count', { ascending: false })
      .range(offset, offset + limit - 1)

    if (search) {
      query = query.or(`name.ilike.%${search}%,title.ilike.%${search}%`)
    }

    const { data: templates, count, error } = await query

    if (error) {
      console.error('Business templates error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({
      templates: templates || [],
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0,
        pages: Math.ceil((count || 0) / limit)
      }
    })
  } catch (error) {
    console.error('Business templates error:', error)
    res.status(500).json({ error: 'Failed to fetch templates' })
  }
})

// GET /api/business-dashboard/analytics - Get business owner analytics
router.get('/analytics', authenticateUser, async (req, res) => {
  try {
    const { timeRange = '30d' } = req.query
    const userId = req.user.id

    // Calculate date range
    let startDate = new Date()
    switch (timeRange) {
      case '7d':
        startDate.setDate(startDate.getDate() - 7)
        break
      case '30d':
        startDate.setDate(startDate.getDate() - 30)
        break
      case '90d':
        startDate.setDate(startDate.getDate() - 90)
        break
      case '1y':
        startDate.setFullYear(startDate.getFullYear() - 1)
        break
      default:
        startDate.setDate(startDate.getDate() - 30)
    }

    // Get agreement analytics
    const { data: agreementAnalytics, error: agreementError } = await supabase.instance
      .from('agreements')
      .select('created_at, status')
      .eq('creator_id', userId)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: true })

    if (agreementError) {
      console.error('Agreement analytics error:', agreementError)
      return res.status(400).json({ error: agreementError.message })
    }

    // Process analytics data
    const dailyActivity = {}
    const statusCounts = { signed: 0, pending: 0, expired: 0, cancelled: 0 }

    agreementAnalytics?.forEach(agreement => {
      const date = new Date(agreement.created_at).toISOString().split('T')[0]
      dailyActivity[date] = (dailyActivity[date] || 0) + 1
      statusCounts[agreement.status] = (statusCounts[agreement.status] || 0) + 1
    })

    const analytics = {
      overview: {
        totalAgreements: agreementAnalytics?.length || 0,
        signedAgreements: statusCounts.signed,
        pendingAgreements: statusCounts.pending,
        completionRate: agreementAnalytics?.length > 0 ? (statusCounts.signed / agreementAnalytics.length) * 100 : 0
      },
      dailyActivity: Object.entries(dailyActivity).map(([date, count]) => ({ date, count })),
      statusBreakdown: statusCounts,
      timeRange
    }

    res.json({ analytics })
  } catch (error) {
    console.error('Business analytics error:', error)
    res.status(500).json({ error: 'Failed to fetch analytics' })
  }
})

// GET /api/business-dashboard/notifications - Get business owner notifications
router.get('/notifications', authenticateUser, async (req, res) => {
  try {
    const { page = 1, limit = 20, unreadOnly = false } = req.query
    const userId = req.user.id
    const offset = (page - 1) * limit

    let query = supabase.instance
      .from('business_notifications')
      .select('*', { count: 'exact' })
      .eq('business_owner_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (unreadOnly === 'true') {
      query = query.eq('is_read', false)
    }

    const { data: notifications, count, error } = await query

    if (error) {
      console.error('Business notifications error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({
      notifications: notifications || [],
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0,
        pages: Math.ceil((count || 0) / limit)
      }
    })
  } catch (error) {
    console.error('Business notifications error:', error)
    res.status(500).json({ error: 'Failed to fetch notifications' })
  }
})

// PUT /api/business-dashboard/notifications/:id/read - Mark notification as read
router.put('/notifications/:id/read', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    const { data: notification, error } = await supabase.instance
      .from('business_notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('business_owner_id', userId)
      .select()
      .single()

    if (error) {
      console.error('Mark notification read error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ notification })
  } catch (error) {
    console.error('Mark notification read error:', error)
    res.status(500).json({ error: 'Failed to mark notification as read' })
  }
})

// GET /api/business-dashboard/settings - Get business owner dashboard settings
router.get('/settings', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id

    const { data: settings, error } = await supabase.instance
      .from('business_dashboard_settings')
      .select('*')
      .eq('business_owner_id', userId)
      .single()

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('Business settings error:', error)
      return res.status(400).json({ error: error.message })
    }

    // Return default settings if none exist
    const defaultSettings = {
      dashboard_layout: { layout: 'default', widgets: ['stats', 'recent_agreements', 'templates', 'quick_actions'] },
      widget_preferences: { show_whatsapp_status: true, show_recent_activity: true },
      notification_settings: { email_notifications: true, whatsapp_notifications: true, agreement_reminders: true },
      theme_preferences: { theme: 'light', accent_color: 'sealia-mint' }
    }

    res.json({ settings: settings || defaultSettings })
  } catch (error) {
    console.error('Business settings error:', error)
    res.status(500).json({ error: 'Failed to fetch settings' })
  }
})

// PUT /api/business-dashboard/settings - Update business owner dashboard settings
router.put('/settings', authenticateUser, async (req, res) => {
  try {
    const { dashboard_layout, widget_preferences, notification_settings, theme_preferences } = req.body
    const userId = req.user.id

    const { data: settings, error } = await supabase.instance
      .from('business_dashboard_settings')
      .upsert({
        business_owner_id: userId,
        dashboard_layout,
        widget_preferences,
        notification_settings,
        theme_preferences,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Update business settings error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ settings })
  } catch (error) {
    console.error('Update business settings error:', error)
    res.status(500).json({ error: 'Failed to update settings' })
  }
})

export default router
