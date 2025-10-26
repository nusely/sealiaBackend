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

async function debugSuperAdminUsers() {
  try {
    console.log('🔍 Debugging SuperAdmin users endpoint...');
    
    // Test the exact query from the SuperAdmin route
    const { page = 1, limit = 20, search = '', role = '', status = '' } = { page: 1, limit: 20, search: '', role: '', status: '' };
    const offset = (page - 1) * limit;

    console.log('📊 Testing users query...');
    
    let query = supabase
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
      `);

    // Apply filters
    if (search) {
      query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%,business_name.ilike.%${search}%`);
    }

    if (role) {
      query = query.eq('role', role);
    }

    if (status === 'verified') {
      query = query.eq('is_verified', true);
    } else if (status === 'unverified') {
      query = query.eq('is_verified', false);
    }

    // Get total count
    console.log('📊 Getting total count...');
    const { count } = await query.select('*', { count: 'exact', head: true });

    // Get paginated results
    console.log('📊 Getting paginated results...');
    const { data: users, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('❌ Error fetching users:', error);
      throw error;
    }

    console.log('✅ Users fetched successfully');
    console.log('📊 Total users:', count);
    console.log('📊 Users returned:', users?.length || 0);
    
    if (users && users.length > 0) {
      console.log('📋 First user:', users[0]);
    }

    // Test the response format
    const response = {
      success: true,
      data: {
        users: users || [],
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count || 0,
          pages: Math.ceil((count || 0) / limit)
        }
      }
    };

    console.log('✅ Response format:', JSON.stringify(response, null, 2));

  } catch (error) {
    console.error('❌ Debug failed:', error.message);
    console.error('❌ Error details:', error);
  }
}

debugSuperAdminUsers();
