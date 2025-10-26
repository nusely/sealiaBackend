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

// =====================================================
// WHATSAPP TEMPLATE WORKFLOW
// =====================================================

// POST /api/whatsapp-templates/start-workflow - Start template workflow
router.post('/start-workflow', authenticateUser, async (req, res) => {
  try {
    const { phone_number, trigger_command } = req.body
    const userId = req.user.id

    // Get user's accessible templates
    const { data: templates, error: templatesError } = await supabase.instance
      .from('templates')
      .select(`
        id,
        name,
        title,
        description,
        whatsapp_trigger_commands,
        smart_fields,
        whatsapp_summary_rules
      `)
      .eq('status', 'active')
      .eq('is_approved', true)
      .or('visibility.eq.public,visibility.eq.restricted')

    if (templatesError) {
      console.error('Templates fetch error:', templatesError)
      return res.status(400).json({ error: 'Failed to fetch templates' })
    }

    // Filter templates by trigger command
    const matchingTemplates = templates.filter(template => 
      template.whatsapp_trigger_commands.includes(trigger_command)
    )

    if (matchingTemplates.length === 0) {
      return res.json({
        success: true,
        message: `No templates found for command "${trigger_command}". Available commands: @create, @contract, @service`,
        templates: []
      })
    }

    // Create WhatsApp session for this workflow
    const { data: session, error: sessionError } = await supabase.instance
      .from('whatsapp_sessions')
      .insert({
        user_id: userId,
        phone_number: phone_number,
        status: 'active',
        workflow_type: 'template_creation',
        workflow_data: {
          trigger_command,
          step: 'template_selection',
          templates: matchingTemplates
        }
      })
      .select()
      .single()

    if (sessionError) {
      console.error('Session creation error:', sessionError)
      return res.status(400).json({ error: 'Failed to create workflow session' })
    }

    // Generate template selection message
    const templateList = matchingTemplates.map((template, index) => 
      `${index + 1}️⃣ ${template.title}\n   ${template.description}`
    ).join('\n\n')

    const message = `📄 **Which contract do you want to create?**

${templateList}

Reply with the number (1, 2, 3, etc.) to select a template.`

    res.json({
      success: true,
      session_id: session.id,
      message,
      templates: matchingTemplates,
      next_step: 'template_selection'
    })

  } catch (error) {
    console.error('Start workflow error:', error)
    res.status(500).json({ error: 'Failed to start template workflow' })
  }
})

