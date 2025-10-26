import express from 'express'
import { initializeSupabase } from '../utils/supabase.js'
import crypto from 'crypto'

const router = express.Router()

// =====================================================
// BIOMETRIC AUTHENTICATION ROUTES
// =====================================================

// Get WebAuthn challenge for registration
router.post('/webauthn/register/begin', async (req, res) => {
  try {
    const { userId, agreementId } = req.body
    
    if (!userId || !agreementId) {
      return res.status(400).json({ error: 'Missing userId or agreementId' })
    }
    
    // Generate challenge
    const challenge = crypto.randomBytes(32).toString('base64url')
    
    // Store challenge temporarily
    const { error } = await initializeSupabase()
      .from('webauthn_challenges')
      .insert({
        user_id: userId,
        agreement_id: agreementId,
        challenge: challenge,
        type: 'registration',
        expires_at: new Date(Date.now() + 5 * 60 * 1000) // 5 minutes
      })
    
    if (error) {
      console.error('Error storing challenge:', error)
      return res.status(500).json({ error: 'Failed to create challenge' })
    }
    
    // Get device capabilities
    const deviceCapabilities = await getDeviceCapabilities(req)
    
    res.json({
      challenge: challenge,
      rp: {
        name: 'Sealia',
        id: process.env.DOMAIN || 'localhost'
      },
      user: {
        id: userId,
        name: req.body.userName || 'User',
        displayName: req.body.userDisplayName || 'User'
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // ES256
        { type: 'public-key', alg: -257 } // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform', // Prefer platform authenticators (Face ID, Touch ID)
        userVerification: 'required',
        residentKey: 'preferred'
      },
      timeout: 300000, // 5 minutes
      attestation: 'direct',
      deviceCapabilities: deviceCapabilities
    })
  } catch (error) {
    console.error('Error in WebAuthn register begin:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Complete WebAuthn registration
router.post('/webauthn/register/complete', async (req, res) => {
  try {
    const { 
      userId, 
      agreementId, 
      credential, 
      challenge,
      deviceInfo,
      locationInfo 
    } = req.body
    
    // Verify challenge
    const { data: storedChallenge, error: challengeError } = await initializeSupabase()
      .from('webauthn_challenges')
      .select('*')
      .eq('user_id', userId)
      .eq('agreement_id', agreementId)
      .eq('challenge', challenge)
      .eq('type', 'registration')
      .gte('expires_at', new Date().toISOString())
      .single()
    
    if (challengeError || !storedChallenge) {
      return res.status(400).json({ error: 'Invalid or expired challenge' })
    }
    
    // Verify credential
    const verificationResult = await verifyWebAuthnCredential(credential, challenge)
    
    if (!verificationResult.valid) {
      return res.status(400).json({ error: 'Invalid credential' })
    }
    
    // Store credential
    const { data: storedCredential, error: storeError } = await initializeSupabase()
      .from('webauthn_credentials')
      .insert({
        user_id: userId,
        agreement_id: agreementId,
        credential_id: credential.id,
        public_key: credential.publicKey,
        counter: verificationResult.counter,
        device_info: deviceInfo,
        location_info: locationInfo,
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (storeError) {
      console.error('Error storing credential:', storeError)
      return res.status(500).json({ error: 'Failed to store credential' })
    }
    
    // Clean up challenge
    await initializeSupabase()
      .from('webauthn_challenges')
      .delete()
      .eq('id', storedChallenge.id)
    
    res.json({ 
      success: true, 
      credentialId: storedCredential.id,
      securityLevel: calculateSecurityLevel(deviceInfo, locationInfo)
    })
  } catch (error) {
    console.error('Error in WebAuthn register complete:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get WebAuthn challenge for authentication
router.post('/webauthn/authenticate/begin', async (req, res) => {
  try {
    const { agreementId } = req.body
    
    if (!agreementId) {
      return res.status(400).json({ error: 'Missing agreementId' })
    }
    
    // Get stored credentials for this agreement
    const { data: credentials, error } = await initializeSupabase()
      .from('webauthn_credentials')
      .select('*')
      .eq('agreement_id', agreementId)
    
    if (error || !credentials || credentials.length === 0) {
      return res.status(404).json({ error: 'No credentials found for this agreement' })
    }
    
    // Generate challenge
    const challenge = crypto.randomBytes(32).toString('base64url')
    
    // Store challenge
    const { error: challengeError } = await initializeSupabase()
      .from('webauthn_challenges')
      .insert({
        agreement_id: agreementId,
        challenge: challenge,
        type: 'authentication',
        expires_at: new Date(Date.now() + 5 * 60 * 1000) // 5 minutes
      })
    
    if (challengeError) {
      console.error('Error storing challenge:', challengeError)
      return res.status(500).json({ error: 'Failed to create challenge' })
    }
    
    res.json({
      challenge: challenge,
      allowCredentials: credentials.map(cred => ({
        type: 'public-key',
        id: cred.credential_id,
        transports: ['internal', 'hybrid']
      })),
      timeout: 300000, // 5 minutes
      userVerification: 'required'
    })
  } catch (error) {
    console.error('Error in WebAuthn authenticate begin:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Complete WebAuthn authentication
router.post('/webauthn/authenticate/complete', async (req, res) => {
  try {
    const { 
      agreementId, 
      credential, 
      challenge,
      deviceInfo,
      locationInfo 
    } = req.body
    
    // Verify challenge
    const { data: storedChallenge, error: challengeError } = await initializeSupabase()
      .from('webauthn_challenges')
      .select('*')
      .eq('agreement_id', agreementId)
      .eq('challenge', challenge)
      .eq('type', 'authentication')
      .gte('expires_at', new Date().toISOString())
      .single()
    
    if (challengeError || !storedChallenge) {
      return res.status(400).json({ error: 'Invalid or expired challenge' })
    }
    
    // Get stored credential
    const { data: storedCredential, error: credError } = await initializeSupabase()
      .from('webauthn_credentials')
      .select('*')
      .eq('agreement_id', agreementId)
      .eq('credential_id', credential.id)
      .single()
    
    if (credError || !storedCredential) {
      return res.status(400).json({ error: 'Invalid credential' })
    }
    
    // Verify credential
    const verificationResult = await verifyWebAuthnCredential(credential, challenge, storedCredential)
    
    if (!verificationResult.valid) {
      return res.status(400).json({ error: 'Authentication failed' })
    }
    
    // Update credential counter
    await initializeSupabase()
      .from('webauthn_credentials')
      .update({ counter: verificationResult.counter })
      .eq('id', storedCredential.id)
    
    // Clean up challenge
    await initializeSupabase()
      .from('webauthn_challenges')
      .delete()
      .eq('id', storedChallenge.id)
    
    // Create signature record
    const signatureData = {
      agreement_id: agreementId,
      signature_type: 'fingerprint',
      signature_hash: crypto.createHash('sha256').update(credential.id).digest('hex'),
      signature_data: {
        credential_id: credential.id,
        device_info: deviceInfo,
        location_info: locationInfo,
        verification_result: verificationResult
      },
      device_info: deviceInfo,
      location_info: locationInfo,
      security_level: calculateSecurityLevel(deviceInfo, locationInfo),
      signed_at: new Date().toISOString()
    }
    
    const { data: signature, error: signatureError } = await initializeSupabase()
      .from('signatures')
      .insert(signatureData)
      .select()
      .single()
    
    if (signatureError) {
      console.error('Error creating signature:', signatureError)
      return res.status(500).json({ error: 'Failed to create signature' })
    }
    
    res.json({ 
      success: true, 
      signatureId: signature.id,
      securityLevel: signatureData.security_level
    })
  } catch (error) {
    console.error('Error in WebAuthn authenticate complete:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// =====================================================
// ENHANCED PASSCODE AUTHENTICATION
// =====================================================

// Create enhanced passcode
router.post('/passcode/create', async (req, res) => {
  try {
    const { agreementId, passcode, deviceInfo, locationInfo } = req.body
    
    if (!agreementId || !passcode) {
      return res.status(400).json({ error: 'Missing agreementId or passcode' })
    }
    
    // Validate passcode strength
    const passcodeValidation = validatePasscodeStrength(passcode)
    if (!passcodeValidation.valid) {
      return res.status(400).json({ error: passcodeValidation.error })
    }
    
    // Hash passcode
    const hashedPasscode = crypto.createHash('sha256').update(passcode).digest('hex')
    
    // Store passcode
    const { data: storedPasscode, error } = await initializeSupabase()
      .from('enhanced_passcodes')
      .insert({
        agreement_id: agreementId,
        passcode_hash: hashedPasscode,
        device_info: deviceInfo,
        location_info: locationInfo,
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing passcode:', error)
      return res.status(500).json({ error: 'Failed to store passcode' })
    }
    
    res.json({ 
      success: true, 
      passcodeId: storedPasscode.id,
      securityLevel: calculateSecurityLevel(deviceInfo, locationInfo)
    })
  } catch (error) {
    console.error('Error in create passcode:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Verify enhanced passcode
router.post('/passcode/verify', async (req, res) => {
  try {
    const { agreementId, passcode, deviceInfo, locationInfo } = req.body
    
    if (!agreementId || !passcode) {
      return res.status(400).json({ error: 'Missing agreementId or passcode' })
    }
    
    // Get stored passcode
    const { data: storedPasscode, error } = await initializeSupabase()
      .from('enhanced_passcodes')
      .select('*')
      .eq('agreement_id', agreementId)
      .single()
    
    if (error || !storedPasscode) {
      return res.status(404).json({ error: 'No passcode found for this agreement' })
    }
    
    // Verify passcode
    const hashedPasscode = crypto.createHash('sha256').update(passcode).digest('hex')
    if (hashedPasscode !== storedPasscode.passcode_hash) {
      return res.status(400).json({ error: 'Invalid passcode' })
    }
    
    // Create signature record
    const signatureData = {
      agreement_id: agreementId,
      signature_type: 'enhanced_passcode',
      signature_hash: hashedPasscode,
      signature_data: {
        device_info: deviceInfo,
        location_info: locationInfo,
        passcode_verified: true
      },
      device_info: deviceInfo,
      location_info: locationInfo,
      security_level: calculateSecurityLevel(deviceInfo, locationInfo),
      signed_at: new Date().toISOString()
    }
    
    const { data: signature, error: signatureError } = await initializeSupabase()
      .from('signatures')
      .insert(signatureData)
      .select()
      .single()
    
    if (signatureError) {
      console.error('Error creating signature:', signatureError)
      return res.status(500).json({ error: 'Failed to create signature' })
    }
    
    res.json({ 
      success: true, 
      signatureId: signature.id,
      securityLevel: signatureData.security_level
    })
  } catch (error) {
    console.error('Error in verify passcode:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// =====================================================
// DEVICE FINGERPRINTING
// =====================================================

// Get device capabilities
router.post('/device/capabilities', async (req, res) => {
  try {
    const { userAgent, screen, platform, language, timezone } = req.body
    
    const capabilities = {
      biometrics: {
        fingerprint: false,
        faceId: false,
        touchId: false
      },
      device: {
        platform: platform,
        userAgent: userAgent,
        screen: screen,
        language: language,
        timezone: timezone
      },
      security: {
        https: req.secure,
        userAgent: userAgent,
        referrer: req.get('Referer'),
        origin: req.get('Origin')
      }
    }
    
    // Detect biometric capabilities from user agent
    if (userAgent.includes('iPhone') || userAgent.includes('iPad')) {
      capabilities.biometrics.fingerprint = true
      capabilities.biometrics.faceId = true
      capabilities.biometrics.touchId = true
    } else if (userAgent.includes('Android')) {
      capabilities.biometrics.fingerprint = true
    }
    
    res.json({ capabilities })
  } catch (error) {
    console.error('Error in get device capabilities:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

// Get device capabilities from request
async function getDeviceCapabilities(req) {
  const userAgent = req.get('User-Agent') || ''
  const screen = req.body.screen || {}
  const platform = req.body.platform || ''
  
  return {
    userAgent,
    screen,
    platform,
    language: req.get('Accept-Language'),
    timezone: req.body.timezone,
    biometrics: {
      fingerprint: userAgent.includes('iPhone') || userAgent.includes('Android'),
      faceId: userAgent.includes('iPhone'),
      touchId: userAgent.includes('iPhone') || userAgent.includes('iPad')
    }
  }
}

// Verify WebAuthn credential
async function verifyWebAuthnCredential(credential, challenge, storedCredential = null) {
  try {
    // This is a simplified verification - in production, you'd use a proper WebAuthn library
    // like @simplewebauthn/server
    
    if (!credential.id || !credential.response) {
      return { valid: false, error: 'Invalid credential format' }
    }
    
    // Verify challenge
    if (credential.response.clientDataJSON) {
      const clientData = JSON.parse(Buffer.from(credential.response.clientDataJSON, 'base64url').toString())
      if (clientData.challenge !== challenge) {
        return { valid: false, error: 'Challenge mismatch' }
      }
    }
    
    // Verify signature (simplified)
    if (storedCredential && credential.response.signature) {
      // In production, verify the signature using the stored public key
      // This is a placeholder for the actual verification logic
    }
    
    return { 
      valid: true, 
      counter: (storedCredential?.counter || 0) + 1 
    }
  } catch (error) {
    console.error('Error verifying credential:', error)
    return { valid: false, error: 'Verification failed' }
  }
}

// Calculate security level
function calculateSecurityLevel(deviceInfo, locationInfo) {
  let score = 0
  
  // Device security
  if (deviceInfo?.biometrics?.fingerprint) score += 30
  if (deviceInfo?.biometrics?.faceId) score += 40
  if (deviceInfo?.biometrics?.touchId) score += 35
  
  // Location verification
  if (locationInfo?.gps) score += 20
  if (locationInfo?.ip) score += 10
  
  // Device fingerprinting
  if (deviceInfo?.platform) score += 10
  if (deviceInfo?.screen) score += 5
  
  // Determine level
  if (score >= 80) return 'high'
  if (score >= 50) return 'medium'
  return 'low'
}

// Validate passcode strength
function validatePasscodeStrength(passcode) {
  if (!passcode || passcode.length < 6) {
    return { valid: false, error: 'Passcode must be at least 6 characters' }
  }
  
  if (passcode.length > 50) {
    return { valid: false, error: 'Passcode must be less than 50 characters' }
  }
  
  // Check for common weak patterns
  const weakPatterns = [
    /^(\d)\1+$/, // All same digits
    /^(\w)\1+$/, // All same characters
    /123456/, // Sequential numbers
    /password/i, // Common words
    /qwerty/i
  ]
  
  for (const pattern of weakPatterns) {
    if (pattern.test(passcode)) {
      return { valid: false, error: 'Passcode is too weak' }
    }
  }
  
  return { valid: true }
}

export default router
