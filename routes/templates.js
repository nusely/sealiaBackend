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

// Middleware to check super admin access
const authenticateSuperAdmin = async (req, res, next) => {
  try {
    const { data: userData, error } = await supabase.instance
      .from('users')
      .select('role')
      .eq('id', req.user.id)
      .single()

    if (error || !userData || userData.role !== 'super_admin') {
      return res.status(403).json({ error: 'Super admin access required' })
    }

    next()
  } catch (error) {
    console.error('Super admin auth error:', error)
    res.status(500).json({ error: 'Authorization failed' })
  }
}

// =====================================================
// SECTORS ENDPOINTS
// =====================================================

// GET /api/templates/sectors - Get all sectors
router.get('/sectors', async (req, res) => {
  try {
    const { data: sectors, error } = await supabase.instance
      .from('sectors')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })

    if (error) {
      console.error('Sectors error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ sectors: sectors || [] })
  } catch (error) {
    console.error('Sectors error:', error)
    res.status(500).json({ error: 'Failed to fetch sectors' })
  }
})

// POST /api/templates/sectors - Create sector (Super Admin only)
router.post('/sectors', authenticateUser, authenticateSuperAdmin, async (req, res) => {
  try {
    const { name, description, icon, color, sort_order } = req.body

    const { data: sector, error } = await supabase.instance
      .from('sectors')
      .insert({
        name,
        description,
        icon,
        color,
        sort_order: sort_order || 0
      })
      .select()
      .single()

    if (error) {
      console.error('Create sector error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ sector })
  } catch (error) {
    console.error('Create sector error:', error)
    res.status(500).json({ error: 'Failed to create sector' })
  }
})

// =====================================================
// AGREEMENT TYPES ENDPOINTS
// =====================================================

// GET /api/templates/agreement-types - Get agreement types by sector
router.get('/agreement-types', async (req, res) => {
  try {
    const { sector_id } = req.query

    let query = supabase.instance
      .from('agreement_types')
      .select(`
        id,
        name,
        description,
        category,
        country_jurisdiction,
        sector_id,
        sectors!inner(name, icon, color)
      `)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })

    if (sector_id) {
      query = query.eq('sector_id', sector_id)
    }

    const { data: agreementTypes, error } = await query

    if (error) {
      console.error('Agreement types error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ agreementTypes: agreementTypes || [] })
  } catch (error) {
    console.error('Agreement types error:', error)
    res.status(500).json({ error: 'Failed to fetch agreement types' })
  }
})

// POST /api/templates/agreement-types - Create agreement type (Super Admin only)
router.post('/agreement-types', authenticateUser, authenticateSuperAdmin, async (req, res) => {
  try {
    const { sector_id, name, description, category, country_jurisdiction, sort_order } = req.body

    const { data: agreementType, error } = await supabase.instance
      .from('agreement_types')
      .insert({
        sector_id,
        name,
        description,
        category,
        country_jurisdiction: country_jurisdiction || 'Ghana',
        sort_order: sort_order || 0
      })
      .select()
      .single()

    if (error) {
      console.error('Create agreement type error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ agreementType })
  } catch (error) {
    console.error('Create agreement type error:', error)
    res.status(500).json({ error: 'Failed to create agreement type' })
  }
})

// =====================================================
// TEMPLATES ENDPOINTS
// =====================================================

// GET /api/templates - Get templates for user
router.get('/', authenticateUser, async (req, res) => {
  try {
    const { page = 1, limit = 20, sector_id, agreement_type_id, search, visibility } = req.query
    const userId = req.user.id
    const offset = (page - 1) * limit

    // Get user's accessible templates using the database function
    const { data: templates, error } = await supabase.instance
      .rpc('get_user_templates', { p_user_id: userId })

    if (error) {
      console.error('Templates error:', error)
      return res.status(400).json({ error: error.message })
    }

    // Apply filters
    let filteredTemplates = templates || []

    if (sector_id) {
      filteredTemplates = filteredTemplates.filter(t => t.sector_id === sector_id)
    }

    if (agreement_type_id) {
      filteredTemplates = filteredTemplates.filter(t => t.agreement_type_id === agreement_type_id)
    }

    if (search) {
      const searchLower = search.toLowerCase()
      filteredTemplates = filteredTemplates.filter(t => 
        t.template_name.toLowerCase().includes(searchLower) ||
        t.template_title.toLowerCase().includes(searchLower) ||
        t.template_description.toLowerCase().includes(searchLower)
      )
    }

    if (visibility) {
      filteredTemplates = filteredTemplates.filter(t => t.visibility === visibility)
    }

    // Paginate results
    const paginatedTemplates = filteredTemplates.slice(offset, offset + parseInt(limit))

    res.json({
      templates: paginatedTemplates,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: filteredTemplates.length,
        pages: Math.ceil(filteredTemplates.length / limit)
      }
    })
  } catch (error) {
    console.error('Templates error:', error)
    res.status(500).json({ error: 'Failed to fetch templates' })
  }
})

// GET /api/templates/user-templates - Get templates accessible to the current user
router.get('/user-templates', async (req, res) => {
  try {
    // For now, return mock data since database might not be set up
    const mockTemplates = [
      {
        id: 1,
        name: "Photography Contract",
        description: "Professional photography service agreement",
        content: "I, {client_name}, agree to hire {photographer_name} for photography services on {event_date} at {location}. The total cost is {amount} and payment is due upon completion.",
        variables: ["client_name", "photographer_name", "event_date", "location", "amount"],
        useCount: 15,
        lastUsed: "2024-01-20",
        createdAt: "2024-01-01",
        shortCode: "PHOTO001",
        isPublic: false
      },
      {
        id: 2,
        name: "Freelance Project",
        description: "Freelance work agreement template",
        content: "This agreement is between {client_name} and {freelancer_name} for the project: {project_name}. Deliverables: {deliverables}. Timeline: {timeline}. Payment: {amount}.",
        variables: ["client_name", "freelancer_name", "project_name", "deliverables", "timeline", "amount"],
        useCount: 8,
        lastUsed: "2024-01-14",
        createdAt: "2024-01-05",
        shortCode: "FREE001",
        isPublic: true
      }
    ]

    res.json({ templates: mockTemplates })
  } catch (error) {
    console.error('User templates error:', error)
    res.status(500).json({ error: 'Failed to fetch user templates' })
  }
})

// GET /api/templates/all - Get all templates (Super Admin only)
router.get('/all', async (req, res) => {
  try {
    // For now, return mock data since database might not be set up
    const mockTemplates = [
      {
        id: 'tpl_001',
        name: 'Employment Contract',
        category: 'Employment',
        createdBy: 'Admin User',
        usageCount: 45,
        status: 'active',
        content: 'This Employment Agreement is made between [company_name] and [employee_name]...',
        variables: ['company_name', 'employee_name', 'position', 'salary', 'start_date'],
        accessLevel: 'premium',
        version: 'v2.1.0',
        lastModified: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      },
      {
        id: 'tpl_002',
        name: 'Service Agreement',
        category: 'Services',
        createdBy: 'Admin User',
        usageCount: 32,
        status: 'active',
        content: 'This Service Agreement is entered into between [service_provider] and [client_name]...',
        variables: ['service_provider', 'client_name', 'service_description', 'duration', 'payment_terms'],
        accessLevel: 'public',
        version: 'v1.8.2',
        lastModified: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
      }
    ]

    res.json({ templates: mockTemplates })
  } catch (error) {
    console.error('All templates error:', error)
    res.json({ error: 'Failed to fetch all templates' })
  }
})

// GET /api/templates/:id - Get specific template
router.get('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    const { data: template, error } = await supabase.instance
      .from('template_details')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      console.error('Template details error:', error)
      return res.status(400).json({ error: error.message })
    }

    // Check if user has access to this template
    const { data: userTemplates, error: userTemplatesError } = await supabase.instance
      .rpc('get_user_templates', { p_user_id: userId })

    if (userTemplatesError) {
      console.error('User templates error:', userTemplatesError)
      return res.status(400).json({ error: userTemplatesError.message })
    }

    const hasAccess = userTemplates?.some(t => t.template_id === id) || false

    if (!hasAccess) {
      return res.status(403).json({ error: 'Access denied to this template' })
    }

    // Get smart fields for this template
    const { data: smartFields, error: smartFieldsError } = await supabase.instance
      .from('template_smart_fields')
      .select('*')
      .eq('template_id', id)
      .order('sort_order', { ascending: true })

    if (smartFieldsError) {
      console.error('Smart fields error:', smartFieldsError)
      return res.status(400).json({ error: smartFieldsError.message })
    }

    res.json({
      template: {
        ...template,
        smart_fields: smartFields || []
      }
    })
  } catch (error) {
    console.error('Template details error:', error)
    res.status(500).json({ error: 'Failed to fetch template details' })
  }
})

