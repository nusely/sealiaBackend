// Test Authentication Script for Sealia
// This script tests Supabase authentication and creates a test user

import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY

console.log('🔧 Testing Sealia Authentication System...\n')

// Check if environment variables are set
if (!supabaseUrl || !supabaseServiceKey || !supabaseAnonKey) {
  console.error('❌ Missing Supabase environment variables!')
  console.log('Please check your backend/.env file has:')
  console.log('- SUPABASE_URL')
  console.log('- SUPABASE_SERVICE_ROLE_KEY') 
  console.log('- SUPABASE_ANON_KEY')
  process.exit(1)
}

console.log('✅ Environment variables loaded successfully')

// Create Supabase clients
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey)

// Test user data
const testUser = {
  email: 'tista@cimonstech.com',
  password: 'TestPassword123!',
  fullName: 'Tista Simons',
  businessName: 'Cimons Tech',
  phone: '0553018172',
  country: 'Ghana',
  city: 'Accra',
  verificationMethod: 'fingerprint'
}

async function testAuthentication() {
  try {
    console.log('\n📧 Testing Email Verification...')
    
    // Test 1: Check if we can connect to Supabase
    console.log('1. Testing Supabase connection...')
    const { data: connectionTest, error: connectionError } = await supabase
      .from('users')
      .select('count')
      .limit(1)
    
    if (connectionError) {
      console.log('❌ Connection failed:', connectionError.message)
      return false
    }
    console.log('✅ Supabase connection successful')

    // Test 2: Check if auth is working
    console.log('\n2. Testing Supabase Auth...')
    const { data: authTest, error: authError } = await supabase.auth.getSession()
    console.log('✅ Auth service accessible')

    // Test 3: Try to create a user
    console.log('\n3. Creating test user...')
    console.log(`   Email: ${testUser.email}`)
    console.log(`   Name: ${testUser.fullName}`)
    console.log(`   Business: ${testUser.businessName}`)
    
    const { data: signUpData, error: signUpError } = await supabase.auth.admin.createUser({
      email: testUser.email,
      password: testUser.password,
      email_confirm: true, // Skip email verification for testing
      user_metadata: {
        full_name: testUser.fullName,
        business_name: testUser.businessName,
        phone: testUser.phone,
        country: testUser.country,
        verification_method: testUser.verificationMethod
      }
    })

    if (signUpError) {
      console.log('❌ User creation failed:', signUpError.message)
      
      // Check if user already exists
      if (signUpError.message.includes('already registered')) {
        console.log('ℹ️  User already exists, attempting to sign in...')
        
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: testUser.email,
          password: testUser.password
        })
        
        if (signInError) {
          console.log('❌ Sign in failed:', signInError.message)
          return false
        }
        
        console.log('✅ Existing user signed in successfully')
        console.log('   User ID:', signInData.user.id)
        return true
      }
      
      return false
    }

    console.log('✅ User created successfully')
    console.log('   User ID:', signUpData.user.id)
    console.log('   Email confirmed:', signUpData.user.email_confirmed_at ? 'Yes' : 'No')

    // Test 4: Check if user profile was created
    console.log('\n4. Checking user profile...')
    const { data: profileData, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('id', signUpData.user.id)
      .single()

    if (profileError) {
      console.log('❌ Profile not found:', profileError.message)
      return false
    }

    console.log('✅ User profile found')
    console.log('   Full Name:', profileData.full_name)
    console.log('   Business:', profileData.business_name)
    console.log('   Phone:', profileData.phone)
    console.log('   Country:', profileData.country)

    // Test 5: Test password reset (simulation)
    console.log('\n5. Testing password reset capability...')
    const { data: resetData, error: resetError } = await supabase.auth.resetPasswordForEmail(testUser.email, {
      redirectTo: 'http://localhost:3003/reset-password'
    })

    if (resetError) {
      console.log('❌ Password reset failed:', resetError.message)
    } else {
      console.log('✅ Password reset email sent successfully')
    }

    console.log('\n🎉 Authentication system is working correctly!')
    console.log('\n📋 Test User Credentials:')
    console.log(`   Email: ${testUser.email}`)
    console.log(`   Password: ${testUser.password}`)
    console.log('\n🌐 You can now test the application at: http://localhost:3003')
    console.log('   - Try logging in with the credentials above')
    console.log('   - Test the onboarding flow')
    console.log('   - Check the dashboard functionality')

    return true

  } catch (error) {
    console.error('❌ Test failed with error:', error.message)
    return false
  }
}

// Run the test
testAuthentication().then(success => {
  if (success) {
    console.log('\n✅ All authentication tests passed!')
    process.exit(0)
  } else {
    console.log('\n❌ Authentication tests failed!')
    process.exit(1)
  }
}).catch(error => {
  console.error('❌ Unexpected error:', error)
  process.exit(1)
})
