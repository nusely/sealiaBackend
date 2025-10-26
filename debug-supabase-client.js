import initializeSupabase from './utils/supabase.js';

async function debugSupabaseClient() {
  try {
    console.log('🔍 Testing Supabase client initialization...');
    
    const supabase = initializeSupabase();
    console.log('✅ Supabase client initialized');
    
    // Test simple query
    console.log('📊 Testing simple users query...');
    const { data: users, error } = await supabase
      .from('users')
      .select('id, email, first_name, last_name')
      .limit(5);
    
    if (error) {
      console.error('❌ Supabase query error:', error);
      return;
    }
    
    console.log('✅ Users query successful');
    console.log('📊 Users found:', users?.length || 0);
    if (users && users.length > 0) {
      console.log('📋 First user:', users[0]);
    }
    
  } catch (error) {
    console.error('❌ Debug failed:', error.message);
    console.error('❌ Error details:', error);
  }
}

debugSupabaseClient();