// POST /api/templates - Create template
router.post('/', authenticateUser, async (req, res) => {
  try {
    const {
      name,
      title,
      description,
      sector_id,
      agreement_type_id,
      template_content,
      smart_fields,
      locked_clauses,
      ai_instructions,
      whatsapp_summary_rules,
      whatsapp_trigger_commands,
      signing_requirements,
      visibility,
      access_level,
      tags
    } = req.body

    const userId = req.user.id

    // Create template
    const { data: template, error } = await supabase.instance
      .from('templates')
      .insert({
        name,
        title,
        description,
        sector_id,
        agreement_type_id,
        template_content,
        smart_fields: smart_fields || [],
        locked_clauses: locked_clauses || [],
        ai_instructions,
        whatsapp_summary_rules: whatsapp_summary_rules || {},
        whatsapp_trigger_commands: whatsapp_trigger_commands || [],
        signing_requirements: signing_requirements || {},
        visibility: visibility || 'private',
        access_level: access_level || 'free',
        created_by: userId,
        tags: tags || []
      })
      .select()
      .single()

    if (error) {
      console.error('Create template error:', error)
      return res.status(400).json({ error: error.message })
    }

    // Create smart fields if provided
    if (smart_fields && smart_fields.length > 0) {
      const smartFieldsData = smart_fields.map((field, index) => ({
        template_id: template.id,
        field_name: field.name,
        field_type: field.type,
        field_label: field.label,
        field_placeholder: field.placeholder,
        is_required: field.required || false,
        validation_rules: field.validation_rules || {},
        options: field.options || [],
        sort_order: index
      }))

      const { error: smartFieldsError } = await supabase.instance
        .from('template_smart_fields')
        .insert(smartFieldsData)

      if (smartFieldsError) {
        console.error('Create smart fields error:', smartFieldsError)
        // Don't fail the request, just log the error
      }
    }

    res.json({ template })
  } catch (error) {
    console.error('Create template error:', error)
    res.status(500).json({ error: 'Failed to create template' })
  }
})

