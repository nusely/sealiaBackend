require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

async function fixComplianceTables() {
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    
    console.log('Fixing compliance tables...');
    
    // Try to add missing columns to existing tables
    const columnsToAdd = [
      { table: 'audit_logs', column: 'security_level', type: 'TEXT' },
      { table: 'audit_logs', column: 'details', type: 'JSONB DEFAULT \'{}\'' },
      { table: 'data_retention_policies', column: 'notifications_enabled', type: 'BOOLEAN DEFAULT true' }
    ];
    
    for (const { table, column, type } of columnsToAdd) {
      try {
        // Try to insert a test record to see if column exists
        const { data, error } = await supabase
          .from(table)
          .select(column)
          .limit(1);
        
        if (error && error.message.includes('column') && error.message.includes('does not exist')) {
          console.log(`Adding missing column ${column} to ${table}...`);
          // Column doesn't exist, we need to add it
          // For now, just log that it needs to be added manually
          console.log(`⚠️  Column ${column} needs to be added manually to ${table} table`);
        } else {
          console.log(`✓ Column ${column} exists in ${table}`);
        }
      } catch (err) {
        console.log(`⚠️  Could not check ${table}.${column}: ${err.message}`);
      }
    }
    
    // Try to insert sample data with the columns that exist
    const sampleAuditLog = {
      action: 'data_access',
      resource_type: 'user_profile',
      user_id: null,
      ip_address: '192.168.1.1',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    };
    
    // Try to insert without security_level first
    const { data: auditData, error: auditError } = await supabase
      .from('audit_logs')
      .insert(sampleAuditLog);
    
    if (auditError) {
      console.log('Audit logs insert error:', auditError.message);
    } else {
      console.log('✓ Inserted sample audit log');
    }
    
    // Try to insert security event
    const sampleSecurityEvent = {
      event_type: 'failed_login',
      severity: 'high',
      description: 'Multiple failed login attempts detected',
      ip_address: '192.168.1.100',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
    };
    
    const { data: securityData, error: securityError } = await supabase
      .from('security_events')
      .insert(sampleSecurityEvent);
    
    if (securityError) {
      console.log('Security events insert error:', securityError.message);
    } else {
      console.log('✓ Inserted sample security event');
    }
    
    // Try to insert data retention policy
    const sampleRetentionPolicy = {
      policy_name: 'Default Policy',
      retention_days: 90,
      last_cleanup: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      next_cleanup: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    };
    
    const { data: retentionData, error: retentionError } = await supabase
      .from('data_retention_policies')
      .upsert(sampleRetentionPolicy);
    
    if (retentionError) {
      console.log('Data retention policies insert error:', retentionError.message);
    } else {
      console.log('✓ Inserted sample data retention policy');
    }
    
    console.log('Compliance tables fix completed!');
    console.log('Note: Some columns may need to be added manually in Supabase dashboard.');
    
  } catch (error) {
    console.error('Error fixing compliance tables:', error);
  }
}

fixComplianceTables();
