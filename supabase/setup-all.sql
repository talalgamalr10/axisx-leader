-- AXIS-X Leader: قاعدة البيانات. شغّل الملف ده مرة واحدة في Supabase > SQL Editor
create extension if not exists pgcrypto;

create table if not exists departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text default '#3b82f6',
  sort int default 0
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  department_id uuid references departments(id) on delete set null,
  role text default 'عضو',
  leader_id uuid references members(id) on delete set null,
  status text default 'active',              -- active | archived
  joined_on date default current_date,
  work_days int[] default '{}',
  current_work text default '',
  goal text default '',
  private_notes text default '',
  custom jsonb default '{}'::jsonb,          -- حقول من عندك
  hidden_sections text[] default '{}',
  last_followed_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  department_id uuid references departments(id) on delete set null
);

create table if not exists member_skills (
  member_id uuid references members(id) on delete cascade,
  skill_id uuid references skills(id) on delete cascade,
  mastery real default 0.2,                  -- احتمال الإتقان (BKT)
  focus boolean default false,               -- النقطة اللي بتطوره فيها
  plan text default '',
  mentor_id uuid references members(id) on delete set null,
  updated_at timestamptz default now(),
  primary key (member_id, skill_id)
);

create table if not exists areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  metric text default '',
  sort int default 0
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area_id uuid references areas(id) on delete set null,
  owner_id uuid references members(id) on delete set null,
  status text default 'active',              -- active | paused | done
  due date,
  description text default '',
  public boolean default true,
  created_at timestamptz default now()
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  project_id uuid references projects(id) on delete cascade,
  owner_id uuid references members(id) on delete set null,
  skill_id uuid references skills(id) on delete set null,
  difficulty int default 2,
  due date,
  status text default 'todo',                -- todo | doing | done
  done_at timestamptz,
  done_on_time boolean,
  created_at timestamptz default now()
);

-- كل حاجة بتتسجل عن عضو: إشارات، حضور، ملاحظات، مراجعات
create table if not exists entries (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references members(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  related_member_id uuid references members(id) on delete set null,
  kind text not null,
  value int default 0,                       -- +1 إيجابي، -1 سلبي، 0 محايد
  text text default '',
  private boolean default true,
  occurred_on date default current_date,
  created_at timestamptz default now()
);
create index if not exists entries_member_idx on entries(member_id, occurred_on desc);

create table if not exists promises (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references members(id) on delete cascade,
  by_me boolean default false,
  text text not null,
  due date,
  done boolean default false,
  created_at timestamptz default now()
);

create table if not exists ideas (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  tags text[] default '{}',
  status text default 'new',                 -- new | growing | project | dropped
  project_id uuid references projects(id) on delete set null,
  next_resurface date default (current_date + 3),
  resurface_step int default 0,
  created_at timestamptz default now()
);

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  member_id uuid references members(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  private boolean default true,
  created_at timestamptz default now()
);

create table if not exists inbox (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  source text default 'site',
  status text default 'new',                 -- new | done | unsure
  result jsonb,
  created_at timestamptz default now()
);

create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  due_on date,
  done boolean default false,
  created_at timestamptz default now()
);

create table if not exists vault (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text default '',
  created_at timestamptz default now()
);

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                        -- نوع الاقتراح
  useful boolean not null,
  created_at timestamptz default now()
);

create table if not exists audit (
  id bigserial primary key,
  action text not null,
  detail jsonb,
  created_at timestamptz default now()
);

create table if not exists kv (
  key text primary key,
  value jsonb,
  updated_at timestamptz default now()
);

-- الأمان: كل الجداول مقفولة، والموقع بس هو اللي بيوصلها بالمفتاح السري
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- بيانات أوبسيدين الحالية. شغّله بعد schema.sql
insert into departments (name, sort) values
 ('Hardware Engineering', 1), ('Embedded Development', 2), ('Educational', 3), ('Access X', 4)
on conflict (name) do nothing;

insert into members (name, department_id, role, work_days, current_work)
select m.name, d.id, m.role, m.days::int[], m.cur from (values
 ('جرجس', 'Access X', 'قائد القسم', '{0,1,2,6}', ''),
 ('فارس', 'Educational', 'قائد القسم', '{}', ''),
 ('رندا', 'Educational', 'عضو', '{}', ''),
 ('زياد', 'Educational', 'عضو', '{}', ''),
 ('محمد عبدالرازق', 'Embedded Development', 'قائد القسم', '{0,1,2,3,4,5,6}', ''),
 ('حسام', 'Embedded Development', 'عضو', '{0,1,2,6}', 'شغال حاليا علي انه يطور ف التوصيله وبعدين هيكمل ف السوفت'),
 ('مها', 'Embedded Development', 'عضو', '{}', ''),
 ('هدى', 'Embedded Development', 'عضو', '{}', ''),
 ('محمد أشرف', 'Hardware Engineering', 'قائد القسم', '{}', ''),
 ('هدير', 'Hardware Engineering', 'عضو', '{}', ''),
 ('يوسف', 'Hardware Engineering', 'عضو', '{}', '')
) as m(name, dept, role, days, cur)
join departments d on d.name = m.dept
where not exists (select 1 from members x where x.name = m.name);

-- القائد لكل عضو = قائد قسمه
update members m set leader_id = l.id
from members l
where l.department_id = m.department_id and l.role = 'قائد القسم' and m.role <> 'قائد القسم' and m.leader_id is null;

-- الحضور والملاحظات المسجلة
insert into entries (member_id, kind, value, text, occurred_on)
select m.id, e.kind, e.val, e.txt, e.d::date from (values
 ('جرجس', 'attendance_present', 0, '', '2026-11-28'),
 ('جرجس', 'note', -1, 'غياب من يوم الاحد ليوم السبت مرض', '2026-12-02'),
 ('حسام', 'attendance_present', 0, '', '2026-11-29'),
 ('حسام', 'attendance_present', 0, '', '2026-11-30'),
 ('حسام', 'attendance_present', 0, '', '2026-12-01'),
 ('حسام', 'meeting_present', 0, '', '2026-12-02'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-11-28'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-11-29'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-11-30'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-01'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-02'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-03'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-04'),
 ('محمد عبدالرازق', 'meeting_present', 0, '', '2026-12-02'),
 ('حسام', 'review', 0, 'تقييم 2026-12 من أوبسيدين: مهام 75، اجتماعات 100، حضور 75، رأي القائد 60، تعاون 60 = 74%', '2026-12-04'),
 ('محمد عبدالرازق', 'review', 0, 'تقييم 2026-12 من أوبسيدين: مهام 100، اجتماعات 100، حضور 100، رأي القائد 85، تعاون 80', '2026-12-04')
) as e(name, kind, val, txt, d)
join members m on m.name = e.name;

insert into areas (name, metric, sort) values
 ('الفريق والأقسام', 'نسبة الأعضاء الماشيين كويس', 1),
 ('المحتوى والسوشيال', 'عدد الريلز في الشهر', 2),
 ('الشراكات والرعاة', 'عدد الرعاة النشطين', 3),
 ('المعدات والمصاريف', 'الميزانية المتبقية', 4),
 ('تطوير نفسي كقائد', 'ساعات تعلم في الأسبوع', 5);
