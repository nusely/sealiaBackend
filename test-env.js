import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

console.log('🔍 Testing environment variables...');
console.log('SUPABASE_URL:', process.env.SUPABASE_URL ? '✅ Loaded' : '❌ Missing');
console.log('SUPABASE_SERVICE_ROLE_KEY:', process.env.SUPABASE_SERVICE_ROLE_KEY ? '✅ Loaded' : '❌ Missing');
console.log('SUPABASE_ANON_KEY:', process.env.SUPABASE_ANON_KEY ? '✅ Loaded' : '❌ Missing');

// Test Supabase initialization
try {
  import('./utils/supabase.js').then(({ initializeSupabase }) => {
    console.log('🔍 Testing Supabase initialization...');
    const supabase = initializeSupabase();
    console.log('✅ Supabase client initialized successfully');
  });
} catch (error) {
  console.error('❌ Supabase initialization failed:', error.message);
}