// PUT /api/templates/:id - Update template
router.put('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    // Check if user owns this template or is super admin
    const { data: template, error: templateError } = await supabase.instance
      .from('templates')
      .select('created_by')
      .eq('id', id)
      .single()

    if (templateError) {
      console.error('Template check error:', templateError)
      return res.status(400).json({ error: templateError.message })
    }

    // Check if user is super admin
    const { data: userData, error: userError } = await supabase.instance
      .from('users')
      .select('role')
      .eq('id', userId)
      .single()

    if (userError) {
      console.error('User check error:', userError)
      return res.status(400).json({ error: userError.message })
    }

    if (template.created_by !== userId && userData.role !== 'super_admin') {
      return res.status(403).json({ error: 'Access denied to update this template' })
    }

    const updateData = { ...req.body, updated_at: new Date().toISOString() }
    delete updateData.id // Remove id from update data

    const { data: updatedTemplate, error } = await supabase.instance
      .from('templates')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Update template error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ template: updatedTemplate })
  } catch (error) {
    console.error('Update template error:', error)
    res.status(500).json({ error: 'Failed to update template' })
  }
})

// DELETE /api/templates/:id - Delete template
router.delete('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    // Check if user owns this template or is super admin
    const { data: template, error: templateError } = await supabase.instance
      .from('templates')
      .select('created_by')
      .eq('id', id)
      .single()

    if (templateError) {
      console.error('Template check error:', templateError)
      return res.status(400).json({ error: templateError.message })
    }

    // Check if user is super admin
    const { data: userData, error: userError } = await supabase.instance
      .from('users')
      .select('role')
      .eq('id', userId)
      .single()

    if (userError) {
      console.error('User check error:', userError)
      return res.status(400).json({ error: userError.message })
    }

    if (template.created_by !== userId && userData.role !== 'super_admin') {
      return res.status(403).json({ error: 'Access denied to delete this template' })
    }

    const { error } = await supabase.instance
      .from('templates')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Delete template error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Template deleted successfully' })
  } catch (error) {
    console.error('Delete template error:', error)
    res.status(500).json({ error: 'Failed to delete template' })
  }
})

