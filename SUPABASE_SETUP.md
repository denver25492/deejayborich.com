# Supabase setup

The site uses Supabase to publish public content and protect Admin editing. Do not put a Supabase `service_role` key or an account password in website files.

1. Create a Supabase project.
2. Open **SQL Editor**, run `supabase-setup.sql`.
   If the site is already configured, run the updated script again to add event categories to gallery posts and the Graduation event type; existing posts are preserved.
3. In **Authentication → Users**, create the admin user with an email and password. Disable public sign-ups in Authentication settings.
4. In SQL Editor, replace the email below and run:

   ```sql
   insert into public.site_admins (user_id)
   select id from auth.users where email = 'borrisbundi@gmail.com'
   on conflict (user_id) do nothing;
   ```

   Confirm it was added:

   ```sql
   select auth_user.email
   from public.site_admins admin
   join auth.users auth_user on auth_user.id = admin.user_id;
   ```

5. In **Project Settings → API**, copy the Project URL and the anon/public key into `js/supabase-config.js`:

   ```js
   window.SUPABASE_URL = "https://your-project.supabase.co";
   window.SUPABASE_ANON_KEY = "your-anon-public-key";
   ```

6. Publish the entire website folder to your web host. Open `admin.html` and sign in with the admin user created above.

The SQL script seeds the requested event types with starter descriptions and local images, and uses `gallery/photo.png` as the starter Home portrait. Use Admin to add and edit upcoming dates, event details, completed event photos, the home introduction and image, your WhatsApp number, email, and social profile links. When adding completed event photos, select an event type; visitors can open each event type on the Events page to see its completed events. Existing gallery posts can be edited in Admin and assigned to an event type.

Upcoming dates appear first on the Events page. Only the Supabase user added to `site_admins` can edit content in Admin. The Admin page is not linked in public navigation and still requires authentication.
