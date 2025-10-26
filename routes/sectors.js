import express from 'express'
import { supabase } from '../config/supabase.js'

const router = express.Router()

// GET /api/sectors - Get all sectors
router.get('/', async (req, res) => {
  try {
    const client = supabase.instance
    
    if (!client) {
      console.error('❌ Supabase client not initialized')
      return res.status(500).json({ error: 'Database connection not available' })
    }
    
    const { data: sectors, error } = await client
      .from('sectors')
      .select('id, name, description')
      .order('name', { ascending: true })

    if (error) {
      console.error('Error fetching sectors:', error)
      return res.status(500).json({ error: 'Failed to fetch sectors' })
    }

    // Always add "Other" as the last option
    const sectorsWithOther = [
      ...(sectors || []),
      { id: 'other', name: 'Other', description: 'Other business sector not listed' }
    ]

    res.json({ sectors: sectorsWithOther })
  } catch (error) {
    console.error('Sectors error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// GET /api/sectors/:id - Get specific sector
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const client = supabase.instance
    
    if (!client) {
      console.error('❌ Supabase client not initialized')
      return res.status(500).json({ error: 'Database connection not available' })
    }

    const { data: sector, error } = await client
      .from('sectors')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      console.error('Error fetching sector:', error)
      return res.status(500).json({ error: 'Failed to fetch sector' })
    }

    if (!sector) {
      return res.status(404).json({ error: 'Sector not found' })
    }

    res.json({ sector })
  } catch (error) {
    console.error('Sector error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
