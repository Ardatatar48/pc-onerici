// Mobil (Expo) için Supabase istemcisi. Asıl işlemler backend-core.js'te.
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { initBackend } from './backend-core.js';

export const backendConfigured = !/PROJE-ID|BURAYA/.test(SUPABASE_URL + SUPABASE_KEY);

if (backendConfigured) {
  const client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });
  initBackend(client);
  AppState.addEventListener('change', s => (s === 'active' ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh()));
}
