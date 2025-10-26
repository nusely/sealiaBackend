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

// GET /api/clients - Get user's clients
router.get('/', authenticateUser, async (req, res) => {
  try {
    const { searchTerm, statusFilter, page = 1, limit = 20 } = req.query
    const userId = req.user.id
    const offset = (page - 1) * limit

    let query = supabase.instance
      .from('client_contacts')
      .select('*', { count: 'exact' })
      .eq('business_owner_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%,company.ilike.%${searchTerm}%`)
    }

    if (statusFilter && statusFilter !== 'all') {
      // Map status filter to appropriate conditions
      switch (statusFilter) {
        case 'active':
          query = query.gt('last_contact', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
          break
        case 'inactive':
          query = query.lt('last_contact', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
          break
        case 'with_agreements':
          query = query.gt('total_agreements', 0)
          break
        case 'no_agreements':
          query = query.eq('total_agreements', 0)
          break
      }
    }

    const { data: clients, count, error } = await query

    if (error) {
      console.error('Clients error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({
      clients: clients || [],
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0,
        pages: Math.ceil((count || 0) / limit)
      }
    })
  } catch (error) {
    console.error('Clients error:', error)
    res.status(500).json({ error: 'Failed to fetch clients' })
  }
})

// POST /api/clients - Create new client
router.post('/', authenticateUser, async (req, res) => {
  try {
    const { name, email, phone, company, notes, tags } = req.body
    const userId = req.user.id

    if (!name) {
      return res.status(400).json({ error: 'Name is required' })
    }

    const { data: client, error } = await supabase.instance
      .from('client_contacts')
      .insert({
        business_owner_id: userId,
        name,
        email,
        phone,
        company,
        notes,
        tags: tags || []
      })
      .select()
      .single()

    if (error) {
      console.error('Create client error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ client })
  } catch (error) {
    console.error('Create client error:', error)
    res.status(500).json({ error: 'Failed to create client' })
  }
})

// PUT /api/clients/:id - Update client
router.put('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const { name, email, phone, company, notes, tags } = req.body
    const userId = req.user.id

    // Check if client belongs to user
    const { data: existingClient, error: checkError } = await supabase.instance
      .from('client_contacts')
      .select('id')
      .eq('id', id)
      .eq('business_owner_id', userId)
      .single()

    if (checkError || !existingClient) {
      return res.status(404).json({ error: 'Client not found' })
    }

    const { data: client, error } = await supabase.instance
      .from('client_contacts')
      .update({
        name,
        email,
        phone,
        company,
        notes,
        tags: tags || [],
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('business_owner_id', userId)
      .select()
      .single()

    if (error) {
      console.error('Update client error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ client })
  } catch (error) {
    console.error('Update client error:', error)
    res.status(500).json({ error: 'Failed to update client' })
  }
})

// DELETE /api/clients/:id - Delete client
router.delete('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    // Check if client belongs to user
    const { data: existingClient, error: checkError } = await supabase.instance
      .from('client_contacts')
      .select('id')
      .eq('id', id)
      .eq('business_owner_id', userId)
      .single()

    if (checkError || !existingClient) {
      return res.status(404).json({ error: 'Client not found' })
    }

    const { error } = await supabase.instance
      .from('client_contacts')
      .delete()
      .eq('id', id)
      .eq('business_owner_id', userId)

    if (error) {
      console.error('Delete client error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Client deleted successfully' })
  } catch (error) {
    console.error('Delete client error:', error)
    res.status(500).json({ error: 'Failed to delete client' })
  }
})

// GET /api/clients/:id/agreements - Get client's agreements
router.get('/:id/agreements', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    // Check if client belongs to user
    const { data: client, error: clientError } = await supabase.instance
      .from('client_contacts')
      .select('id, name')
      .eq('id', id)
      .eq('business_owner_id', userId)
      .single()

    if (clientError || !client) {
      return res.status(404).json({ error: 'Client not found' })
    }

    // Get agreements for this client
    const { data: agreements, error: agreementsError } = await supabase.instance
      .from('agreements')
      .select('*')
      .eq('creator_id', userId)
      .or(`signer_email.eq.${client.email},signer_name.ilike.%${client.name}%`)
      .order('created_at', { ascending: false })

    if (agreementsError) {
      console.error('Client agreements error:', agreementsError)
      return res.status(400).json({ error: agreementsError.message })
    }

    res.json({ agreements: agreements || [] })
  } catch (error) {
    console.error('Client agreements error:', error)
    res.status(500).json({ error: 'Failed to fetch client agreements' })
  }
})

export default router