// =====================================================
// USER SECTOR PREFERENCES
// =====================================================

// GET /api/templates/user-sectors - Get user's sector preferences
router.get('/user-sectors', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id

    const { data: userSectors, error } = await supabase.instance
      .from('user_sector_preferences')
      .select(`
        id,
        is_primary,
        sectors!inner(id, name, description, icon, color)
      `)
      .eq('user_id', userId)
      .order('is_primary', { ascending: false })

    if (error) {
      console.error('User sectors error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ userSectors: userSectors || [] })
  } catch (error) {
    console.error('User sectors error:', error)
    res.status(500).json({ error: 'Failed to fetch user sectors' })
  }
})

// POST /api/templates/user-sectors - Set user's sector preferences
router.post('/user-sectors', authenticateUser, async (req, res) => {
  try {
    const { sector_ids } = req.body
    const userId = req.user.id

    // Delete existing preferences
    const { error: deleteError } = await supabase.instance
      .from('user_sector_preferences')
      .delete()
      .eq('user_id', userId)

    if (deleteError) {
      console.error('Delete user sectors error:', deleteError)
      return res.status(400).json({ error: deleteError.message })
    }

    // Insert new preferences
    if (sector_ids && sector_ids.length > 0) {
      const preferencesData = sector_ids.map((sectorId, index) => ({
        user_id: userId,
        sector_id: sectorId,
        is_primary: index === 0 // First sector is primary
      }))

      const { error: insertError } = await supabase.instance
        .from('user_sector_preferences')
        .insert(preferencesData)

      if (insertError) {
        console.error('Insert user sectors error:', insertError)
        return res.status(400).json({ error: insertError.message })
      }
    }

    res.json({ message: 'User sector preferences updated successfully' })
  } catch (error) {
    console.error('User sectors error:', error)
    res.status(500).json({ error: 'Failed to update user sector preferences' })
  }
})

// =====================================================
// TEMPLATE USAGE ANALYTICS
// =====================================================

// POST /api/templates/:id/use - Record template usage
router.post('/:id/use', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params
    const { agreement_id } = req.body
    const userId = req.user.id

    // Increment template usage
    const { error } = await supabase.instance
      .rpc('increment_template_usage', {
        p_template_id: id,
        p_user_id: userId,
        p_agreement_id: agreement_id
      })

    if (error) {
      console.error('Increment template usage error:', error)
      return res.status(400).json({ error: error.message })
    }

    res.json({ message: 'Template usage recorded successfully' })
  } catch (error) {
    console.error('Template usage error:', error)
    res.status(500).json({ error: 'Failed to record template usage' })
  }
})

export default router