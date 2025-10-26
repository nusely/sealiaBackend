import express from 'express'
import { supabase } from '../config/supabase.js'
import SealiaPDFGenerator from '../utils/pdf-generator.js'
import { createClient } from '@supabase/supabase-js'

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

// POST /api/pdf/generate - Generate PDF from agreement
router.post('/generate', authenticateUser, async (req, res) => {
  try {
    const { 
      agreement_id, 
      smart_field_values = {},
      include_witness = false,
      witness_info = null
    } = req.body

    const userId = req.user.id

    // Get agreement details
    const { data: agreement, error: agreementError } = await supabase.instance
      .from('agreements')
      .select(`
        *,
        agreement_templates!inner(*),
        users!agreements_creator_id_fkey(*)
      `)
      .eq('id', agreement_id)
      .eq('creator_id', userId)
      .single()

    if (agreementError) {
      console.error('Agreement fetch error:', agreementError)
      return res.status(400).json({ error: 'Agreement not found' })
    }

    // Get signatures for this agreement
    const { data: signatures, error: signaturesError } = await supabase.instance
      .from('signatures')
      .select('*')
      .eq('agreement_id', agreement_id)
      .order('created_at', { ascending: true })

    if (signaturesError) {
      console.error('Signatures fetch error:', signaturesError)
      return res.status(400).json({ error: 'Failed to fetch signatures' })
    }

    // Get business owner information
    const businessOwner = agreement.users

    // Generate PDF
    const pdfGenerator = new SealiaPDFGenerator()
    const pdfDoc = await pdfGenerator.generateAgreementPDF({
      template: agreement.agreement_templates,
      agreement: agreement,
      businessOwner: businessOwner,
      clientInfo: {
        name: agreement.signer_name,
        email: agreement.signer_email,
        phone: agreement.signer_phone
      },
      smartFieldValues: smart_field_values,
      signatures: signatures || [],
      witnessInfo: include_witness ? witness_info : null
    })

    // Get PDF buffer
    const pdfBuffer = await pdfGenerator.getPDFBuffer()

    // Store PDF in Supabase Storage
    const fileName = `agreements/${agreement_id}/signed_agreement_${Date.now()}.pdf`
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('sealia-documents')
      .upload(fileName, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: true
      })

    if (uploadError) {
      console.error('PDF upload error:', uploadError)
      return res.status(500).json({ error: 'Failed to store PDF' })
    }

    // Get public URL for the PDF
    const { data: urlData } = supabase.storage
      .from('sealia-documents')
      .getPublicUrl(fileName)

    // Update agreement with PDF URL
    const { error: updateError } = await supabase.instance
      .from('agreements')
      .update({ 
        pdf_url: urlData.publicUrl,
        updated_at: new Date().toISOString()
      })
      .eq('id', agreement_id)

    if (updateError) {
      console.error('Agreement update error:', updateError)
      // Don't fail the request, just log the error
    }

    // Set response headers for PDF download
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="agreement_${agreement.verification_id}.pdf"`)
    res.setHeader('Content-Length', pdfBuffer.length)

    // Send PDF buffer
    res.send(pdfBuffer)

  } catch (error) {
    console.error('PDF generation error:', error)
    res.status(500).json({ error: 'Failed to generate PDF' })
  }
})

// GET /api/pdf/preview/:agreement_id - Preview PDF without saving
router.get('/preview/:agreement_id', authenticateUser, async (req, res) => {
  try {
    const { agreement_id } = req.params
    const userId = req.user.id

    // Get agreement details
    const { data: agreement, error: agreementError } = await supabase.instance
      .from('agreements')
      .select(`
        *,
        agreement_templates!inner(*),
        users!agreements_creator_id_fkey(*)
      `)
      .eq('id', agreement_id)
      .eq('creator_id', userId)
      .single()

    if (agreementError) {
      console.error('Agreement fetch error:', agreementError)
      return res.status(400).json({ error: 'Agreement not found' })
    }

    // Get signatures for this agreement
    const { data: signatures, error: signaturesError } = await supabase.instance
      .from('signatures')
      .select('*')
      .eq('agreement_id', agreement_id)
      .order('created_at', { ascending: true })

    if (signaturesError) {
      console.error('Signatures fetch error:', signaturesError)
      return res.status(400).json({ error: 'Failed to fetch signatures' })
    }

    // Generate PDF preview
    const pdfGenerator = new SealiaPDFGenerator()
    const pdfDoc = await pdfGenerator.generateAgreementPDF({
      template: agreement.agreement_templates,
      agreement: agreement,
      businessOwner: agreement.users,
      clientInfo: {
        name: agreement.signer_name,
        email: agreement.signer_email,
        phone: agreement.signer_phone
      },
      smartFieldValues: {}, // Empty for preview
      signatures: signatures || []
    })

    // Get PDF buffer
    const pdfBuffer = await pdfGenerator.getPDFBuffer()

    // Set response headers for PDF preview
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="preview_${agreement.verification_id}.pdf"`)
    res.setHeader('Content-Length', pdfBuffer.length)

    // Send PDF buffer
    res.send(pdfBuffer)

  } catch (error) {
    console.error('PDF preview error:', error)
    res.status(500).json({ error: 'Failed to generate PDF preview' })
  }
})

