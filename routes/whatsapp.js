import express from 'express'
import axios from 'axios'
import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'

const router = express.Router()

// Webhook verification endpoint (GET)
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode']
  const token = req.query['hub.verify_token']
  const challenge = req.query['hub.challenge']
  
  console.log('Webhook verification request:', { mode, token, challenge })
  
  // Check if a token and mode is in the query string of the request
  if (mode && token) {
    // Check the mode and token sent is correct
    if (mode === 'subscribe' && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
      // Respond with the challenge token from the request
      console.log('✅ Webhook verified successfully')
      res.status(200).send(challenge)
    } else {
      // Respond with '403 Forbidden' if verify tokens do not match
      console.log('❌ Webhook verification failed - token mismatch')
      res.status(403).send('Forbidden')
    }
  } else {
    console.log('❌ Webhook verification failed - missing parameters')
    res.status(400).send('Bad Request')
  }
})

// Initialize Supabase client (will be set after dotenv loads)
let supabase

// Initialize OpenAI client (will be set after dotenv loads)
let openai

// Initialize Supabase client
function initializeSupabase() {
  if (!supabase) {
    supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
  }
  return supabase
}

// Initialize OpenAI client
function initializeOpenAI() {
  if (!openai) {
    openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    })
  }
  return openai
}

// WhatsApp API configuration - moved inside functions to ensure env vars are loaded
function getWhatsAppConfig() {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN
  
  console.log('WhatsApp Config Debug:')
  console.log('WHATSAPP_PHONE_NUMBER_ID:', phoneNumberId)
  console.log('WHATSAPP_ACCESS_TOKEN:', accessToken ? '✅ Loaded' : '❌ Missing')
  
  return {
    apiUrl: `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
    accessToken: accessToken
  }
}

// Send WhatsApp message function
async function sendWhatsAppMessage(to, message) {
  try {
    const config = getWhatsAppConfig()
    
    // Check if WhatsApp credentials are available
    if (!config.accessToken || !config.apiUrl.includes('undefined')) {
      console.log('❌ WhatsApp credentials not available. Cannot send message.')
      return { error: 'WhatsApp credentials not configured' }
    }

    const response = await axios.post(config.apiUrl, {
      messaging_product: 'whatsapp',
      to: to,
      type: 'text',
      text: { body: message }
    }, {
      headers: {
        'Authorization': `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json'
      }
    })
    console.log('WhatsApp message sent:', response.data)
    return response.data
  } catch (error) {
    console.error('Error sending WhatsApp message:', error.response?.data || error.message)
    throw error
  }
}

// Webhook verification (GET request)
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode']
  const token = req.query['hub.verify_token']
  const challenge = req.query['hub.challenge']

  if (mode === 'subscribe' && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    console.log('Webhook verified successfully')
    res.status(200).send(challenge)
  } else {
    console.log('Webhook verification failed')
    res.status(403).send('Forbidden')
  }
})

// Webhook handler (POST request)
router.post('/webhook', async (req, res) => {
  try {
    console.log('Received webhook:', JSON.stringify(req.body, null, 2))
    
    // Initialize Supabase client
    initializeSupabase()
    
    const body = req.body
    
    // Check if it's a WhatsApp message
    if (body.object === 'whatsapp_business_account') {
      const entry = body.entry?.[0]
      const changes = entry?.changes?.[0]
      const value = changes?.value
      
      if (value?.messages) {
        const message = value.messages[0]
        const from = message.from
        const text = message.text?.body || ''
        
        console.log(`Message from ${from}: ${text}`)
        
        // Enhanced message handling with new flow
        if (text.includes('@/contract')) {
          await handleContractRequest(from, text)
        } else if (text.includes('@/witness')) {
          await handleWitnessRequest(from, text)
        } else if (text.startsWith('@create') || text.startsWith('@contract') || text.startsWith('@service')) {
          await handleStreamlinedTemplateWorkflow(from, text)
        } else if (text.toLowerCase().includes('agree')) {
          await handleAgreementConfirmation(from, text)
        } else if (text.match(/^\+?[1-9]\d{1,14}$/)) {
          // Phone number provided
          await handlePhoneNumberProvided(from, text)
        } else if (text === '1' || text.toLowerCase() === 'accept') {
          await handleWitnessAcceptance(from)
        } else if (text === '2' || text.toLowerCase() === 'not interested' || text.toLowerCase() === 'decline') {
          await handleWitnessDecline(from)
        } else if (text === '✅' || text === '🔁') {
          await handleApprovalResponse(from, text)
        } else if (/^\d+$/.test(text.trim())) {
          await handleNumericResponse(from, text)
        } else {
          // Check for active workflow sessions
          const activeSession = await getActiveWorkflowSession(from)
          if (activeSession) {
            await handleWorkflowContinuation(from, text, activeSession)
          } else {
            await handleGeneralMessage(from, text)
          }
        }
      }
    }
    
    res.status(200).send('OK')
  } catch (error) {
    console.error('Webhook error:', error)
    res.status(500).send('Internal Server Error')
  }
})

