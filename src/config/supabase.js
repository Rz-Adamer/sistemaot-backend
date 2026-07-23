const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Faltan las variables de entorno de Supabase en el archivo .env');
}

// Creamos la instancia del cliente de Supabase
const supabase = createClient(supabaseUrl, supabaseKey);
supabase.createForToken = (token) => createClient(supabaseUrl, supabaseKey, {
  global: {
    headers: {
      Authorization: `Bearer ${token}`
    }
  },
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

module.exports = supabase;
