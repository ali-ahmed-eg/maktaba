-- مكتبة على أحمد — ترقية ٢: بيانات الطالب + لوحة الإدارة
-- شغّل الملف ده كامل في SQL Editor جوه مشروع maktaba (Supabase).
-- آمن يتشغل أكتر من مرة.

-- ============ ١) بيانات إضافية في profiles ============
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists governorate text;
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- ============ ٢) جدول الزيارات ============
create table if not exists public.page_views (
  id bigserial primary key,
  path text not null,
  kind text not null default 'page',   -- home | library | series | lesson | course | other
  ref_id text,                          -- معرّف السلسلة أو الدرس
  session_id text,
  user_id uuid references auth.users(id) on delete set null,
  governorate text,
  country text,
  referrer text,
  ua text,
  created_at timestamptz not null default now()
);
create index if not exists page_views_created_idx on public.page_views (created_at desc);
create index if not exists page_views_kind_idx on public.page_views (kind, ref_id);

alter table public.page_views enable row level security;

-- ============ ٣) الأدمنية ============
create table if not exists public.admins (
  email text primary key,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ============ ٤) السياسات ============
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin" on public.profiles for select using (public.is_admin());

drop policy if exists "progress_select_admin" on public.progress;
create policy "progress_select_admin" on public.progress for select using (public.is_admin());

drop policy if exists "page_views_insert_any" on public.page_views;
create policy "page_views_insert_any" on public.page_views for insert with check (true);

drop policy if exists "page_views_select_admin" on public.page_views;
create policy "page_views_select_admin" on public.page_views for select using (public.is_admin());

drop policy if exists "admins_select_admin" on public.admins;
create policy "admins_select_admin" on public.admins for select using (public.is_admin());

-- ============ ٥) الصلاحيات ============
grant usage on schema public to anon, authenticated;
grant insert on public.page_views to anon, authenticated;
grant select on public.page_views to authenticated;
grant select on public.admins to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant select on public.profiles to authenticated;   -- RLS هي اللي بتحدد الصفوف
grant select on public.progress to authenticated;

-- ============ ٦) دالة إنشاء الحساب: الاسم + الموبايل + المحافظة + الإيميل ============
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, phone, governorate)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'governorate'
  )
  on conflict (id) do update
    set name = coalesce(excluded.name, public.profiles.name),
        email = coalesce(excluded.email, public.profiles.email),
        phone = coalesce(excluded.phone, public.profiles.phone),
        governorate = coalesce(excluded.governorate, public.profiles.governorate);
  return new;
end;
$$;

-- ============ ٧) حساب الإدارة ============
-- غيّر الإيميل ده لإيميل علوه (نفس الإيميل اللي هيسجّل بيه في الموقع).
insert into public.admins (email, note)
values ('ADMIN_EMAIL_HERE', 'علوه')
on conflict (email) do nothing;

-- ============ ٨) ملخصات جاهزة للوحة ============
create or replace view public.admin_top_refs
with (security_invoker = true) as
select kind, ref_id, count(*)::bigint as views, count(distinct session_id)::bigint as visitors
from public.page_views
where ref_id is not null
group by 1, 2;

create or replace view public.admin_governorates
with (security_invoker = true) as
select coalesce(nullif(governorate, ''), 'غير معروف') as governorate,
       count(distinct session_id)::bigint as visitors,
       count(*)::bigint as visits
from public.page_views
group by 1;

grant select on public.admin_top_refs to authenticated;
grant select on public.admin_governorates to authenticated;
