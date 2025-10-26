import express from 'express';
import initializeSupabase from './utils/supabase.js';

const app = express();

// Test route
app.get('/test-superadmin', async (req, res) => {
  try {
    console.log('🔍 Test SuperAdmin route called');
    
    const supabase = initializeSupabase();
    console.log('✅ Supabase client initialized');
    
    // Test the exact query from SuperAdmin route
    const { data: users, error } = await supabase
      .from('users')
      .select(`
        id,
        first_name,
        last_name,
        email,
        phone,
        business_name,
        role,
        is_verified,
        created_at,
        last_login,
        subscription_plan
      `)
      .limit(5);
    
    if (error) {
      console.error('❌ Supabase query error:', error);
      return res.status(500).json({ success: false, error: error.message });
    }
    
    console.log('✅ Users fetched successfully:', users?.length || 0);
    
    res.json({
      success: true,
      data: {
        users: users || [],
        count: users?.length || 0
      }
    });
    
  } catch (error) {
    console.error('❌ Test route error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

const PORT = 5001;
app.listen(PORT, () => {
  console.log(`🚀 Test server running on port ${PORT}`);
  console.log(`📝 Test endpoint: http://localhost:${PORT}/test-superadmin`);
});
