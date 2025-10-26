import { createClient } from '@supabase/supabase-js'

// Lazy initialization of Supabase clients
let _supabase = null
let _supabaseAnon = null

export const supabase = {
  get instance() {
    if (!_supabase) {
      const supabaseUrl = process.env.SUPABASE_URL
      const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
      
      if (supabaseUrl && supabaseServiceKey) {
        _supabase = createClient(supabaseUrl, supabaseServiceKey, {
          auth: {
            autoRefreshToken: false,
            persistSession: false
          }
        })
      }
    }
    return _supabase
  }
}

export const supabaseAnon = {
  get instance() {
    if (!_supabaseAnon) {
      const supabaseUrl = process.env.SUPABASE_URL
      const supabaseAnonKey = process.env.SUPABASE_ANON_KEY
      
      if (supabaseUrl && supabaseAnonKey) {
        _supabaseAnon = createClient(supabaseUrl, supabaseAnonKey)
      }
    }
    return _supabaseAnon
  }
}

// Helper function to check if Supabase is configured
export const isSupabaseConfigured = () => {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY
  return !!(supabaseUrl && supabaseServiceKey && supabaseAnonKey)
}
