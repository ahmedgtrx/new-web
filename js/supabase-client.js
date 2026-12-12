// One Supabase client for the whole site, so the project URL and the public key
// exist in exactly one file.
//
// The publishable key is meant to be public: the row level security rules in the
// database decide what a signed-in person may read and write, not this key.

const SUPABASE_URL = "https://sfqdacmxhaiokoberqoz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_rcrafjs6nnykEYKGQMLmkA_KWsiPUwK";

const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