// GET /api/pdf/verify/:verification_id - Verify PDF authenticity
router.get('/verify/:verification_id', async (req, res) => {
  try {
    const { verification_id } = req.params

    // Get agreement by verification ID
    const { data: agreement, error: agreementError } = await supabase.instance
      .from('agreements')
      .select(`
        *,
        agreement_templates!inner(*),
        users!agreements_creator_id_fkey(*),
        signatures(*)
      `)
      .eq('verification_id', verification_id)
      .single()

    if (agreementError) {
      console.error('Agreement fetch error:', agreementError)
      return res.status(404).json({ error: 'Agreement not found' })
    }

    // Return verification information
    res.json({
      verified: true,
      agreement: {
        id: agreement.id,
        title: agreement.title,
        status: agreement.status,
        created_at: agreement.created_at,
        signed_at: agreement.signed_at,
        verification_id: agreement.verification_id,
        pdf_url: agreement.pdf_url
      },
      business_owner: {
        name: agreement.users.full_name,
        business: agreement.users.business_name,
        email: agreement.users.email
      },
      client: {
        name: agreement.signer_name,
        email: agreement.signer_email,
        phone: agreement.signer_phone
      },
      signatures: agreement.signatures.map(sig => ({
        signer: sig.signer_name,
        method: sig.signature_method,
        signed_at: sig.created_at,
        verified: true
      })),
      template: {
        name: agreement.agreement_templates.name,
        version: agreement.agreement_templates.version
      }
    })

  } catch (error) {
    console.error('PDF verification error:', error)
    res.status(500).json({ error: 'Failed to verify PDF' })
  }
})

// POST /api/pdf/template-preview - Preview PDF from template
router.post('/template-preview', authenticateUser, async (req, res) => {
  try {
    const { 
      template_id, 
      smart_field_values = {},
      client_info = {}
    } = req.body

    const userId = req.user.id

    // Get template details
    const { data: template, error: templateError } = await supabase.instance
      .from('templates')
      .select('*')
      .eq('id', template_id)
      .single()

    if (templateError) {
      console.error('Template fetch error:', templateError)
      return res.status(400).json({ error: 'Template not found' })
    }

    // Get user information
    const { data: user, error: userError } = await supabase.instance
      .from('users')
      .select('*')
      .eq('id', userId)
      .single()

    if (userError) {
      console.error('User fetch error:', userError)
      return res.status(400).json({ error: 'User not found' })
    }

    // Create mock agreement for preview
    const mockAgreement = {
      id: 'preview-' + Date.now(),
      title: template.title,
      verification_id: 'PREVIEW-' + Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString(),
      signer_name: client_info.name || '[Client Name]',
      signer_email: client_info.email || '[client@example.com]',
      signer_phone: client_info.phone || '[Phone Number]'
    }

    // Generate PDF preview
    const pdfGenerator = new SealiaPDFGenerator()
    const pdfDoc = await pdfGenerator.generateAgreementPDF({
      template: template,
      agreement: mockAgreement,
      businessOwner: user,
      clientInfo: {
        name: client_info.name || '[Client Name]',
        email: client_info.email || '[client@example.com]',
        phone: client_info.phone || '[Phone Number]'
      },
      smartFieldValues: smart_field_values,
      signatures: [] // No signatures in preview
    })

    // Get PDF buffer
    const pdfBuffer = await pdfGenerator.getPDFBuffer()

    // Set response headers for PDF preview
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="template_preview_${template.name}.pdf"`)
    res.setHeader('Content-Length', pdfBuffer.length)

    // Send PDF buffer
    res.send(pdfBuffer)

  } catch (error) {
    console.error('Template preview error:', error)
    res.status(500).json({ error: 'Failed to generate template preview' })
  }
})

export default router


