const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugMissingUser() {
  try {
    console.log('🔍 Debugging missing user...');
    
    // Get all auth users
    const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers();
    
    if (authError) {
      console.error('Error fetching auth users:', authError);
      return;
    }
    
    console.log(`\n📊 Found ${authUsers.users.length} auth users:`);
    authUsers.users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.email} (${user.id})`);
    });
    
    // Get all users from users table
    const { data: dbUsers, error: dbError } = await supabase
      .from('users')
      .select('id, email, full_name');
    
    if (dbError) {
      console.error('Error fetching users from database:', dbError);
      return;
    }
    
    console.log(`\n📊 Found ${dbUsers.length} users in database:`);
    dbUsers.forEach((user, index) => {
      console.log(`${index + 1}. ${user.email} (${user.id})`);
    });
    
    // Find missing users
    const authUserIds = new Set(authUsers.users.map(u => u.id));
    const dbUserIds = new Set(dbUsers.map(u => u.id));
    
    const missingUsers = authUsers.users.filter(user => !dbUserIds.has(user.id));
    
    console.log(`\n❌ Missing users (${missingUsers.length}):`);
    missingUsers.forEach((user, index) => {
      console.log(`${index + 1}. ${user.email} (${user.id})`);
      console.log(`   Metadata:`, JSON.stringify(user.user_metadata, null, 2));
      console.log(`   Created: ${user.created_at}`);
      console.log(`   Email confirmed: ${user.email_confirmed_at ? 'Yes' : 'No'}`);
    });
    
    // Try to create the missing user manually
    if (missingUsers.length > 0) {
      console.log('\n🔧 Attempting to create missing user manually...');
      const missingUser = missingUsers[0];
      
      try {
        const { data: newUser, error: insertError } = await supabase
          .from('users')
          .insert({
            id: missingUser.id,
            email: missingUser.email,
            full_name: missingUser.user_metadata?.full_name || missingUser.user_metadata?.name || missingUser.email,
            first_name: missingUser.user_metadata?.first_name || missingUser.email.split('@')[0],
            last_name: missingUser.user_metadata?.last_name || 'User',
            business_name: missingUser.user_metadata?.business_name || null,
            sector: missingUser.user_metadata?.sector || null,
            phone: missingUser.user_metadata?.phone || null,
            city: missingUser.user_metadata?.city || null,
            state: missingUser.user_metadata?.state || null,
            country: missingUser.user_metadata?.country || null,
            preferred_contact: missingUser.user_metadata?.preferred_contact || null,
            verification_method: missingUser.user_metadata?.verification_method || 'fingerprint',
            role: missingUser.user_metadata?.role || 'business_owner',
            status: 'active',
            email_verified: missingUser.email_confirmed_at ? true : false,
            created_at: missingUser.created_at,
            updated_at: new Date().toISOString()
          })
          .select()
          .single();
        
        if (insertError) {
          console.error('❌ Error creating user:', insertError);
        } else {
          console.log('✅ Successfully created user:', newUser);
        }
      } catch (error) {
        console.error('❌ Exception creating user:', error);
      }
    }
    
  } catch (error) {
    console.error('❌ Error debugging missing user:', error);
  }
}

debugMissingUser();
