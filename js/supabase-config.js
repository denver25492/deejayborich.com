window.SUPABASE_URL = "https://nupneolnjrsrmyhkiejd.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_JeXqaAzCGwpUx-hRSReukw_d4R5IP3F";

window.createSupabaseClient = function () {
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY || !window.supabase) {
        return null;
    }

    return window.supabase.createClient(
        window.SUPABASE_URL,
        window.SUPABASE_ANON_KEY
    );
};
