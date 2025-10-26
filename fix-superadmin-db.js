import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function fixSuperAdminDatabase() {
  try {
    console.log('🔧 Fixing SuperAdmin database...');
    
    // Test current users table structure
    console.log('\n📊 Testing current users table...');
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('*')
      .limit(1);
    
    if (usersError) {
      console.log('❌ Users table error:', usersError.message);
      
      // If the error is about missing columns, we need to add them
      if (usersError.message.includes('does not exist')) {
        console.log('🔧 Users table needs to be updated with missing columns');
        console.log('📝 Please run the following SQL in your Supabase SQL Editor:');
        console.log(`
-- Add missing columns to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS first_name TEXT,
ADD COLUMN IF NOT EXISTS last_name TEXT,
ADD COLUMN IF NOT EXISTS business_name TEXT,
ADD COLUMN IF NOT EXISTS phone TEXT,
ADD COLUMN IF NOT EXISTS country TEXT,
ADD COLUMN IF NOT EXISTS city TEXT,
ADD COLUMN IF NOT EXISTS sector TEXT,
ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'business_owner',
ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS subscription_plan TEXT DEFAULT 'free',
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active',
ADD COLUMN IF NOT EXISTS verification_method TEXT DEFAULT 'fingerprint',
ADD COLUMN IF NOT EXISTS whatsapp_connected BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS whatsapp_phone_number TEXT,
ADD COLUMN IF NOT EXISTS evidence_retention_days INTEGER DEFAULT 90,
ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{"email": true, "whatsapp": true, "evidence_cleanup": true}';

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users(status);
CREATE INDEX IF NOT EXISTS idx_users_subscription_plan ON public.users(subscription_plan);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON public.users(created_at);
CREATE INDEX IF NOT EXISTS idx_users_last_login ON public.users(last_login);
        `);
      }
    } else {
      console.log('✅ Users table accessible');
      if (users && users.length > 0) {
        console.log('📋 Current user columns:', Object.keys(users[0]));
      }
    }
    
    // Test other tables
    console.log('\n📊 Testing other SuperAdmin tables...');
    
    const tables = [
      'templates',
      'whatsapp_integrations', 
      'whatsapp_messages',
      'subscriptions',
      'notifications',
      'audit_logs',
      'security_events',
      'system_health',
      'ai_configurations',
      'ai_usage_logs',
      'system_settings',
      'data_retention_policies'
    ];
    
    for (const table of tables) {
      try {
        const { data, error } = await supabase
          .from(table)
          .select('*')
          .limit(1);
        
        if (error) {
          console.log(`❌ ${table} table error:`, error.message);
        } else {
          console.log(`✅ ${table} table accessible`);
        }
      } catch (err) {
        console.log(`❌ ${table} table error:`, err.message);
      }
    }
    
    console.log('\n🎉 Database structure check completed!');
    console.log('\n📝 If any tables are missing, please run the migration SQL in your Supabase SQL Editor.');
    
  } catch (error) {
    console.error('❌ Database check failed:', error.message);
  }
}

fixSuperAdminDatabase();
