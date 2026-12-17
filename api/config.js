import { send, configured } from '../lib/backend.js';
export default function handler(req, res) {
  const cloud = configured();
  send(res, 200, {
    cloud,
    supabaseUrl: cloud ? process.env.SUPABASE_URL.replace(/\/+$/, '') : '',
    supabaseKey: cloud ? process.env.SUPABASE_ANON_KEY : '',
    ai: cloud && !!process.env.GEMINI_API_KEY,
  });
}
