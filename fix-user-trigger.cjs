const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function fixUserTrigger() {
  try {
    console.log('🔧 Fixing user creation trigger...');
    
    // Read the SQL file
    const fs = require('fs');
    const path = require('path');
    const sqlFile = path.join(__dirname, '..', 'database', 'fix_user_creation_trigger.sql');
    const sql = fs.readFileSync(sqlFile, 'utf8');
    
    // Split by semicolon and execute each statement
    const statements = sql.split(';').filter(stmt => stmt.trim().length > 0);
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i].trim();
      if (statement.length === 0) continue;
      
      try {
        console.log(`📝 Executing statement ${i + 1}/${statements.length}...`);
        const { error } = await supabase.rpc('exec_sql', { sql: statement });
        
        if (error) {
          console.error(`❌ Error in statement ${i + 1}:`, error.message);
          // Continue with other statements
        } else {
          console.log(`✅ Statement ${i + 1} executed successfully`);
        }
      } catch (err) {
        console.error(`❌ Exception in statement ${i + 1}:`, err.message);
      }
    }
    
    // Check the results
    console.log('\n📊 Checking results...');
    
    // Check trigger status
    const { data: triggerData, error: triggerError } = await supabase
      .from('information_schema.triggers')
      .select('trigger_name, event_manipulation, action_timing')
      .eq('trigger_name', 'on_auth_user_created');
    
    if (triggerError) {
      console.error('❌ Error checking trigger:', triggerError.message);
    } else {
      console.log('🔍 Trigger status:', triggerData);
    }
    
    // Check user counts
    const { count: authCount, error: authError } = await supabase
      .from('auth.users')
      .select('*', { count: 'exact', head: true });
    
    const { count: usersCount, error: usersError } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true });
    
    if (authError) {
      console.error('❌ Error checking auth users:', authError.message);
    } else {
      console.log(`👥 Auth users: ${authCount}`);
    }
    
    if (usersError) {
      console.error('❌ Error checking public users:', usersError.message);
    } else {
      console.log(`👥 Public users: ${usersCount}`);
    }
    
    console.log('\n✅ User trigger fix completed!');
    
  } catch (error) {
    console.error('❌ Error fixing user trigger:', error);
  }
}

fixUserTrigger();