// Enhanced contract request handler
async function handleContractRequest(phone, text) {
  try {
    console.log(`Processing contract request from ${phone}: ${text}`)
    
    if (text.includes('blank')) {
      await handleBlankContract(phone, text)
    } else if (text.includes('template')) {
      await handleTemplateContract(phone, text)
    } else {
      await sendWhatsAppMessage(phone, 
        "❌ Invalid contract request. Please use:\n" +
        "• @/contract blank - for custom contract\n" +
        "• @/contract template [sector] - for template contract\n\n" +
        "Available sectors: photography, webdev, graphic_design, consulting, freelance"
      )
    }
  } catch (error) {
    console.error('Error in handleContractRequest:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle blank contract request
async function handleBlankContract(phone, text) {
  try {
    console.log(`Processing blank contract request from ${phone}: ${text}`)
    
    // Send blank contract form
    await sendWhatsAppMessage(phone, 
      "📄 **Blank Contract Form**\n\n" +
      "Please provide:\n" +
      "• Service description\n" +
      "• Cost\n" +
      "• Timeline\n" +
      "• Terms & conditions\n\n" +
      "Type your details and I'll create the contract.")
    
  } catch (error) {
    console.error('Error in handleBlankContract:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle template contract request
async function handleTemplateContract(phone, text) {
  try {
    console.log(`Processing template contract request from ${phone}: ${text}`)
    
    // Extract sector from text (e.g., "@/contract template photography")
    const sector = extractSectorFromText(text)
    
    if (!sector) {
      await sendWhatsAppMessage(phone, 
        "❌ Please specify a sector. Available sectors:\n" +
        "• photography\n" +
        "• webdev\n" +
        "• graphic_design\n" +
        "• consulting\n" +
        "• freelance\n\n" +
        "Example: @/contract template photography"
      )
      return
    }
    
    // Get template from database
    const { data: template, error } = await initializeSupabase()
      .from('agreement_templates')
      .select('*')
      .eq('sector', sector)
      .eq('is_public', true)
      .single()
    
    if (error || !template) {
      await sendWhatsAppMessage(phone, 
        `❌ No template found for sector "${sector}". Available sectors:\n` +
        "• photography\n" +
        "• webdev\n" +
        "• graphic_design\n" +
        "• consulting\n" +
        "• freelance"
      )
      return
    }
    
    // Send template to client
    await sendWhatsAppMessage(phone, 
      `📋 **${template.title}**\n\n` +
      `${template.content}\n\n` +
      "Type 'Agree' and your full name to proceed.")
    
    // Store pending agreement
    await storePendingAgreement(phone, template.id, 'template')
    
  } catch (error) {
    console.error('Error in handleTemplateContract:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Extract sector from contract request text
function extractSectorFromText(text) {
  const sectors = ['photography', 'webdev', 'graphic_design', 'consulting', 'freelance']
  const lowerText = text.toLowerCase()
  
  for (const sector of sectors) {
    if (lowerText.includes(sector)) {
      return sector
    }
  }
  
  return null
}

// Store pending agreement
async function storePendingAgreement(phone, templateId, type) {
  try {
    const { data, error } = await initializeSupabase()
      .from('agreements')
      .insert({
        owner_phone: phone,
        template_id: templateId,
        status: 'pending_agreement',
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing pending agreement:', error)
    }
    
    return data
  } catch (error) {
    console.error('Error in storePendingAgreement:', error)
    return null
  }
}

// Handle /@create contract command
async function handleCreateContract(phone, text) {
  try {
    console.log(`Processing create contract command from ${phone}: ${text}`)
    
    // Parse the command: /@create contract TemplateName
    const parts = text.split(' ')
    if (parts.length < 3) {
      await sendWhatsAppMessage(phone, 
        "❌ Invalid command format. Please use: /@create contract [TemplateName]\n\n" +
        "Available templates:\n" +
        "• Website-Design\n" +
        "• Photography\n" +
        "• Consulting\n" +
        "• Freelance-Project"
      )
      return
    }
    
    const templateName = parts[2]
    
    // Fetch template from database
    const { data: template, error } = await initializeSupabase()
      .from('agreement_templates')
      .select('*')
      .eq('name', templateName)
      .single()
    
    if (error || !template) {
      await sendWhatsAppMessage(phone, 
        `❌ Template "${templateName}" not found. Please check the template name and try again.`
      )
      return
    }
    
    // Store the pending contract creation
    const { data: contract, error: contractError } = await initializeSupabase()
      .from('agreements')
      .insert({
        owner_phone: phone,
        template_id: template.id,
        template_name: template.name,
        status: 'pending_scope',
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (contractError) {
      console.error('Error creating contract:', contractError)
      await sendWhatsAppMessage(phone, "❌ Error creating contract. Please try again.")
      return
    }
    
    // Send template details and ask for scope
    await sendWhatsAppMessage(phone, 
      `✅ Found template: **${template.name}**\n\n` +
      `📋 Template Description:\n${template.description}\n\n` +
      `💰 Base Price: $${template.base_price}\n\n` +
      `📝 Please describe the specific scope of work for this contract. Include:\n` +
      `• What exactly will be delivered\n` +
      `• Timeline and deadlines\n` +
      `• Any special requirements\n\n` +
      `Type your description and I'll create the contract for you!`
    )
    
  } catch (error) {
    console.error('Error in handleCreateContract:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Enhanced agreement confirmation handler
async function handleAgreementConfirmation(phone, text) {
  try {
    console.log(`Processing agreement confirmation from ${phone}: ${text}`)
    
    // Extract and validate name from "Agree John Mensah"
    const nameValidation = extractAndValidateName(text)
    if (!nameValidation.valid) {
      await sendWhatsAppMessage(phone, nameValidation.error)
      return
    }
    
    // Find pending agreement for this phone number
    const { data: agreement, error } = await initializeSupabase()
      .from('agreements')
      .select('*')
      .eq('owner_phone', phone)
      .eq('status', 'pending_agreement')
      .single()
    
    if (error || !agreement) {
      await sendWhatsAppMessage(phone, 
        "❌ No pending agreement found. Please use @/contract to start a new contract."
      )
      return
    }
    
    // Update agreement with client name
    const { error: updateError } = await initializeSupabase()
      .from('agreements')
      .update({ 
        signer_name: nameValidation.name,
        status: 'pending_phone_verification'
      })
      .eq('id', agreement.id)
    
    if (updateError) {
      console.error('Error updating agreement:', updateError)
      await sendWhatsAppMessage(phone, "❌ Error processing agreement. Please try again.")
      return
    }
    
    // Ask for phone number
    await sendWhatsAppMessage(phone, 
      "Thanks! Please provide your active phone number - " +
      "this is because sometimes WhatsApp numbers aren't active numbers."
    )
    
  } catch (error) {
    console.error('Error in handleAgreementConfirmation:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Extract and validate name from agreement text
function extractAndValidateName(text) {
  const nameMatch = text.match(/agree\s+([a-zA-Z\s]{2,50})/i)
  if (!nameMatch) {
    return { valid: false, error: "Please provide your full name" }
  }
  
  const fullName = nameMatch[1].trim()
  const nameParts = fullName.split(/\s+/)
  
  // Must have at least 2 parts (first name + last name)
  if (nameParts.length < 2) {
    return { valid: false, error: "Please provide your full name (first name and last name)" }
  }
  
  // Validate name format (letters and spaces only)
  if (!/^[a-zA-Z\s]+$/.test(fullName)) {
    return { valid: false, error: "Name should contain only letters" }
  }
  
  return { valid: true, name: fullName, parts: nameParts }
}

// Handle phone number provided
async function handlePhoneNumberProvided(phone, text) {
  try {
    console.log(`Processing phone number from ${phone}: ${text}`)
    
    // Validate phone number format
    const phoneValidation = validatePhoneNumber(text, phone)
    if (!phoneValidation.valid) {
      await sendWhatsAppMessage(phone, phoneValidation.error)
      return
    }
    
    // Find pending agreement
    const { data: agreement, error } = await initializeSupabase()
      .from('agreements')
      .select('*')
      .eq('owner_phone', phone)
      .eq('status', 'pending_phone_verification')
      .single()
    
    if (error || !agreement) {
      await sendWhatsAppMessage(phone, 
        "❌ No pending agreement found. Please use @/contract to start a new contract."
      )
      return
    }
    
    // Update agreement with phone number
    const { error: updateError } = await initializeSupabase()
      .from('agreements')
      .update({ 
        signer_phone: phoneValidation.phone,
        status: 'ready_for_signing'
      })
      .eq('id', agreement.id)
    
    if (updateError) {
      console.error('Error updating agreement:', updateError)
      await sendWhatsAppMessage(phone, "❌ Error processing phone number. Please try again.")
      return
    }
    
    // Generate secure signing link
    const signingId = generateSecureSigningId()
    const signingUrl = `https://sealia.app/sign/${signingId}`
    
    await sendWhatsAppMessage(phone, 
      "Perfect! Opening secure signing page...\n" +
      `🔗 ${signingUrl}\n\n` +
      "This link is secure and will expire in 10 minutes."
    )
    
  } catch (error) {
    console.error('Error in handlePhoneNumberProvided:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Validate phone number with WhatsApp fallback
function validatePhoneNumber(inputPhone, whatsappPhone) {
  // Validate phone format
  const phoneRegex = /^\+?[1-9]\d{1,14}$/
  if (!phoneRegex.test(inputPhone)) {
    return { valid: false, error: "Invalid phone number format" }
  }
  
  // If validation fails, use WhatsApp number as fallback
  if (!inputPhone || inputPhone.length < 10) {
    return { 
      valid: true, 
      phone: whatsappPhone, 
      source: 'whatsapp',
      warning: "Using WhatsApp number as fallback"
    }
  }
  
  return { valid: true, phone: inputPhone, source: 'input' }
}

// Generate secure signing ID
function generateSecureSigningId() {
  return require('crypto').randomBytes(32).toString('hex')
}

// Handle general messages
async function handleGeneralMessage(phone, text) {
  try {
    console.log(`Processing general message from ${phone}: ${text}`)
    
    // Check if there's a pending contract creation
    const { data: pendingContract, error } = await initializeSupabase()
      .from('agreements')
      .select('*')
      .eq('owner_phone', phone)
      .eq('status', 'pending_scope')
      .single()
    
    if (pendingContract) {
      // This is likely a scope description
      await handleScopeDescription(phone, text, pendingContract)
    } else {
      // Send help message
      await sendWhatsAppMessage(phone, 
        "👋 Welcome to Sealia!\n\n" +
        "I can help you create and manage contracts. Here are the available commands:\n\n" +
        "📝 **Create from Template:**\n" +
        "/@create contract [TemplateName]\n\n" +
        "📋 **Available Templates:**\n" +
        "• Website-Design\n" +
        "• Photography\n" +
        "• Consulting\n" +
        "• Freelance-Project\n\n" +
        "📄 **Create from Scratch:**\n" +
        "/@blank contract [Your Title]\n\n" +
        "Example: /@blank contract Photography Services Agreement\n\n" +
        "Type a command to get started!"
      )
    }
  } catch (error) {
    console.error('Error in handleGeneralMessage:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle scope description
async function handleScopeDescription(phone, text, contract) {
  try {
    console.log(`Processing scope description from ${phone}: ${text}`)
    
    // Use AI to refine the scope description
    const refinedScope = await refineScopeWithAI(text, contract.template_name)
    
    // Update contract with refined scope
    const { error: updateError } = await initializeSupabase()
      .from('agreements')
      .update({ 
        scope_description: text,
        refined_scope: refinedScope,
        status: 'ready_for_client',
        updated_at: new Date().toISOString()
      })
      .eq('id', contract.id)
    
    if (updateError) {
      console.error('Error updating contract scope:', updateError)
      await sendWhatsAppMessage(phone, "❌ Error saving scope. Please try again.")
      return
    }
    
    // Generate contract summary
    const contractSummary = generateContractSummary(contract, refinedScope)
    
    await sendWhatsAppMessage(phone, 
      `✅ Contract created successfully!\n\n` +
      `📋 **Contract Summary:**\n${contractSummary}\n\n` +
      `📱 **Next Steps:**\n` +
      `1. Share this contract with your client\n` +
      `2. Client will receive a verification link\n` +
      `3. Once signed, you'll both receive the final PDF\n\n` +
      `🔗 **Client Phone Number:**\n` +
      `Please provide the client's WhatsApp number to send the contract.`
    )
    
  } catch (error) {
    console.error('Error in handleScopeDescription:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// AI-powered scope refinement
async function refineScopeWithAI(rawScope, templateName) {
  try {
    const isBlankContract = !templateName || templateName.includes('Agreement') || templateName.includes('Contract')
    
    const systemPrompt = isBlankContract 
      ? `You are a legal assistant specializing in contract creation and refinement. 
        Your task is to take raw contract details and create a professional, 
        comprehensive contract that includes all necessary legal elements.
        
        Create a complete contract that includes:
        - Clear identification of all parties
        - Detailed scope of work and deliverables
        - Specific timelines and deadlines
        - Payment terms and conditions
        - Legal clauses and protections
        - Termination and dispute resolution terms
        - Professional formatting and structure`
      : `You are a legal assistant specializing in contract refinement. 
        Your task is to take a raw scope description and refine it into professional, 
        clear contract language that includes specific deliverables, timelines, and terms.
        
        Template: ${templateName}
        
        Return a refined scope that is:
        - Professional and legally clear
        - Includes specific deliverables
        - Mentions timeline and deadlines
        - Includes any relevant terms and conditions
        - Maintains the original intent but makes it contract-ready`
    
    const userPrompt = isBlankContract
      ? `Please create a professional contract based on these details:\n\n${rawScope}`
      : `Please refine this scope description for a ${templateName} contract:\n\n${rawScope}`
    
    const response = await initializeOpenAI().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: userPrompt
        }
      ],
      max_tokens: 800,
      temperature: 0.3
    })
    
    return response.choices[0].message.content
  } catch (error) {
    console.error('Error refining scope with AI:', error)
    // Return original scope if AI fails
    return rawScope
  }
}

// Witness workflow handlers

// Handle witness request from business owner
async function handleWitnessRequest(phone, text) {
  try {
    console.log(`Processing witness request from ${phone}: ${text}`)
    
    // Find pending agreement
    const { data: agreement, error } = await initializeSupabase()
      .from('agreements')
      .select('*')
      .eq('owner_phone', phone)
      .eq('status', 'ready_for_signing')
      .single()
    
    if (error || !agreement) {
      await sendWhatsAppMessage(phone,
        "❌ No pending agreement found. Please create an agreement first using @/contract."
      )
      return
    }
    
    // Update agreement status to awaiting witness
    await initializeSupabase()
      .from('agreements')
      .update({ status: 'awaiting_witness' })
      .eq('id', agreement.id)
    
    await sendWhatsAppMessage(phone,
      "👤 Witness Request\n\n" +
      "Please provide the WhatsApp number of the witness.\n" +
      "Format: +1234567890 or send just the number."
    )
    
  } catch (error) {
    console.error('Error in handleWitnessRequest:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle witness acceptance
async function handleWitnessAcceptance(phone) {
  try {
    console.log(`Processing witness acceptance from ${phone}`)
    
    // Find agreement where this person is the witness
    const { data: agreement, error } = await initializeSupabase()
      .from('agreements')
      .select('*')
      .eq('witness_phone', phone)
      .eq('status', 'witness_pending')
      .single()
    
    if (error || !agreement) {
      await sendWhatsAppMessage(phone,
        "❌ No pending witness request found for this number."
      )
      return
    }
    
    // Update agreement status
    await initializeSupabase()
      .from('agreements')
      .update({ 
        status: 'witness_accepted',
        witness_accepted_at: new Date().toISOString()
      })
      .eq('id', agreement.id)
    
    // Send confirmation to witness
    await sendWhatsAppMessage(phone,
      "✅ Thank you for accepting to be a witness!\n\n" +
      "You will receive the signed contract once all parties have signed."
    )
    
    // Notify client
    await sendWhatsAppMessage(agreement.signer_phone,
      "✅ Witness accepted!\n\n" +
      "Your witness has agreed to witness this contract. " +
      "You can now proceed to sign the agreement."
    )
    
    // Notify business owner
    await sendWhatsAppMessage(agreement.owner_phone,
      "✅ Witness Accepted!\n\n" +
      `Witness has accepted to witness the contract. ` +
      `Waiting for client signature...`
    )
    
  } catch (error) {
    console.error('Error in handleWitnessAcceptance:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle witness decline
async function handleWitnessDecline(phone) {
  try {
    console.log(`Processing witness decline from ${phone}`)
    
    // Find agreement where this person is the witness
    const { data: agreement, error } = await initializeSupabase()
      .from('agreements')
      .select('*')
      .eq('witness_phone', phone)
      .eq('status', 'witness_pending')
      .single()
    
    if (error || !agreement) {
      await sendWhatsAppMessage(phone,
        "❌ No pending witness request found for this number."
      )
      return
    }
    
    // Update agreement status
    await initializeSupabase()
      .from('agreements')
      .update({ 
        status: 'witness_declined',
        witness_declined_at: new Date().toISOString()
      })
      .eq('id', agreement.id)
    
    // Send confirmation to witness
    await sendWhatsAppMessage(phone,
      "✅ Thank you for your response.\n\n" +
      "You have declined to be a witness for this contract."
    )
    
    // Notify client
    await sendWhatsAppMessage(agreement.signer_phone,
      "❌ Witness Declined\n\n" +
      "Your selected witness has declined to witness this contract. " +
      "Please select another witness using @/witness."
    )
    
    // Notify business owner
    await sendWhatsAppMessage(agreement.owner_phone,
      "❌ Witness Declined\n\n" +
      `Witness has declined to witness the contract. ` +
      `Client will need to select another witness.`
    )
    
  } catch (error) {
    console.error('Error in handleWitnessDecline:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// WhatsApp verification endpoints

// POST /api/whatsapp/send-verification - Send verification code to phone number
router.post('/send-verification', async (req, res) => {
  try {
    const { phoneNumber } = req.body
    
    if (!phoneNumber) {
      return res.status(400).json({ error: 'Phone number is required' })
    }
    
    // Generate 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString()
    
    // Send code via WhatsApp
    await sendWhatsAppMessage(phoneNumber, 
      `🔐 Your Sealia verification code is: ${code}\n\n` +
      `This code will expire in 10 minutes.`
    )
    
    // Store code in database
    const { error } = await initializeSupabase()
      .from('verification_codes')
      .insert({
        phone_number: phoneNumber,
        code: code,
        expires_at: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes
      })
    
    if (error) {
      console.error('Error storing verification code:', error)
      return res.status(500).json({ error: 'Failed to send verification code' })
    }
    
    res.json({ success: true, message: 'Verification code sent' })
  } catch (error) {
    console.error('Error sending verification code:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// POST /api/whatsapp/verify-code - Verify code and activate WhatsApp
router.post('/verify-code', async (req, res) => {
  try {
    const { phoneNumber, code, userId } = req.body
    
    if (!phoneNumber || !code) {
      return res.status(400).json({ error: 'Phone number and code are required' })
    }
    
    // Verify code
    const { data, error } = await initializeSupabase()
      .from('verification_codes')
      .select('*')
      .eq('phone_number', phoneNumber)
      .eq('code', code)
      .gt('expires_at', new Date())
      .single()
    
    if (error || !data) {
      return res.status(400).json({ error: 'Invalid or expired code' })
    }
    
    // Update user's WhatsApp verification status
    if (userId) {
      const { error: updateError } = await initializeSupabase()
        .from('users')
        .update({ 
          whatsapp_verified: true, 
          whatsapp_phone: phoneNumber 
        })
        .eq('id', userId)
      
      if (updateError) {
        console.error('Error updating user:', updateError)
        return res.status(500).json({ error: 'Failed to update user' })
      }
    }
    
    // Delete used verification code
    await initializeSupabase()
      .from('verification_codes')
      .delete()
      .eq('id', data.id)
    
    res.json({ success: true, message: 'WhatsApp verified successfully' })
  } catch (error) {
    console.error('Error verifying code:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Generate contract summary
function generateContractSummary(contract, scope) {
  return `
**Contract Title:** ${contract.template_name}
**Scope of Work:** ${scope}
**Status:** Ready for Client Review
**Created:** ${new Date().toLocaleDateString()}
  `.trim()
}

// =====================================================
// TEMPLATE WORKFLOW FUNCTIONS
// =====================================================

// Handle streamlined template workflow
async function handleStreamlinedTemplateWorkflow(phone, text) {
  try {
    console.log(`Processing streamlined template workflow from ${phone}: ${text}`)
    
    // Get user by phone number
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('whatsapp_phone_number', phone)
      .single()
    
    if (userError || !user) {
      await sendWhatsAppMessage(phone, 
        "❌ You're not registered with Sealia. Please contact your business owner to get started."
      )
      return
    }
    
    // Check if user wants to start from blank template or use existing template
    const isBlankTemplate = text.toLowerCase().includes('blank') || text.toLowerCase().includes('custom')
    
    if (isBlankTemplate) {
      // Start blank template workflow
      await handleBlankTemplateWorkflow(phone, user, text)
    } else {
      // Show quick template options
      await handleQuickTemplateSelection(phone, user, text)
    }
    
  } catch (error) {
    console.error('Error in handleStreamlinedTemplateWorkflow:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle blank template workflow
async function handleBlankTemplateWorkflow(phone, user, text) {
  try {
    // Get user's sector preferences for AI context
    const { data: userSectors, error: sectorsError } = await supabase
      .from('user_sector_preferences')
      .select(`
        sector_id,
        sectors!inner(id, name, description)
      `)
      .eq('user_id', user.id)
      .order('is_primary', { ascending: false })
    
    if (sectorsError) {
      console.error('User sectors fetch error:', sectorsError)
      // Continue without sectors if there's an error
    }
    
    // Create session for blank template
    const { data: session, error: sessionError } = await supabase
      .from('whatsapp_sessions')
      .insert({
        user_id: user.id,
        phone_number: phone,
        status: 'active',
        workflow_type: 'blank_template',
        workflow_data: {
          step: 'content_collection',
          business_owner: {
            name: user.full_name,
            business: user.business_name,
            email: user.email,
            phone: user.phone
          },
          user_sectors: userSectors || []
        }
      })
      .select()
      .single()
    
    if (sessionError) {
      console.error('Session creation error:', sessionError)
      await sendWhatsAppMessage(phone, "❌ Failed to start workflow. Please try again later.")
      return
    }
    
    const message = `📄 **Custom Agreement Creation**

I'll help you create a custom agreement. Just tell me about the job:

**What service are you providing?**
• Service description
• Scope of work
• Timeline
• Cost
• Any special terms

Type everything you want in the agreement, and I'll refine it into a professional contract.`
    
    await sendWhatsAppMessage(phone, message)
    
  } catch (error) {
    console.error('Error in handleBlankTemplateWorkflow:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle quick template selection
async function handleQuickTemplateSelection(phone, user, text) {
  try {
    // Get user's sector preferences
    const { data: userSectors, error: sectorsError } = await supabase
      .from('user_sector_preferences')
      .select(`
        sector_id,
        sectors!inner(id, name, description)
      `)
      .eq('user_id', user.id)
      .order('is_primary', { ascending: false })
    
    if (sectorsError) {
      console.error('User sectors fetch error:', sectorsError)
      await sendWhatsAppMessage(phone, "❌ Failed to fetch your business sectors. Please try again later.")
      return
    }
    
    if (!userSectors || userSectors.length === 0) {
      await sendWhatsAppMessage(phone, 
        "❌ No business sectors configured. Please contact support to set up your business sectors first."
      )
      return
    }
    
    // Get templates filtered by user's sectors
    const sectorIds = userSectors.map(us => us.sector_id)
    const { data: templates, error: templatesError } = await supabase
      .from('templates')
      .select(`
        id,
        name,
        title,
        description,
        use_count,
        sector_id,
        sectors!inner(name, description)
      `)
      .eq('status', 'active')
      .eq('is_approved', true)
      .in('sector_id', sectorIds)
      .or('visibility.eq.public,visibility.eq.restricted')
      .order('use_count', { ascending: false })
      .limit(5)
    
    if (templatesError) {
      console.error('Templates fetch error:', templatesError)
      await sendWhatsAppMessage(phone, "❌ Failed to fetch templates. Please try again later.")
      return
    }
    
    if (templates.length === 0) {
      await sendWhatsAppMessage(phone, 
        "❌ No templates available for your business sectors. Try: @create blank - for custom agreement"
      )
      return
    }
    
    // Create session for template selection
    const { data: session, error: sessionError } = await supabase
      .from('whatsapp_sessions')
      .insert({
        user_id: user.id,
        phone_number: phone,
        status: 'active',
        workflow_type: 'quick_template',
        workflow_data: {
          step: 'template_selection',
          templates: templates,
          business_owner: {
            name: user.full_name,
            business: user.business_name,
            email: user.email,
            phone: user.phone
          }
        }
      })
      .select()
      .single()
    
    if (sessionError) {
      console.error('Session creation error:', sessionError)
      await sendWhatsAppMessage(phone, "❌ Failed to start workflow. Please try again later.")
      return
    }
    
    // Group templates by sector for better organization
    const templatesBySector = templates.reduce((acc, template) => {
      const sectorName = template.sectors.name
      if (!acc[sectorName]) {
        acc[sectorName] = []
      }
      acc[sectorName].push(template)
      return acc
    }, {})
    
    let templateList = ''
    let templateIndex = 1
    
    Object.entries(templatesBySector).forEach(([sectorName, sectorTemplates]) => {
      templateList += `\n**${sectorName}:**\n`
      sectorTemplates.forEach(template => {
        templateList += `${templateIndex}️⃣ ${template.title}\n`
        templateIndex++
      })
    })
    
    const userSectorNames = userSectors.map(us => us.sectors.name).join(', ')
    const message = `📄 **Templates for ${userSectorNames}**

${templateList}

**Or type:** @create blank - for custom agreement

Reply with the number (1, 2, 3, etc.) to select a template.`
    
    await sendWhatsAppMessage(phone, message)
    
  } catch (error) {
    console.error('Error in handleQuickTemplateSelection:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle numeric responses (template selection)
async function handleNumericResponse(phone, text) {
  try {
    const templateNumber = parseInt(text.trim())
    
    // Get active session
    const { data: session, error: sessionError } = await supabase
      .from('whatsapp_sessions')
      .select('*')
      .eq('phone_number', phone)
      .eq('status', 'active')
      .eq('workflow_type', 'template_creation')
      .single()
    
    if (sessionError || !session) {
      await sendWhatsAppMessage(phone, "❌ No active workflow found. Please start with @create, @contract, or @service")
      return
    }
    
    const templates = session.workflow_data.templates
    const selectedTemplate = templates[templateNumber - 1]
    
    if (!selectedTemplate) {
      await sendWhatsAppMessage(phone, "❌ Invalid template selection. Please try again.")
      return
    }
    
    // Get full template details
    const { data: template, error: templateError } = await supabase
      .from('templates')
      .select(`
        *,
        template_smart_fields(*)
      `)
      .eq('id', selectedTemplate.id)
      .single()
    
    if (templateError) {
      console.error('Template fetch error:', templateError)
      await sendWhatsAppMessage(phone, "❌ Template not found. Please try again.")
      return
    }
    
    // Update session with selected template
    const updatedWorkflowData = {
      ...session.workflow_data,
      selected_template: template,
      step: 'smart_fields_collection',
      smart_field_values: {},
      current_field_index: 0
    }
    
    const { error: updateError } = await supabase
      .from('whatsapp_sessions')
      .update({
        workflow_data: updatedWorkflowData,
        updated_at: new Date().toISOString()
      })
      .eq('id', session.id)
    
    if (updateError) {
      console.error('Session update error:', updateError)
      await sendWhatsAppMessage(phone, "❌ Failed to update session. Please try again.")
      return
    }
    
    // Start smart field collection
    const smartFields = template.template_smart_fields || []
    const firstField = smartFields[0]
    
    if (!firstField) {
      // No smart fields, proceed to preview
      await sendWhatsAppMessage(phone, "✅ Template selected successfully. No additional information needed.")
      return
    }
    
    const message = `✅ **Template Selected: ${template.title}**

Now I need some information to create your contract.

**${firstField.field_label}**${firstField.is_required ? ' (Required)' : ''}
${firstField.field_placeholder ? `_${firstField.field_placeholder}_` : ''}

Please provide your answer:`
    
    await sendWhatsAppMessage(phone, message)
    
  } catch (error) {
    console.error('Error in handleNumericResponse:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle approval responses
async function handleApprovalResponse(phone, text) {
  try {
    // Get active session
    const { data: session, error: sessionError } = await supabase
      .from('whatsapp_sessions')
      .select('*')
      .eq('phone_number', phone)
      .eq('status', 'active')
      .eq('workflow_type', 'template_creation')
      .single()
    
    if (sessionError || !session) {
      await sendWhatsAppMessage(phone, "❌ No active workflow found. Please start with @create, @contract, or @service")
      return
    }
    
    if (text === '✅') {
      // Approve agreement
      await sendWhatsAppMessage(phone, 
        "✅ **Agreement Approved!**\n\n" +
        "Your agreement has been created and is ready for the client to sign. " +
        "The client will receive a secure signing link via WhatsApp.\n\n" +
        "You can track the agreement status in your dashboard."
      )
      
      // Close session
      await supabase
        .from('whatsapp_sessions')
        .update({
          status: 'completed',
          updated_at: new Date().toISOString()
        })
        .eq('id', session.id)
        
    } else if (text === '🔁') {
      // Edit details
      await sendWhatsAppMessage(phone, 
        "🔁 **Edit Details**\n\n" +
        "What would you like to change? Please provide the updated information."
      )
    }
    
  } catch (error) {
    console.error('Error in handleApprovalResponse:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Get active workflow session
async function getActiveWorkflowSession(phone) {
  try {
    const { data: session, error } = await supabase
      .from('whatsapp_sessions')
      .select('*')
      .eq('phone_number', phone)
      .eq('status', 'active')
      .single()
    
    if (error || !session) return null
    return session
  } catch (error) {
    console.error('Error getting active session:', error)
    return null
  }
}

// Handle workflow continuation
async function handleWorkflowContinuation(phone, text, session) {
  try {
    const workflowType = session.workflow_type
    const step = session.workflow_data.step
    
    if (workflowType === 'blank_template' && step === 'content_collection') {
      await handleBlankTemplateContent(phone, text, session)
    } else if (workflowType === 'quick_template' && step === 'template_selection') {
      await handleQuickTemplateSelection(phone, text, session)
    } else if (workflowType === 'template_creation' && step === 'smart_fields_collection') {
      await handleSmartFieldCollection(phone, text, session)
    }
  } catch (error) {
    console.error('Error in handleWorkflowContinuation:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// Handle blank template content with AI refinement
async function handleBlankTemplateContent(phone, text, session) {
  try {
    console.log(`Processing blank template content from ${phone}: ${text}`)
    
    // Use AI to refine the content with sector awareness
    const refinedContent = await refineContentWithAI(text, session.workflow_data.business_owner, session.workflow_data.user_sectors)
    
    // Check if AI detected missing information
    const missingInfo = await detectMissingInformation(refinedContent)
    
    if (missingInfo.length > 0) {
      const message = `🤖 **AI Analysis Complete**

I've refined your agreement, but I need some additional information:

${missingInfo.map(info => `• ${info}`).join('\n')}

Please provide the missing details, or type "skip" to proceed with what you have.`
      
      await sendWhatsAppMessage(phone, message)
      
      // Update session to wait for missing info
      await supabase
        .from('whatsapp_sessions')
        .update({
          workflow_data: {
            ...session.workflow_data,
            step: 'missing_info_collection',
            refined_content: refinedContent,
            missing_info: missingInfo
          },
          updated_at: new Date().toISOString()
        })
        .eq('id', session.id)
        
    } else {
      // All information is complete, show preview
      await showAgreementPreview(phone, session, refinedContent)
    }
    
  } catch (error) {
    console.error('Error in handleBlankTemplateContent:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

// AI content refinement
async function refineContentWithAI(userContent, businessOwner, userSectors = null) {
  try {
    const openai = initializeOpenAI()
    
    // Get sector information for context
    let sectorContext = ''
    if (userSectors && userSectors.length > 0) {
      const sectorNames = userSectors.map(us => us.sectors.name).join(', ')
      sectorContext = `Business Sectors: ${sectorNames}`
    }
    
    const prompt = `You are a legal contract assistant specializing in ${sectorContext || 'general business services'}. Refine this user input into a professional service agreement:

User Input: "${userContent}"

Business Owner: ${businessOwner.name} (${businessOwner.business})
${sectorContext ? `Business Sectors: ${sectorContext}` : ''}

Please create a professional service agreement that includes:
1. Clear service description
2. Scope of work
3. Timeline/delivery terms
4. Payment terms
5. Standard legal clauses
6. Industry-specific terms and conditions

Format it as a complete contract with proper legal language appropriate for the business sector.`

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 1000,
      temperature: 0.3
    })
    
    return completion.choices[0].message.content
    
  } catch (error) {
    console.error('AI refinement error:', error)
    // Fallback to basic formatting
    return `Service Agreement

This agreement is between ${businessOwner.name} (${businessOwner.business}) and [Client Name] for the following services:

${userContent}

Terms and conditions apply as per standard business practices.`
  }
}

// Detect missing information using AI
async function detectMissingInformation(content) {
  try {
    const openai = initializeOpenAI()
    
    const prompt = `Analyze this contract content and identify missing critical information:

"${content}"

Return a list of missing information items that are essential for a complete service agreement. Focus on:
- Service cost/price
- Timeline/delivery date
- Payment terms
- Specific deliverables
- Client contact information

Return only the missing items, one per line, starting with "- ". If nothing is missing, return "None".`

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 200,
      temperature: 0.1
    })
    
    const response = completion.choices[0].message.content
    const missingItems = response.split('\n')
      .filter(line => line.trim().startsWith('- '))
      .map(line => line.replace('- ', '').trim())
      .filter(item => item && item !== 'None')
    
    return missingItems
    
  } catch (error) {
    console.error('AI missing info detection error:', error)
    return []
  }
}

// Show agreement preview
async function showAgreementPreview(phone, session, content) {
  try {
    const businessOwner = session.workflow_data.business_owner
    const currentDate = new Date().toLocaleDateString()
    
    const preview = `📄 **Agreement Preview**

**Service Agreement**
Date: ${currentDate}
Provider: ${businessOwner.name} (${businessOwner.business})
Client: [Client will provide during signing]

**Agreement Content:**
${content.substring(0, 300)}${content.length > 300 ? '...' : ''}

---
Reply ✅ to create this agreement, or 🔁 to edit the content.`
    
    await sendWhatsAppMessage(phone, preview)
    
    // Update session to preview step
    await supabase
      .from('whatsapp_sessions')
      .update({
        workflow_data: {
          ...session.workflow_data,
          step: 'preview_approval',
          final_content: content
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', session.id)
      
  } catch (error) {
    console.error('Error in showAgreementPreview:', error)
    await sendWhatsAppMessage(phone, "❌ An error occurred. Please try again later.")
  }
}

export default router