// POST /api/whatsapp-templates/select-template - Handle template selection
router.post('/select-template', authenticateUser, async (req, res) => {
  try {
    const { session_id, template_number, phone_number } = req.body
    const userId = req.user.id

    // Get session
    const { data: session, error: sessionError } = await supabase.instance
      .from('whatsapp_sessions')
      .select('*')
      .eq('id', session_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (sessionError) {
      console.error('Session fetch error:', sessionError)
      return res.status(400).json({ error: 'Session not found' })
    }

    const templates = session.workflow_data.templates
    const selectedTemplate = templates[template_number - 1]

    if (!selectedTemplate) {
      return res.json({
        success: false,
        message: 'Invalid template selection. Please try again.'
      })
    }

    // Get full template details
    const { data: template, error: templateError } = await supabase.instance
      .from('templates')
      .select(`
        *,
        template_smart_fields(*)
      `)
      .eq('id', selectedTemplate.id)
      .single()

    if (templateError) {
      console.error('Template fetch error:', templateError)
      return res.status(400).json({ error: 'Template not found' })
    }

    // Update session with selected template
    const updatedWorkflowData = {
      ...session.workflow_data,
      selected_template: template,
      step: 'smart_fields_collection',
      smart_field_values: {},
      current_field_index: 0
    }

    const { error: updateError } = await supabase.instance
      .from('whatsapp_sessions')
      .update({
        workflow_data: updatedWorkflowData,
        updated_at: new Date().toISOString()
      })
      .eq('id', session_id)

    if (updateError) {
      console.error('Session update error:', updateError)
      return res.status(400).json({ error: 'Failed to update session' })
    }

    // Start smart field collection
    const smartFields = template.template_smart_fields || []
    const firstField = smartFields[0]

    if (!firstField) {
      // No smart fields, proceed to preview
      return res.json({
        success: true,
        message: 'Template selected successfully. No additional information needed.',
        next_step: 'preview',
        template: template
      })
    }

    const message = `✅ **Template Selected: ${template.title}**

Now I need some information to create your contract.

**${firstField.field_label}**${firstField.is_required ? ' (Required)' : ''}
${firstField.field_placeholder ? `_${firstField.field_placeholder}_` : ''}

Please provide your answer:`

    res.json({
      success: true,
      message,
      next_step: 'smart_fields_collection',
      current_field: firstField,
      remaining_fields: smartFields.length - 1
    })

  } catch (error) {
    console.error('Select template error:', error)
    res.status(500).json({ error: 'Failed to select template' })
  }
})

// POST /api/whatsapp-templates/collect-field - Collect smart field value
router.post('/collect-field', authenticateUser, async (req, res) => {
  try {
    const { session_id, field_value, phone_number } = req.body
    const userId = req.user.id

    // Get session
    const { data: session, error: sessionError } = await supabase.instance
      .from('whatsapp_sessions')
      .select('*')
      .eq('id', session_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (sessionError) {
      console.error('Session fetch error:', sessionError)
      return res.status(400).json({ error: 'Session not found' })
    }

    const workflowData = session.workflow_data
    const template = workflowData.selected_template
    const smartFields = template.template_smart_fields || []
    const currentIndex = workflowData.current_field_index || 0

    // Validate field value
    const currentField = smartFields[currentIndex]
    const validationResult = validateFieldValue(field_value, currentField)
    
    if (!validationResult.valid) {
      return res.json({
        success: false,
        message: validationResult.error,
        current_field: currentField
      })
    }

    // Store field value
    const updatedSmartFieldValues = {
      ...workflowData.smart_field_values,
      [currentField.field_name]: field_value
    }

    const nextIndex = currentIndex + 1
    const nextField = smartFields[nextIndex]

    if (!nextField) {
      // All fields collected, proceed to preview
      const { error: updateError } = await supabase.instance
        .from('whatsapp_sessions')
        .update({
          workflow_data: {
            ...workflowData,
            smart_field_values: updatedSmartFieldValues,
            step: 'preview'
          },
          updated_at: new Date().toISOString()
        })
        .eq('id', session_id)

      if (updateError) {
        console.error('Session update error:', updateError)
        return res.status(400).json({ error: 'Failed to update session' })
      }

      return res.json({
        success: true,
        message: '✅ All information collected! Generating your contract preview...',
        next_step: 'preview',
        smart_field_values: updatedSmartFieldValues
      })
    }

    // Update session with field value and move to next field
    const { error: updateError } = await supabase.instance
      .from('whatsapp_sessions')
      .update({
        workflow_data: {
          ...workflowData,
          smart_field_values: updatedSmartFieldValues,
          current_field_index: nextIndex
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', session_id)

    if (updateError) {
      console.error('Session update error:', updateError)
      return res.status(400).json({ error: 'Failed to update session' })
    }

    const message = `✅ **${currentField.field_label}** recorded.

**${nextField.field_label}**${nextField.is_required ? ' (Required)' : ''}
${nextField.field_placeholder ? `_${nextField.field_placeholder}_` : ''}

Please provide your answer:`

    res.json({
      success: true,
      message,
      next_step: 'smart_fields_collection',
      current_field: nextField,
      remaining_fields: smartFields.length - nextIndex - 1
    })

  } catch (error) {
    console.error('Collect field error:', error)
    res.status(500).json({ error: 'Failed to collect field value' })
  }
})

// POST /api/whatsapp-templates/generate-preview - Generate agreement preview
router.post('/generate-preview', authenticateUser, async (req, res) => {
  try {
    const { session_id, phone_number } = req.body
    const userId = req.user.id

    // Get session
    const { data: session, error: sessionError } = await supabase.instance
      .from('whatsapp_sessions')
      .select('*')
      .eq('id', session_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (sessionError) {
      console.error('Session fetch error:', sessionError)
      return res.status(400).json({ error: 'Session not found' })
    }

    const workflowData = session.workflow_data
    const template = workflowData.selected_template
    const smartFieldValues = workflowData.smart_field_values

    // Process template content with smart field values
    const processedContent = processTemplateContent(template.template_content, smartFieldValues)

    // Generate WhatsApp-friendly preview
    const preview = generateWhatsAppPreview(template, smartFieldValues, processedContent)

    // Update session
    const { error: updateError } = await supabase.instance
      .from('whatsapp_sessions')
      .update({
        workflow_data: {
          ...workflowData,
          step: 'preview_approval',
          preview_content: preview
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', session_id)

    if (updateError) {
      console.error('Session update error:', updateError)
      return res.status(400).json({ error: 'Failed to update session' })
    }

    res.json({
      success: true,
      message: preview,
      next_step: 'preview_approval',
      preview_content: preview
    })

  } catch (error) {
    console.error('Generate preview error:', error)
    res.status(500).json({ error: 'Failed to generate preview' })
  }
})

// POST /api/whatsapp-templates/approve-agreement - Approve and create agreement
router.post('/approve-agreement', authenticateUser, async (req, res) => {
  try {
    const { session_id, approval, client_info, phone_number } = req.body
    const userId = req.user.id

    if (!approval) {
      return res.json({
        success: false,
        message: 'Agreement creation cancelled. You can start over anytime with @create'
      })
    }

    // Get session
    const { data: session, error: sessionError } = await supabase.instance
      .from('whatsapp_sessions')
      .select('*')
      .eq('id', session_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (sessionError) {
      console.error('Session fetch error:', sessionError)
      return res.status(400).json({ error: 'Session not found' })
    }

    const workflowData = session.workflow_data
    const template = workflowData.selected_template
    const smartFieldValues = workflowData.smart_field_values

    // Create agreement
    const { data: agreement, error: agreementError } = await supabase.instance
      .from('agreements')
      .insert({
        title: template.title,
        content: processTemplateContent(template.template_content, smartFieldValues),
        creator_id: userId,
        template_id: template.id,
        signer_name: client_info.name,
        signer_email: client_info.email,
        signer_phone: client_info.phone,
        status: 'pending',
        verification_id: generateVerificationId(),
        smart_field_values: smartFieldValues
      })
      .select()
      .single()

    if (agreementError) {
      console.error('Agreement creation error:', agreementError)
      return res.status(400).json({ error: 'Failed to create agreement' })
    }

    // Update template usage
    await supabase.instance
      .from('templates')
      .update({
        use_count: template.use_count + 1,
        last_used_at: new Date().toISOString()
      })
      .eq('id', template.id)

    // Close session
    await supabase.instance
      .from('whatsapp_sessions')
      .update({
        status: 'completed',
        workflow_data: {
          ...workflowData,
          step: 'completed',
          agreement_id: agreement.id
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', session_id)

    const message = `✅ **Agreement Created Successfully!**

📄 **Agreement ID:** ${agreement.verification_id}
👤 **Client:** ${client_info.name}
📧 **Email:** ${client_info.email}

Your agreement has been created and is ready for the client to sign. The client will receive a secure signing link via WhatsApp.

**Next Steps:**
• Client will receive signing link
• They'll sign with biometric/passcode
• You'll both receive signed PDF copies
• Agreement will be legally binding

You can track the agreement status in your dashboard.`

    res.json({
      success: true,
      message,
      agreement: agreement,
      next_step: 'completed'
    })

  } catch (error) {
    console.error('Approve agreement error:', error)
    res.status(500).json({ error: 'Failed to create agreement' })
  }
})

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function validateFieldValue(value, field) {
  if (field.is_required && (!value || value.trim() === '')) {
    return { valid: false, error: `❌ ${field.field_label} is required. Please provide a value.` }
  }

  if (field.field_type === 'email' && value) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(value)) {
      return { valid: false, error: `❌ Please provide a valid email address.` }
    }
  }

  if (field.field_type === 'phone' && value) {
    const phoneRegex = /^[\+]?[1-9][\d]{0,15}$/
    if (!phoneRegex.test(value.replace(/\s/g, ''))) {
      return { valid: false, error: `❌ Please provide a valid phone number.` }
    }
  }

  if (field.field_type === 'date' && value) {
    const date = new Date(value)
    if (isNaN(date.getTime())) {
      return { valid: false, error: `❌ Please provide a valid date (YYYY-MM-DD).` }
    }
  }

  if (field.field_type === 'number' && value) {
    if (isNaN(Number(value))) {
      return { valid: false, error: `❌ Please provide a valid number.` }
    }
  }

  return { valid: true }
}

function processTemplateContent(templateContent, smartFieldValues) {
  let content = templateContent

  // Replace smart field placeholders with actual values
  for (const [key, value] of Object.entries(smartFieldValues)) {
    const placeholder = `{${key}}`
    content = content.replace(new RegExp(placeholder, 'g'), value || `[${key}]`)
  }

  return content
}

function generateWhatsAppPreview(template, smartFieldValues, processedContent) {
  const preview = `📄 **${template.title}**

**Contract Summary:**
${Object.entries(smartFieldValues).map(([key, value]) => {
  const field = template.template_smart_fields?.find(f => f.field_name === key)
  return `• **${field?.field_label || key}:** ${value}`
}).join('\n')}

**Agreement Preview:**
${processedContent.substring(0, 500)}${processedContent.length > 500 ? '...' : ''}

---
Reply ✅ to approve and create this agreement, or 🔁 to edit details.`

  return preview
}

function generateVerificationId() {
  return 'SEALIA-' + Math.random().toString(36).substr(2, 9).toUpperCase()
}

export default router


