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

async function testSuperAdminTables() {
  try {
    console.log('🔍 Testing SuperAdmin database tables...');
    
    // Test users table with SuperAdmin fields
    console.log('\n📊 Testing users table...');
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id, email, first_name, last_name, business_name, role, is_verified, subscription_plan, status')
      .limit(1);
    
    if (usersError) {
      console.log('❌ Users table error:', usersError.message);
    } else {
      console.log('✅ Users table accessible');
      if (users && users.length > 0) {
        console.log('📋 User columns:', Object.keys(users[0]));
      }
    }
    
    // Test agreements table
    console.log('\n📊 Testing agreements table...');
    const { data: agreements, error: agreementsError } = await supabase
      .from('agreements')
      .select('id, title, status, signer_name, signer_email, created_at, signed_at')
      .limit(1);
    
    if (agreementsError) {
      console.log('❌ Agreements table error:', agreementsError.message);
    } else {
      console.log('✅ Agreements table accessible');
      if (agreements && agreements.length > 0) {
        console.log('📋 Agreement columns:', Object.keys(agreements[0]));
      }
    }
    
    // Test templates table
    console.log('\n📊 Testing templates table...');
    const { data: templates, error: templatesError } = await supabase
      .from('templates')
      .select('*')
      .limit(1);
    
    if (templatesError) {
      console.log('❌ Templates table error:', templatesError.message);
    } else {
      console.log('✅ Templates table accessible');
    }
    
    // Test whatsapp_integrations table
    console.log('\n📊 Testing whatsapp_integrations table...');
    const { data: whatsapp, error: whatsappError } = await supabase
      .from('whatsapp_integrations')
      .select('*')
      .limit(1);
    
    if (whatsappError) {
      console.log('❌ WhatsApp integrations table error:', whatsappError.message);
    } else {
      console.log('✅ WhatsApp integrations table accessible');
    }
    
    // Test subscriptions table
    console.log('\n📊 Testing subscriptions table...');
    const { data: subscriptions, error: subscriptionsError } = await supabase
      .from('subscriptions')
      .select('*')
      .limit(1);
    
    if (subscriptionsError) {
      console.log('❌ Subscriptions table error:', subscriptionsError.message);
    } else {
      console.log('✅ Subscriptions table accessible');
    }
    
    // Test notifications table
    console.log('\n📊 Testing notifications table...');
    const { data: notifications, error: notificationsError } = await supabase
      .from('notifications')
      .select('*')
      .limit(1);
    
    if (notificationsError) {
      console.log('❌ Notifications table error:', notificationsError.message);
    } else {
      console.log('✅ Notifications table accessible');
    }
    
    // Test audit_logs table
    console.log('\n📊 Testing audit_logs table...');
    const { data: auditLogs, error: auditLogsError } = await supabase
      .from('audit_logs')
      .select('*')
      .limit(1);
    
    if (auditLogsError) {
      console.log('❌ Audit logs table error:', auditLogsError.message);
    } else {
      console.log('✅ Audit logs table accessible');
    }
    
    // Test security_events table
    console.log('\n📊 Testing security_events table...');
    const { data: securityEvents, error: securityEventsError } = await supabase
      .from('security_events')
      .select('*')
      .limit(1);
    
    if (securityEventsError) {
      console.log('❌ Security events table error:', securityEventsError.message);
    } else {
      console.log('✅ Security events table accessible');
    }
    
    // Test system_health table
    console.log('\n📊 Testing system_health table...');
    const { data: systemHealth, error: systemHealthError } = await supabase
      .from('system_health')
      .select('*')
      .limit(1);
    
    if (systemHealthError) {
      console.log('❌ System health table error:', systemHealthError.message);
    } else {
      console.log('✅ System health table accessible');
    }
    
    // Test ai_configurations table
    console.log('\n📊 Testing ai_configurations table...');
    const { data: aiConfig, error: aiConfigError } = await supabase
      .from('ai_configurations')
      .select('*')
      .limit(1);
    
    if (aiConfigError) {
      console.log('❌ AI configurations table error:', aiConfigError.message);
    } else {
      console.log('✅ AI configurations table accessible');
    }
    
    // Test system_settings table
    console.log('\n📊 Testing system_settings table...');
    const { data: systemSettings, error: systemSettingsError } = await supabase
      .from('system_settings')
      .select('*')
      .limit(1);
    
    if (systemSettingsError) {
      console.log('❌ System settings table error:', systemSettingsError.message);
    } else {
      console.log('✅ System settings table accessible');
    }
    
    console.log('\n🎉 Database structure test completed!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testSuperAdminTables();
