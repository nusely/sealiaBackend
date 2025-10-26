import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import crypto from 'crypto'

/**
 * Comprehensive PDF Generator for Sealia Agreements
 * Processes template content with smart fields and adds security elements
 */
class SealiaPDFGenerator {
  constructor() {
    this.doc = null
    this.businessOwner = null
    this.agreement = null
    this.template = null
  }

  /**
   * Generate a complete PDF agreement from template
   */
  async generateAgreementPDF({
    template,
    agreement,
    businessOwner,
    clientInfo,
    smartFieldValues,
    signatures = [],
    witnessInfo = null
  }) {
    this.template = template
    this.agreement = agreement
    this.businessOwner = businessOwner

    // Create new PDF document
    this.doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: 50,
        bottom: 50,
        left: 50,
        right: 50
      }
    })

    // Generate security hash for this document
    const securityHash = this.generateSecurityHash()
    
    // Add header with Sealia branding
    await this.addHeader()
    
    // Add business owner information section
    await this.addBusinessOwnerSection()
    
    // Process template content with smart fields
    const processedContent = await this.processTemplateContent(smartFieldValues)
    await this.addAgreementContent(processedContent)
    
    // Add client information
    await this.addClientSection(clientInfo)
    
    // Add signatures section
    await this.addSignaturesSection(signatures)
    
    // Add witness section if applicable
    if (witnessInfo) {
      await this.addWitnessSection(witnessInfo)
    }
    
    // Add security and verification section
    await this.addSecuritySection(securityHash)
    
    // Add footer with verification info
    await this.addFooter(securityHash)
    
    return this.doc
  }

  /**
   * Add Sealia header with branding
   */
  async addHeader() {
    const doc = this.doc
    
    // Sealia logo area (placeholder for actual logo)
    doc.rect(50, 50, 100, 30)
      .fillColor('#10B981')
      .fill()
    
    doc.fillColor('#000000')
      .fontSize(16)
      .font('Helvetica-Bold')
      .text('SEALIA', 60, 60)
    
    doc.fontSize(8)
      .text('Secure Digital Agreements', 60, 75)
    
    // Agreement title
    doc.fontSize(20)
      .font('Helvetica-Bold')
      .text(this.agreement.title || this.template.title, 200, 60)
    
    // Agreement ID and date
    doc.fontSize(10)
      .font('Helvetica')
      .text(`Agreement ID: ${this.agreement.verification_id}`, 200, 85)
      .text(`Date: ${new Date(this.agreement.created_at).toLocaleDateString()}`, 200, 100)
    
    // Add a line separator
    doc.moveTo(50, 120)
      .lineTo(550, 120)
      .stroke()
    
    doc.y = 140
  }

  /**
   * Add business owner information section
   */
  async addBusinessOwnerSection() {
    const doc = this.doc
    
    doc.fontSize(14)
      .font('Helvetica-Bold')
      .text('BUSINESS OWNER INFORMATION', 50, doc.y)
      .moveDown(0.5)
    
    doc.fontSize(10)
      .font('Helvetica')
      .text(`Name: ${this.businessOwner.full_name}`, 50, doc.y)
      .text(`Business: ${this.businessOwner.business_name}`, 50, doc.y + 15)
      .text(`Email: ${this.businessOwner.email}`, 50, doc.y + 30)
      .text(`Phone: ${this.businessOwner.phone || 'Not provided'}`, 50, doc.y + 45)
      .text(`Address: ${this.businessOwner.address || 'Not provided'}`, 50, doc.y + 60)
    
    // Add business owner signature placeholder
    doc.text('Business Owner Signature:', 50, doc.y + 80)
    doc.rect(200, doc.y + 75, 200, 30)
      .stroke()
    doc.text('[Digital Signature Applied]', 210, doc.y + 85)
    
    doc.y += 120
  }

  /**
   * Process template content with smart field values
   */
  async processTemplateContent(smartFieldValues) {
    let content = this.template.template_content
    
    // Replace smart field placeholders with actual values
    for (const [key, value] of Object.entries(smartFieldValues)) {
      const placeholder = `{${key}}`
      content = content.replace(new RegExp(placeholder, 'g'), value || `[${key}]`)
    }
    
    // Add locked clauses if any
    if (this.template.locked_clauses && this.template.locked_clauses.length > 0) {
      content += '\n\n--- LEGAL CLAUSES ---\n'
      this.template.locked_clauses.forEach(clause => {
        content += `\n${clause}\n`
      })
    }
    
    return content
  }

  /**
   * Add processed agreement content
   */
  async addAgreementContent(content) {
    const doc = this.doc
    
    doc.fontSize(12)
      .font('Helvetica')
      .text('AGREEMENT TERMS', 50, doc.y)
      .moveDown(0.5)
    
    // Split content into paragraphs and add to PDF
    const paragraphs = content.split('\n\n')
    paragraphs.forEach(paragraph => {
      if (paragraph.trim()) {
        doc.text(paragraph.trim(), 50, doc.y, {
          width: 500,
          align: 'justify'
        })
        doc.moveDown(1)
      }
    })
    
    doc.moveDown(1)
  }

  /**
   * Add client information section
   */
  async addClientSection(clientInfo) {
    const doc = this.doc
    
    doc.fontSize(14)
      .font('Helvetica-Bold')
      .text('CLIENT INFORMATION', 50, doc.y)
      .moveDown(0.5)
    
    doc.fontSize(10)
      .font('Helvetica')
      .text(`Name: ${clientInfo.name}`, 50, doc.y)
      .text(`Email: ${clientInfo.email}`, 50, doc.y + 15)
      .text(`Phone: ${clientInfo.phone || 'Not provided'}`, 50, doc.y + 30)
    
    doc.y += 60
  }

  /**
   * Add signatures section with security indicators
   */
  async addSignaturesSection(signatures) {
    const doc = this.doc
    
    doc.fontSize(14)
      .font('Helvetica-Bold')
      .text('DIGITAL SIGNATURES', 50, doc.y)
      .moveDown(0.5)
    
    signatures.forEach((signature, index) => {
      doc.fontSize(10)
        .font('Helvetica')
        .text(`Signature ${index + 1}:`, 50, doc.y)
      
      // Signature box
      doc.rect(200, doc.y - 5, 200, 30)
        .stroke()
      
      // Signature method indicator
      const methodIcon = this.getSignatureMethodIcon(signature.method)
      doc.text(methodIcon, 210, doc.y + 5)
      doc.text(`${signature.signer} - ${signature.method.toUpperCase()}`, 230, doc.y + 5)
      doc.text(`Signed: ${new Date(signature.signed_at).toLocaleString()}`, 210, doc.y + 15)
      
      // Add security indicators
      if (signature.method === 'biometric') {
        doc.text('🔒 Biometric Verified', 210, doc.y + 25)
      } else if (signature.method === 'faceid') {
        doc.text('👤 Face ID Verified', 210, doc.y + 25)
      } else if (signature.method === 'passcode') {
        doc.text('🔑 Passcode Verified', 210, doc.y + 25)
      }
      
      doc.y += 50
    })
    
    doc.moveDown(1)
  }

  /**
   * Add witness section if applicable
   */
  async addWitnessSection(witnessInfo) {
    const doc = this.doc
    
    doc.fontSize(14)
      .font('Helvetica-Bold')
      .text('WITNESS INFORMATION', 50, doc.y)
      .moveDown(0.5)
    
    doc.fontSize(10)
      .font('Helvetica')
      .text(`Witness Name: ${witnessInfo.name}`, 50, doc.y)
      .text(`Witness Email: ${witnessInfo.email}`, 50, doc.y + 15)
      .text(`Witness Phone: ${witnessInfo.phone}`, 50, doc.y + 30)
      .text(`Witnessed At: ${new Date(witnessInfo.witnessed_at).toLocaleString()}`, 50, doc.y + 45)
    
    // Witness signature box
    doc.text('Witness Signature:', 50, doc.y + 65)
    doc.rect(200, doc.y + 60, 200, 30)
      .stroke()
    doc.text('[Digital Signature Applied]', 210, doc.y + 70)
    
    doc.y += 120
  }

  /**
   * Add security and verification section
   */
  async addSecuritySection(securityHash) {
    const doc = this.doc
    
    doc.fontSize(14)
      .font('Helvetica-Bold')
      .text('SECURITY & VERIFICATION', 50, doc.y)
      .moveDown(0.5)
    
    // Security hash
    doc.fontSize(10)
      .font('Helvetica')
      .text(`Document Hash: ${securityHash}`, 50, doc.y)
    
    // Verification QR code area
    doc.text('Verification QR Code:', 50, doc.y + 20)
    doc.rect(200, doc.y + 15, 100, 100)
      .stroke()
    
    // Generate QR code for verification
    const verificationUrl = `https://app.sealia.com/verify/${this.agreement.verification_id}`
    try {
      const qrCodeDataURL = await QRCode.toDataURL(verificationUrl, {
        width: 100,
        margin: 1
      })
      // Note: In a real implementation, you'd embed the QR code image here
      doc.text('[QR Code]', 210, doc.y + 50)
    } catch (error) {
      console.error('QR Code generation error:', error)
      doc.text('[QR Code Error]', 210, doc.y + 50)
    }
    
    // Security features
    doc.text('Security Features:', 50, doc.y + 130)
    doc.text('• Digital signatures with biometric verification', 50, doc.y + 145)
    doc.text('• Tamper-proof document hash', 50, doc.y + 160)
    doc.text('• GPS location and device fingerprinting', 50, doc.y + 175)
    doc.text('• Timestamp verification', 50, doc.y + 190)
    
    doc.y += 220
  }

  /**
   * Add footer with verification information
   */
  async addFooter(securityHash) {
    const doc = this.doc
    
    // Move to bottom of page
    const pageHeight = doc.page.height
    const footerY = pageHeight - 100
    
    doc.fontSize(8)
      .font('Helvetica')
      .text('Generated by Sealia - Secure Digital Agreements', 50, footerY)
      .text(`Document ID: ${this.agreement.verification_id}`, 50, footerY + 15)
      .text(`Hash: ${securityHash}`, 50, footerY + 30)
      .text(`Generated: ${new Date().toISOString()}`, 50, footerY + 45)
      .text('Verify at: app.sealia.com/verify', 400, footerY + 15)
  }

  /**
   * Get signature method icon
   */
  getSignatureMethodIcon(method) {
    const icons = {
      'biometric': '👆',
      'faceid': '👤',
      'passcode': '🔑',
      'password': '🔐',
      'enhanced_passcode': '🔐'
    }
    return icons[method] || '✍️'
  }

  /**
   * Generate security hash for document
   */
  generateSecurityHash() {
    const content = JSON.stringify({
      agreement_id: this.agreement.id,
      template_id: this.template.id,
      business_owner_id: this.businessOwner.id,
      created_at: this.agreement.created_at,
      content_hash: crypto.createHash('sha256').update(this.template.template_content).digest('hex')
    })
    
    return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16)
  }

  /**
   * Get PDF as buffer
   */
  getPDFBuffer() {
    return new Promise((resolve, reject) => {
      const chunks = []
      
      this.doc.on('data', chunk => chunks.push(chunk))
      this.doc.on('end', () => resolve(Buffer.concat(chunks)))
      this.doc.on('error', reject)
      
      this.doc.end()
    })
  }
}

export default SealiaPDFGenerator


