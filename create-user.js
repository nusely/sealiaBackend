// Create User Script for Sealia
// Usage: node create-user.js <email> <password> <fullName> <businessName> <phone> <country>

import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase environment variables!')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

async function createUser(email, password, fullName, businessName, phone, country) {
  try {
    console.log('👤 Creating user account...')
    console.log(`   Email: ${email}`)
    console.log(`   Name: ${fullName}`)
    console.log(`   Business: ${businessName}`)
    console.log(`   Phone: ${phone}`)
    console.log(`   Country: ${country}`)

    const { data, error } = await supabase.auth.admin.createUser({
      email: email,
      password: password,
      email_confirm: true, // Skip email verification
      user_metadata: {
        full_name: fullName,
        business_name: businessName,
        phone: phone,
        country: country,
        verification_method: 'fingerprint'
      }
    })

    if (error) {
      if (error.message.includes('already registered')) {
        console.log('ℹ️  User already exists!')
        return { success: false, message: 'User already exists' }
      }
      console.error('❌ Error creating user:', error.message)
      return { success: false, message: error.message }
    }

    console.log('✅ User created successfully!')
    console.log(`   User ID: ${data.user.id}`)
    console.log(`   Email confirmed: ${data.user.email_confirmed_at ? 'Yes' : 'No'}`)

    return { success: true, user: data.user }

  } catch (error) {
    console.error('❌ Unexpected error:', error.message)
    return { success: false, message: error.message }
  }
}

// Get command line arguments
const args = process.argv.slice(2)

if (args.length < 6) {
  console.log('Usage: node create-user.js <email> <password> <fullName> <businessName> <phone> <country>')
  console.log('Example: node create-user.js john@example.com password123 "John Doe" "John Corp" "+1234567890" "USA"')
  process.exit(1)
}

const [email, password, fullName, businessName, phone, country] = args

createUser(email, password, fullName, businessName, phone, country).then(result => {
  if (result.success) {
    console.log('\n🎉 User created successfully!')
    console.log(`📧 Email: ${email}`)
    console.log(`🔑 Password: ${password}`)
    process.exit(0)
  } else {
    console.log(`\n❌ Failed to create user: ${result.message}`)
    process.exit(1)
  }
})

