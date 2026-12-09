// One Supabase client for the whole site, so the project URL and the public key
// exist in exactly one file.
//
// The publishable key is meant to be public: the row level security rules in the
// database decide what a signed-in person may read and write, not this key.

const SUPABASE_URL = "https://zrmvgatmafvvsvluquva.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_3TqjP3tZB4aH3HJGLffyEg_xJmGaX1g";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
