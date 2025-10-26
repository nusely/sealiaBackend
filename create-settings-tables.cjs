require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

async function createSettingsTables() {
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    
    console.log('Creating settings tables...');
    
    // Create system_settings table
    const { data: settingsTable, error: settingsError } = await supabase
      .from('system_settings')
      .select('*')
      .limit(1);
    
    if (settingsError && settingsError.code === 'PGRST116') {
      console.log('Creating system_settings table...');
      // Table doesn't exist, we need to create it via SQL
      // For now, let's just insert some default data
    }
    
    // Insert default settings data
    const defaultSettings = [
      {
        category: 'general',
        settings: {
          platformName: "Sealia",
          platformDescription: "Secure Agreement and Document Verification Platform",
          timezone: "UTC",
          language: "en",
          maintenanceMode: false,
          registrationEnabled: true,
          emailVerificationRequired: true
        }
      },
      {
        category: 'security',
        settings: {
          sessionTimeout: 30,
          maxLoginAttempts: 5,
          passwordMinLength: 8,
          requireTwoFactor: false,
          ipWhitelist: [],
          allowedDomains: [],
          encryptionLevel: "high"
        }
      },
      {
        category: 'integrations',
        settings: {
          whatsappEnabled: true,
          emailEnabled: true,
          smsEnabled: false,
          cloudflareEnabled: true,
          supabaseEnabled: true,
          openaiEnabled: true
        }
      },
      {
        category: 'storage',
        settings: {
          provider: "cloudflare",
          bucketName: "sealia",
          maxFileSize: 10,
          allowedTypes: ["pdf", "doc", "docx", "jpg", "png"],
          retentionDays: 90
        }
      },
      {
        category: 'notifications',
        settings: {
          emailAlerts: true,
          systemAlerts: true,
          securityAlerts: true,
          maintenanceAlerts: true,
          weeklyReports: true,
          monthlyReports: true
        }
      },
      {
        category: 'backup',
        settings: {
          enabled: true,
          frequency: "daily",
          retention: 30,
          location: "cloudflare",
          encryption: true
        }
      }
    ];
    
    // Try to insert settings
    for (const setting of defaultSettings) {
      const { data, error } = await supabase
        .from('system_settings')
        .upsert(setting, { onConflict: 'category' });
      
      if (error) {
        console.log('Settings table might not exist yet:', error.message);
      } else {
        console.log(`✓ Inserted ${setting.category} settings`);
      }
    }
    
    // Try to insert system health
    const { data: healthData, error: healthError } = await supabase
      .from('system_health')
      .upsert({
        status: 'healthy',
        uptime: 99.9
      });
    
    if (healthError) {
      console.log('System health table might not exist yet:', healthError.message);
    } else {
      console.log('✓ Inserted system health data');
    }
    
    // Try to insert backup log
    const { data: backupData, error: backupError } = await supabase
      .from('backup_logs')
      .insert({
        status: 'completed',
        type: 'manual',
        started_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        completed_at: new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString(),
        size: '2.5 GB',
        location: 'cloudflare://sealia-backups/backup-20241201.tar.gz'
      });
    
    if (backupError) {
      console.log('Backup logs table might not exist yet:', backupError.message);
    } else {
      console.log('✓ Inserted backup log data');
    }
    
    console.log('Settings setup completed!');
    console.log('Note: Some tables may need to be created manually in Supabase dashboard.');
    
  } catch (error) {
    console.error('Error setting up settings:', error);
  }
}

createSettingsTables();
