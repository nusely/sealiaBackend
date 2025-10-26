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

// GET /api/team - Get team members
router.get('/', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id

    const { data: teamMembers, error } = await supabase.instance
      .from('team_members')
      .select(`
        *,
        member:users!team_members_member_id_fkey(
          id,
          email,
          full_name,
          business_name,
          phone,
          created_at
        )
      `)
      .eq('business_owner_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Team members error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ teamMembers: teamMembers || [] })
  } catch (error) {
    console.error('Team members error:', error)
    res.status(500).json({ error: 'Failed to fetch team members' })
  }
})

// POST /api/team/invite - Invite team member
router.post('/invite', authenticateUser, async (req, res) => {
  try {
    const { email, role = 'member', permissions = {} } = req.body
    const businessOwnerId = req.user.id

    if (!email) {
      return res.status(400).json({ error: 'Email is required' })
    }

    // Check if user exists
    const { data: existingUser, error: userError } = await supabase.instance
      .from('users')
      .select('id, email, full_name')
      .eq('email', email)
      .single()

    if (userError || !existingUser) {
      return res.status(404).json({ error: 'User not found. They need to register first.' })
    }

    // Check if already a team member
    const { data: existingMember, error: memberError } = await supabase.instance
      .from('team_members')
      .select('id')
      .eq('business_owner_id', businessOwnerId)
      .eq('member_id', existingUser.id)
      .single()

    if (memberError === null && existingMember) {
      return res.status(400).json({ error: 'User is already a team member' })
    }

    // Create team member invitation
    const { data: teamMember, error: createError } = await supabase.instance
      .from('team_members')
      .insert({
        business_owner_id: businessOwnerId,
        member_id: existingUser.id,
        role,
        permissions,
        status: 'pending'
      })
      .select(`
        *,
        member:users!team_members_member_id_fkey(
          id,
          email,
          full_name,
          business_name
        )
      `)
      .single()

    if (createError) {
      console.error('Create team member error:', createError)
      return res.status(400).json({ error: createError.message })
    }

    res.json({ teamMember })
  } catch (error) {
    console.error('Invite team member error:', error)
    res.status(500).json({ error: 'Failed to invite team member' })
  }
})

// PUT /api/team/:id/role - Update team member role
router.put('/:id/role', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const { role, permissions } = req.body
    const businessOwnerId = req.user.id

    if (!role || !['admin', 'member', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' })
    }

    const { data: teamMember, error } = await supabase.instance
      .from('team_members')
      .update({
        role,
        permissions: permissions || {},
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('business_owner_id', businessOwnerId)
      .select(`
        *,
        member:users!team_members_member_id_fkey(
          id,
          email,
          full_name,
          business_name
        )
      `)
      .single()

    if (error) {
      console.error('Update team member role error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ teamMember })
  } catch (error) {
    console.error('Update team member role error:', error)
    res.status(500).json({ error: 'Failed to update team member role' })
  }
})

// DELETE /api/team/:id - Remove team member
router.delete('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const businessOwnerId = req.user.id

    const { error } = await supabase.instance
      .from('team_members')
      .delete()
      .eq('id', id)
      .eq('business_owner_id', businessOwnerId)

    if (error) {
      console.error('Remove team member error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Team member removed successfully' })
  } catch (error) {
    console.error('Remove team member error:', error)
    res.status(500).json({ error: 'Failed to remove team member' })
  }
})

// PUT /api/team/:id/status - Update team member status
router.put('/:id/status', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const { status } = req.body
    const businessOwnerId = req.user.id

    if (!status || !['pending', 'active', 'suspended', 'removed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' })
    }

    const updateData = {
      status,
      updated_at: new Date().toISOString()
    }

    if (status === 'active') {
      updateData.joined_at = new Date().toISOString()
    }

    const { data: teamMember, error } = await supabase.instance
      .from('team_members')
      .update(updateData)
      .eq('id', id)
      .eq('business_owner_id', businessOwnerId)
      .select(`
        *,
        member:users!team_members_member_id_fkey(
          id,
          email,
          full_name,
          business_name
        )
      `)
      .single()

    if (error) {
      console.error('Update team member status error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ teamMember })
  } catch (error) {
    console.error('Update team member status error:', error)
    res.status(500).json({ error: 'Failed to update team member status' })
  }
})

export default router


