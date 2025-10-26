import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'

// Load environment variables
dotenv.config()

// Debug environment variables
console.log('Environment check:')
console.log('SUPABASE_URL:', process.env.SUPABASE_URL ? '✅ Loaded' : '❌ Missing')
console.log('PORT:', process.env.PORT || '❌ Missing')
console.log('NODE_ENV:', process.env.NODE_ENV || '❌ Missing')
console.log('OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? '✅ Loaded' : '❌ Missing')
console.log('WHATSAPP_ACCESS_TOKEN:', process.env.WHATSAPP_ACCESS_TOKEN ? '✅ Loaded' : '❌ Missing')
console.log('WHATSAPP_PHONE_NUMBER_ID:', process.env.WHATSAPP_PHONE_NUMBER_ID ? '✅ Loaded' : '❌ Missing')

const app = express()
const PORT = process.env.PORT || 5000

// Trust proxy for ngrok and rate limiting
app.set('trust proxy', 1)

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// Middleware
app.use(helmet())
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? 'https://sealia.app' 
    : 'http://localhost:3000',
  credentials: true
}))

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
})
app.use('/api/', limiter)

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Sealia API is running' })
})

// Import routes (after environment variables are loaded)
import authRoutes from './routes/auth.js'
import agreementRoutes from './routes/agreements.js'
import signatureRoutes from './routes/signatures.js'
import whatsappRoutes from './routes/whatsapp.js'
import templateRoutes from './routes/templates.js'
import biometricRoutes from './routes/biometric.js'
import evidenceRoutes from './routes/evidence.js'
import cleanupRoutes from './routes/cleanup.js'
import securityRoutes from './routes/security.js'
import profileRoutes from './routes/profile.js'
import signingLinksRoutes from './routes/signing-links.js'
import adminRoutes from './routes/admin.js'
import analyticsRoutes from './routes/analytics.js'
import clientsRoutes from './routes/clients.js'
import teamRoutes from './routes/team.js'
import businessDashboardRoutes from './routes/business-dashboard.js'
import templatesRoutes from './routes/templates.js'
import pdfGenerationRoutes from './routes/pdf-generation.js'
import whatsappTemplatesRoutes from './routes/whatsapp-templates.js'
import businessOwnerSigningRoutes from './routes/business-owner-signing.js'
import sectorsRoutes from './routes/sectors.js'
import usersRoutes from './routes/users.js'
import superAdminRoutes from './routes/superAdmin.js'

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/agreements', agreementRoutes)
app.use('/api/signatures', signatureRoutes)
app.use('/api/whatsapp', whatsappRoutes)
app.use('/api/templates', templateRoutes)
app.use('/api/biometric', biometricRoutes)
app.use('/api/evidence', evidenceRoutes)
app.use('/api/cleanup', cleanupRoutes)
app.use('/api/security', securityRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/signing-links', signingLinksRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/clients', clientsRoutes)
app.use('/api/team', teamRoutes)
app.use('/api/business-dashboard', businessDashboardRoutes)
app.use('/api/templates', templatesRoutes)
app.use('/api/pdf', pdfGenerationRoutes)
app.use('/api/whatsapp-templates', whatsappTemplatesRoutes)
app.use('/api/business-owner-signing', businessOwnerSigningRoutes)
app.use('/api/sectors', sectorsRoutes)
app.use('/api/users', usersRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/super-admin', superAdminRoutes)

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack)
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  })
})

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Sealia backend server running on port ${PORT}`)
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`)
  console.log(`🌐 Network access: http://[YOUR_IP]:${PORT}/api/health`)
  console.log(`📱 To find your IP: ipconfig (Windows) or ifconfig (Mac/Linux)`)
})
