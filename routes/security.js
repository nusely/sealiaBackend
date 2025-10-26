import express from 'express'
import { initializeSupabase } from '../utils/supabase.js'
import crypto from 'crypto'
import bcrypt from 'bcrypt'

const router = express.Router()

// =====================================================
// ENHANCED SECURITY ROUTES
// =====================================================

// Create enhanced passcode
router.post('/passcode/create', async (req, res) => {
  try {
    const { 
      agreementId, 
      passcode, 
      deviceInfo, 
      locationInfo,
      securityQuestions 
    } = req.body
    
    if (!agreementId || !passcode) {
      return res.status(400).json({ error: 'Missing agreementId or passcode' })
    }
    
    // Validate passcode strength
    const passcodeValidation = validateEnhancedPasscode(passcode)
    if (!passcodeValidation.valid) {
      return res.status(400).json({ error: passcodeValidation.error })
    }
    
    // Hash passcode with salt
    const saltRounds = 12
    const hashedPasscode = await bcrypt.hash(passcode, saltRounds)
    
    // Generate security questions if provided
    const securityData = securityQuestions ? {
      questions: securityQuestions.map(q => ({
        question: q.question,
        answer_hash: crypto.createHash('sha256').update(q.answer.toLowerCase()).digest('hex')
      }))
    } : {}
    
    // Store enhanced passcode
    const { data: storedPasscode, error } = await initializeSupabase()
      .from('enhanced_passcodes')
      .insert({
        agreement_id: agreementId,
        passcode_hash: hashedPasscode,
        device_info: deviceInfo,
        location_info: locationInfo,
        security_questions: securityData,
        security_level: calculateSecurityLevel(deviceInfo, locationInfo, securityQuestions),
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing enhanced passcode:', error)
      return res.status(500).json({ error: 'Failed to store enhanced passcode' })
    }
    
    res.json({ 
      success: true, 
      passcodeId: storedPasscode.id,
      securityLevel: storedPasscode.security_level
    })
  } catch (error) {
    console.error('Error in create enhanced passcode:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Verify enhanced passcode with multi-factor
router.post('/passcode/verify', async (req, res) => {
  try {
    const { 
      agreementId, 
      passcode, 
      deviceInfo, 
      locationInfo,
      securityAnswers,
      biometricData 
    } = req.body
    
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
      return res.status(404).json({ error: 'No enhanced passcode found for this agreement' })
    }
    
    // Verify passcode
    const passcodeValid = await bcrypt.compare(passcode, storedPasscode.passcode_hash)
    if (!passcodeValid) {
      return res.status(400).json({ error: 'Invalid passcode' })
    }
    
    // Verify security questions if provided
    if (securityAnswers && storedPasscode.security_questions?.questions) {
      const questionsValid = verifySecurityQuestions(
        securityAnswers, 
        storedPasscode.security_questions.questions
      )
      if (!questionsValid.valid) {
        return res.status(400).json({ error: questionsValid.error })
      }
    }
    
    // Verify device fingerprint
    const deviceValid = verifyDeviceFingerprint(deviceInfo, storedPasscode.device_info)
    if (!deviceValid.valid) {
      return res.status(400).json({ error: deviceValid.error })
    }
    
    // Verify location if provided
    const locationValid = verifyLocation(locationInfo, storedPasscode.location_info)
    if (!locationValid.valid) {
      return res.status(400).json({ error: locationValid.error })
    }
    
    // Create signature record
    const signatureData = {
      agreement_id: agreementId,
      signature_type: 'enhanced_passcode',
      signature_hash: crypto.createHash('sha256').update(passcode).digest('hex'),
      signature_data: {
        device_info: deviceInfo,
        location_info: locationInfo,
        security_questions_answered: !!securityAnswers,
        biometric_data: biometricData,
        multi_factor_verified: true,
        verification_timestamp: new Date().toISOString()
      },
      device_info: deviceInfo,
      location_info: locationInfo,
      security_level: calculateSecurityLevel(deviceInfo, locationInfo, securityAnswers),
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
      securityLevel: signatureData.security_level,
      multiFactorVerified: true
    })
  } catch (error) {
    console.error('Error in verify enhanced passcode:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Create security questions
router.post('/questions/create', async (req, res) => {
  try {
    const { agreementId, questions } = req.body
    
    if (!agreementId || !questions || !Array.isArray(questions)) {
      return res.status(400).json({ error: 'Missing agreementId or questions array' })
    }
    
    // Validate questions
    const validation = validateSecurityQuestions(questions)
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error })
    }
    
    // Hash answers
    const hashedQuestions = questions.map(q => ({
      question: q.question,
      answer_hash: crypto.createHash('sha256').update(q.answer.toLowerCase()).digest('hex')
    }))
    
    // Store security questions
    const { data: storedQuestions, error } = await initializeSupabase()
      .from('security_questions')
      .insert({
        agreement_id: agreementId,
        questions: hashedQuestions,
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error storing security questions:', error)
      return res.status(500).json({ error: 'Failed to store security questions' })
    }
    
    res.json({ 
      success: true, 
      questionsId: storedQuestions.id 
    })
  } catch (error) {
    console.error('Error in create security questions:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Verify security questions
router.post('/questions/verify', async (req, res) => {
  try {
    const { agreementId, answers } = req.body
    
    if (!agreementId || !answers || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'Missing agreementId or answers array' })
    }
    
    // Get stored questions
    const { data: storedQuestions, error } = await initializeSupabase()
      .from('security_questions')
      .select('*')
      .eq('agreement_id', agreementId)
      .single()
    
    if (error || !storedQuestions) {
      return res.status(404).json({ error: 'No security questions found for this agreement' })
    }
    
    // Verify answers
    const verification = verifySecurityQuestions(answers, storedQuestions.questions)
    
    if (!verification.valid) {
      return res.status(400).json({ error: verification.error })
    }
    
    res.json({ 
      success: true, 
      verified: true 
    })
  } catch (error) {
    console.error('Error in verify security questions:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Get security status for agreement
router.get('/status/:agreementId', async (req, res) => {
  try {
    const { agreementId } = req.params
    
    // Get all security data for this agreement
    const { data: securityData, error } = await initializeSupabase()
      .from('enhanced_passcodes')
      .select(`
        id,
        security_level,
        device_info,
        location_info,
        security_questions,
        created_at,
        signatures (
          id,
          signature_type,
          security_level,
          signed_at
        )
      `)
      .eq('agreement_id', agreementId)
      .single()
    
    if (error || !securityData) {
      return res.status(404).json({ error: 'No security data found for this agreement' })
    }
    
    // Calculate security score
    const securityScore = calculateSecurityScore(securityData)
    
    res.json({ 
      securityData,
      securityScore,
      recommendations: getSecurityRecommendations(securityScore)
    })
  } catch (error) {
    console.error('Error in get security status:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// =====================================================
// SECURITY UTILITY FUNCTIONS
// =====================================================

// Validate enhanced passcode
function validateEnhancedPasscode(passcode) {
  if (!passcode || passcode.length < 8) {
    return { valid: false, error: 'Passcode must be at least 8 characters' }
  }
  
  if (passcode.length > 128) {
    return { valid: false, error: 'Passcode must be less than 128 characters' }
  }
  
  // Check for common weak patterns
  const weakPatterns = [
    /^(\d)\1+$/, // All same digits
    /^(\w)\1+$/, // All same characters
    /123456789/, // Sequential numbers
    /password/i, // Common words
    /qwerty/i,
    /admin/i,
    /user/i
  ]
  
  for (const pattern of weakPatterns) {
    if (pattern.test(passcode)) {
      return { valid: false, error: 'Passcode is too weak' }
    }
  }
  
  // Check for complexity
  const hasUpperCase = /[A-Z]/.test(passcode)
  const hasLowerCase = /[a-z]/.test(passcode)
  const hasNumbers = /\d/.test(passcode)
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(passcode)
  
  const complexityScore = [hasUpperCase, hasLowerCase, hasNumbers, hasSpecial].filter(Boolean).length
  
  if (complexityScore < 3) {
    return { valid: false, error: 'Passcode must contain uppercase, lowercase, numbers, and special characters' }
  }
  
  return { valid: true }
}

// Validate security questions
function validateSecurityQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 2) {
    return { valid: false, error: 'At least 2 security questions required' }
  }
  
  if (questions.length > 5) {
    return { valid: false, error: 'Maximum 5 security questions allowed' }
  }
  
  for (const question of questions) {
    if (!question.question || !question.answer) {
      return { valid: false, error: 'All questions must have both question and answer' }
    }
    
    if (question.question.length < 10) {
      return { valid: false, error: 'Questions must be at least 10 characters' }
    }
    
    if (question.answer.length < 3) {
      return { valid: false, error: 'Answers must be at least 3 characters' }
    }
  }
  
  return { valid: true }
}

// Verify security questions
function verifySecurityQuestions(answers, storedQuestions) {
  if (!Array.isArray(answers) || answers.length !== storedQuestions.length) {
    return { valid: false, error: 'Invalid number of answers' }
  }
  
  for (let i = 0; i < answers.length; i++) {
    const answerHash = crypto.createHash('sha256').update(answers[i].toLowerCase()).digest('hex')
    if (answerHash !== storedQuestions[i].answer_hash) {
      return { valid: false, error: 'Incorrect answer to security question' }
    }
  }
  
  return { valid: true }
}

// Verify device fingerprint
function verifyDeviceFingerprint(currentDevice, storedDevice) {
  if (!currentDevice || !storedDevice) {
    return { valid: false, error: 'Device information missing' }
  }
  
  // Check critical device attributes
  const criticalAttributes = ['userAgent', 'platform', 'screen']
  let matchScore = 0
  
  for (const attr of criticalAttributes) {
    if (currentDevice[attr] === storedDevice[attr]) {
      matchScore++
    }
  }
  
  // Require at least 2 out of 3 critical attributes to match
  if (matchScore < 2) {
    return { valid: false, error: 'Device fingerprint mismatch' }
  }
  
  return { valid: true }
}

// Verify location
function verifyLocation(currentLocation, storedLocation) {
  if (!currentLocation || !storedLocation) {
    return { valid: true } // Location verification is optional
  }
  
  // Check if location is within reasonable distance (e.g., 100km)
  const distance = calculateDistance(
    currentLocation.latitude,
    currentLocation.longitude,
    storedLocation.latitude,
    storedLocation.longitude
  )
  
  if (distance > 100) { // 100km threshold
    return { valid: false, error: 'Location verification failed - too far from original location' }
  }
  
  return { valid: true }
}

// Calculate distance between two coordinates
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371 // Earth's radius in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  return R * c
}

// Calculate security level
function calculateSecurityLevel(deviceInfo, locationInfo, securityQuestions) {
  let score = 0
  
  // Device security
  if (deviceInfo?.biometrics?.fingerprint) score += 30
  if (deviceInfo?.biometrics?.faceId) score += 40
  if (deviceInfo?.biometrics?.touchId) score += 35
  
  // Location verification
  if (locationInfo?.gps) score += 20
  if (locationInfo?.ip) score += 10
  
  // Security questions
  if (securityQuestions && securityQuestions.length >= 2) score += 20
  
  // Device fingerprinting
  if (deviceInfo?.platform) score += 10
  if (deviceInfo?.screen) score += 5
  
  // Determine level
  if (score >= 80) return 'high'
  if (score >= 50) return 'medium'
  return 'low'
}

// Calculate security score
function calculateSecurityScore(securityData) {
  let score = 0
  
  // Base score from security level
  switch (securityData.security_level) {
    case 'high': score += 80; break
    case 'medium': score += 50; break
    case 'low': score += 20; break
  }
  
  // Bonus for security questions
  if (securityData.security_questions?.questions?.length >= 2) {
    score += 15
  }
  
  // Bonus for device fingerprinting
  if (securityData.device_info?.userAgent) {
    score += 10
  }
  
  // Bonus for location verification
  if (securityData.location_info?.gps) {
    score += 10
  }
  
  return Math.min(score, 100) // Cap at 100
}

// Get security recommendations
function getSecurityRecommendations(securityScore) {
  const recommendations = []
  
  if (securityScore < 50) {
    recommendations.push('Enable biometric authentication for higher security')
    recommendations.push('Add security questions for multi-factor authentication')
    recommendations.push('Enable location verification')
  } else if (securityScore < 80) {
    recommendations.push('Consider adding more security questions')
    recommendations.push('Enable device fingerprinting')
  } else {
    recommendations.push('Your security level is excellent!')
  }
  
  return recommendations
}

export default router
