create extension if not exists pgcrypto;

create table if not exists public.site_admins (
    user_id uuid primary key references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
    id integer primary key check (id = 1),
    hero_kicker text not null default 'DJ • MC • SOUND',
    hero_title text not null default 'THE DJ THAT SURPASSES THE BEST',
    hero_description text not null default 'Professional DJ entertainment, MC hosting, and sound systems for every occasion.',
    hero_image_path text not null default 'gallery/photo.png',
    whatsapp_number text not null default '254792523556',
    contact_email text not null default '',
    social_links jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.site_settings
    add column if not exists hero_image_path text not null default 'gallery/photo.png';

alter table public.site_settings
    alter column hero_image_path set default 'gallery/photo.png';

create table if not exists public.event_types (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    title text not null,
    description text not null default '',
    image_path text not null default '',
    sort_order integer not null default 0,
    is_visible boolean not null default true,
    created_at timestamptz not null default now()
);

create table if not exists public.upcoming_events (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    starts_at timestamptz not null,
    venue text not null default '',
    description text not null default '',
    image_path text not null default '',
    is_published boolean not null default true,
    created_at timestamptz not null default now()
);

create table if not exists public.gallery_items (
    id uuid primary key default gen_random_uuid(),
    event_type_id uuid references public.event_types(id) on delete set null,
    title text not null,
    location text not null default '',
    event_date date,
    description text not null default '',
    image_paths text[] not null default '{}',
    created_at timestamptz not null default now()
);

alter table public.gallery_items
    add column if not exists event_type_id uuid references public.event_types(id) on delete set null;

create index if not exists gallery_items_event_type_id_idx
    on public.gallery_items (event_type_id);

alter table public.site_admins enable row level security;
alter table public.site_settings enable row level security;
alter table public.event_types enable row level security;
alter table public.upcoming_events enable row level security;
alter table public.gallery_items enable row level security;

grant select on public.site_admins to authenticated;
grant select on public.site_settings, public.event_types, public.upcoming_events, public.gallery_items
    to anon, authenticated;
grant update on public.site_settings to authenticated;
grant insert, update, delete on public.event_types, public.upcoming_events, public.gallery_items
    to authenticated;

drop policy if exists "Admins can read their own membership" on public.site_admins;
create policy "Admins can read their own membership"
    on public.site_admins for select to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings"
    on public.site_settings for select to anon, authenticated
    using (true);

drop policy if exists "Admins can update site settings" on public.site_settings;
create policy "Admins can update site settings"
    on public.site_settings for update to authenticated
    using (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ))
    with check (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ));

drop policy if exists "Public can read visible event types" on public.event_types;
create policy "Public can read visible event types"
    on public.event_types for select to anon, authenticated
    using (is_visible);

drop policy if exists "Admins can manage event types" on public.event_types;
create policy "Admins can manage event types"
    on public.event_types for all to authenticated
    using (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ))
    with check (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ));

drop policy if exists "Public can read upcoming published events" on public.upcoming_events;
create policy "Public can read upcoming published events"
    on public.upcoming_events for select to anon, authenticated
    using (is_published and starts_at >= now());

drop policy if exists "Admins can manage upcoming events" on public.upcoming_events;
create policy "Admins can manage upcoming events"
    on public.upcoming_events for all to authenticated
    using (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ))
    with check (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ));

drop policy if exists "Public can read gallery items" on public.gallery_items;
create policy "Public can read gallery items"
    on public.gallery_items for select to anon, authenticated
    using (true);

drop policy if exists "Admins can manage gallery items" on public.gallery_items;
create policy "Admins can manage gallery items"
    on public.gallery_items for all to authenticated
    using (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ))
    with check (exists (
        select 1 from public.site_admins where user_id = (select auth.uid())
    ));

insert into public.site_settings (
    id,
    hero_kicker,
    hero_title,
    hero_description,
    hero_image_path,
    whatsapp_number,
    contact_email,
    social_links
) values (
    1,
    'DJ • MC • SOUND',
    'THE DJ THAT SURPASSES THE BEST',
    'Professional DJ entertainment, MC hosting, and sound systems for every occasion.',
    'gallery/photo.png',
    '254792523556',
    '',
    '{
        "HearThis": "https://hearthis.at/borris-b/",
        "YouTube": "https://youtube.com/@borich254?si=z47JoSsP-Ovc5d53",
        "TikTok": "https://www.tiktok.com/@djborich?_r=1&_t=ZS-9C86LENeaS0",
        "Facebook": "https://www.facebook.com/share/1LxXSKZQFy/?mibextid=wwXIfr",
        "Instagram": ""
    }'::jsonb
)
on conflict (id) do nothing;

update public.site_settings
set hero_image_path = 'gallery/photo.png'
where id = 1
  and hero_image_path = '255c3c79-04ab-43fc-81c4-85c4ac721187.png';

insert into public.event_types (slug, title, description, image_path, sort_order)
values
    ('weddings', 'Weddings', 'Create a joyful, polished soundtrack for your ceremony and reception, with music and hosting tailored to your day.', 'mc.jpeg', 1),
    ('ruracio', 'Ruracio', 'Bring family and friends together with music, sound, and confident hosting for your ruracio celebration.', 'WhatsApp Image 2026-12-11 at 4.10.43 PM.jpeg', 2),
    ('night-parties', 'Night Parties', 'Keep the dance floor moving with high-energy mixes, lighting effects, and a sound setup suited to your venue.', '255c3c79-04ab-43fc-81c4-85c4ac721187.png', 3),
    ('concerts', 'Concerts', 'Support live performances with professional sound and DJ sets that keep the crowd engaged between acts.', 'sound system.jpeg', 4),
    ('club-nights', 'Club Nights', 'Deliver seamless mixes and club-ready energy shaped around your crowd and music direction.', 'dj.jpeg', 5),
    ('trip-dj', 'Trip DJ', 'Take the music on the road with portable DJ equipment and a set built for your trip or outdoor gathering.', 'logo .jpeg', 6),
    ('corporate-events', 'Corporate Events', 'Add professional sound and music to launches, team events, award nights, and company celebrations.', 'WhatsApp Image 2026-12-11 at 4.10.43 PM.jpeg', 7),
    ('special-occasions', 'Special Occasions', 'From birthdays to community celebrations, get entertainment planned around your event and guests.', 'mc.jpeg', 8),
    ('graduation', 'Graduation', 'Celebrate this milestone with music, sound, and hosting that keeps family and friends celebrating.', 'mc.jpeg', 9)
on conflict (slug) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can upload site images" on storage.objects;
create policy "Admins can upload site images"
    on storage.objects for insert to authenticated
    with check (
        bucket_id = 'site-media'
        and exists (
            select 1 from public.site_admins where user_id = (select auth.uid())
        )
    );

drop policy if exists "Admins can update site images" on storage.objects;
create policy "Admins can update site images"
    on storage.objects for update to authenticated
    using (
        bucket_id = 'site-media'
        and exists (
            select 1 from public.site_admins where user_id = (select auth.uid())
        )
    )
    with check (
        bucket_id = 'site-media'
        and exists (
            select 1 from public.site_admins where user_id = (select auth.uid())
        )
    );

drop policy if exists "Admins can delete site images" on storage.objects;
create policy "Admins can delete site images"
    on storage.objects for delete to authenticated
    using (
        bucket_id = 'site-media'
        and exists (
            select 1 from public.site_admins where user_id = (select auth.uid())
        )
    );
