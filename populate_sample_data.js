import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load environment variables
import dotenv from 'dotenv'
dotenv.config({ path: path.join(__dirname, '..', 'backend', '.env') })

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

async function populateSampleData() {
  try {
    console.log('🚀 Starting sample data population...')
    
    // Read the SQL file
    const sqlFile = path.join(__dirname, 'create_sample_data.sql')
    const sqlContent = fs.readFileSync(sqlFile, 'utf8')
    
    // Split the SQL into individual statements
    const statements = sqlContent
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'))
    
    console.log(`📝 Found ${statements.length} SQL statements to execute`)
    
    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i]
      if (statement.trim()) {
        try {
          console.log(`⏳ Executing statement ${i + 1}/${statements.length}...`)
          const { error } = await supabase.rpc('exec_sql', { sql: statement })
          
          if (error) {
            console.warn(`⚠️  Warning on statement ${i + 1}:`, error.message)
            // Continue with other statements even if one fails
          } else {
            console.log(`✅ Statement ${i + 1} executed successfully`)
          }
        } catch (err) {
          console.warn(`⚠️  Error on statement ${i + 1}:`, err.message)
          // Continue with other statements
        }
      }
    }
    
    console.log('🎉 Sample data population completed!')
    
    // Verify data was inserted
    console.log('\n📊 Verifying data insertion...')
    
    const { data: sectors, error: sectorsError } = await supabase
      .from('sectors')
      .select('*')
    
    if (!sectorsError) {
      console.log(`✅ Sectors: ${sectors.length} records`)
    }
    
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('*')
    
    if (!usersError) {
      console.log(`✅ Users: ${users.length} records`)
    }
    
    const { data: templates, error: templatesError } = await supabase
      .from('templates')
      .select('*')
    
    if (!templatesError) {
      console.log(`✅ Templates: ${templates.length} records`)
    }
    
    const { data: agreements, error: agreementsError } = await supabase
      .from('agreements')
      .select('*')
    
    if (!agreementsError) {
      console.log(`✅ Agreements: ${agreements.length} records`)
    }
    
    console.log('\n🎯 Sample data is ready for testing!')
    
  } catch (error) {
    console.error('❌ Error populating sample data:', error)
    process.exit(1)
  }
}

// Run the script
populateSampleData()
