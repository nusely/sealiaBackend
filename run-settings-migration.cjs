require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

async function runMigration() {
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const sql = fs.readFileSync('../database/fix_settings_schema.sql', 'utf8');
    
    // Split SQL into individual statements
    const statements = sql.split(';').filter(stmt => stmt.trim().length > 0);
    
    console.log('Running settings migration...');
    
    for (const statement of statements) {
      if (statement.trim()) {
        try {
          const { data, error } = await supabase.rpc('exec', { sql: statement.trim() });
          if (error) {
            console.error('Error executing statement:', error);
            console.error('Statement:', statement.trim());
          } else {
            console.log('✓ Executed statement successfully');
          }
        } catch (err) {
          console.error('Error executing statement:', err.message);
          console.error('Statement:', statement.trim());
        }
      }
    }
    
    console.log('Migration completed!');
  } catch (error) {
    console.error('Migration failed:', error);
  }
}

runMigration();
