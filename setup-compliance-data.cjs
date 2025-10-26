require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

async function setupComplianceData() {
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    
    console.log('Setting up compliance data...');
    
    // Try to insert sample audit logs
    const auditLogs = [
      {
        action: 'data_access',
        resource_type: 'user_profile',
        user_id: null,
        ip_address: '192.168.1.1',
        user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        security_level: 'medium',
        details: { description: 'User profile accessed', timestamp: new Date().toISOString() },
        created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
      },
      {
        action: 'security_scan',
        resource_type: 'system',
        user_id: null,
        ip_address: '127.0.0.1',
        user_agent: 'System Scanner',
        security_level: 'low',
        details: { description: 'Automated security scan completed', timestamp: new Date().toISOString() },
        created_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString()
      },
      {
        action: 'login_attempt',
        resource_type: 'authentication',
        user_id: null,
        ip_address: '192.168.1.100',
        user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)',
        security_level: 'high',
        details: { description: 'Failed login attempt detected', timestamp: new Date().toISOString() },
        created_at: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString()
      }
    ];
    
    // Try to insert sample security events
    const securityEvents = [
      {
        event_type: 'failed_login',
        severity: 'high',
        description: 'Multiple failed login attempts detected',
        ip_address: '192.168.1.100',
        user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        event_type: 'suspicious_activity',
        severity: 'medium',
        description: 'Unusual data access pattern detected',
        ip_address: '192.168.1.50',
        user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        event_type: 'system_breach',
        severity: 'critical',
        description: 'Potential security breach detected',
        ip_address: '10.0.0.1',
        user_agent: 'Unknown',
        created_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];
    
    // Try to insert data retention policy
    const dataRetention = {
      policy_name: 'Default Data Retention Policy',
      retention_days: 90,
      last_cleanup: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      next_cleanup: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    };
    
    // Insert audit logs
    for (const log of auditLogs) {
      const { data, error } = await supabase
        .from('audit_logs')
        .insert(log);
      
      if (error) {
        console.log('Audit logs table might not exist:', error.message);
      } else {
        console.log('✓ Inserted audit log');
      }
    }
    
    // Insert security events
    for (const event of securityEvents) {
      const { data, error } = await supabase
        .from('security_events')
        .insert(event);
      
      if (error) {
        console.log('Security events table might not exist:', error.message);
      } else {
        console.log('✓ Inserted security event');
      }
    }
    
    // Insert data retention policy
    const { data: retentionData, error: retentionError } = await supabase
      .from('data_retention_policies')
      .upsert(dataRetention);
    
    if (retentionError) {
      console.log('Data retention policies table might not exist:', retentionError.message);
    } else {
      console.log('✓ Inserted data retention policy');
    }
    
    console.log('Compliance data setup completed!');
    console.log('Note: Some tables may need to be created manually in Supabase dashboard.');
    
  } catch (error) {
    console.error('Error setting up compliance data:', error);
  }
}

setupComplianceData();
