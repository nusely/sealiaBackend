import express from 'express'
import { supabase } from '../config/supabase.js'

const router = express.Router()

// Middleware to check if user is super admin
const authenticateAdmin = async (req, res, next) => {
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

    // Check if user is super admin
    const { data: userProfile, error: profileError } = await client
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError || !userProfile || userProfile.role !== 'super_admin') {
      return res.status(403).json({ error: 'Access denied. Super admin required.' })
    }

    req.user = user
    next()
  } catch (error) {
    console.error('Admin auth error:', error)
    res.status(500).json({ error: 'Authentication failed' })
  }
}

// GET /api/admin/stats - Get platform statistics
router.get('/stats', authenticateAdmin, async (req, res) => {
  try {
    const client = supabase.instance
    
    // Get total users
    const { count: totalUsers } = await client
      .from('users')
      .select('*', { count: 'exact', head: true })

    // Get total agreements
    const { count: totalAgreements } = await client
      .from('agreements')
      .select('*', { count: 'exact', head: true })

    // Get active agreements (signed)
    const { count: activeAgreements } = await client
      .from('agreements')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'signed')

    // Get total templates
    const { count: totalTemplates } = await client
      .from('templates')
      .select('*', { count: 'exact', head: true })

    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const { count: recentUsers } = await client
      .from('users')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo.toISOString())

    const { count: recentAgreements } = await client
      .from('agreements')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo.toISOString())

    const stats = {
      totalUsers: totalUsers || 0,
      activeAgreements: activeAgreements || 0,
      totalAgreements: totalAgreements || 0,
      totalTemplates: totalTemplates || 0,
      recentUsers: recentUsers || 0,
      recentAgreements: recentAgreements || 0,
      verificationSuccessRate: 98.5, // Mock data for now
      systemUptime: {
        api: 99.9,
        supabase: 99.9,
        cloudflare: 99.9
      }
    }

    res.json({ stats })
  } catch (error) {
    console.error('Admin stats error:', error)
    res.status(500).json({ error: 'Failed to fetch platform statistics' })
  }
})

// GET /api/admin/users - Get all users
router.get('/users', authenticateAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', role = '', status = '' } = req.query
    const offset = (page - 1) * limit

    let query = supabase.instance
      .from('users')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })

    // Apply filters
    if (search) {
      query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`)
    }
    if (role) {
      query = query.eq('role', role)
    }
    if (status) {
      query = query.eq('status', status)
    }

    const { data: users, error, count } = await query
      .range(offset, offset + limit - 1)

    if (error) {
      console.error('Error fetching users:', error)
      return res.status(500).json({ error: 'Failed to fetch users' })
    }

    res.json({
      users: users || [],
      total: count || 0,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil((count || 0) / limit)
    })
  } catch (error) {
    console.error('Admin users error:', error)
    res.status(500).json({ error: 'Failed to fetch users' })
  }
})

// GET /api/admin/agreements - Get all agreements
router.get('/agreements', authenticateAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', status = '' } = req.query
    const offset = (page - 1) * limit

    let query = supabase.instance
      .from('agreements')
      .select(`
        *,
        creator:users!agreements_creator_id_fkey(name, email),
        signer:users!agreements_signer_id_fkey(name, email)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })

    // Apply filters
    if (search) {
      query = query.or(`title.ilike.%${search}%,content.ilike.%${search}%`)
    }
    if (status) {
      query = query.eq('status', status)
    }

    const { data: agreements, error, count } = await query
      .range(offset, offset + limit - 1)

    if (error) {
      console.error('Error fetching agreements:', error)
      return res.status(500).json({ error: 'Failed to fetch agreements' })
    }

    res.json({
      agreements: agreements || [],
      total: count || 0,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil((count || 0) / limit)
    })
  } catch (error) {
    console.error('Admin agreements error:', error)
    res.status(500).json({ error: 'Failed to fetch agreements' })
  }
})

// PUT /api/admin/users/:id/role - Update user role
router.put('/users/:id/role', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params
    const { role } = req.body

    if (!role || !['business_owner', 'admin', 'super_admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' })
    }

    const { data, error } = await supabase.instance
      .from('users')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error updating user role:', error)
      return res.status(500).json({ error: 'Failed to update user role' })
    }

    res.json({ message: 'User role updated successfully', user: data[0] })
  } catch (error) {
    console.error('Admin update role error:', error)
    res.status(500).json({ error: 'Failed to update user role' })
  }
})

// DELETE /api/admin/users/:id - Delete user
router.delete('/users/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params

    // Don't allow deleting super admins
    const { data: user } = await supabase.instance
      .from('users')
      .select('role')
      .eq('id', id)
      .single()

    if (user?.role === 'super_admin') {
      return res.status(400).json({ error: 'Cannot delete super admin' })
    }

    const { error } = await supabase.instance
      .from('users')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Error deleting user:', error)
      return res.status(500).json({ error: 'Failed to delete user' })
    }

    res.json({ message: 'User deleted successfully' })
  } catch (error) {
    console.error('Admin delete user error:', error)
    res.status(500).json({ error: 'Failed to delete user' })
  }
})

export default router