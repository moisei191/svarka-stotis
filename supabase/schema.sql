-- ============================================================
-- Схема базы данных Supabase для «Сварочные технологии»
-- Выполнить в Supabase → SQL Editor → New query → Run
-- ============================================================

-- Единая таблица состояния приложения (как localStorage, но общая).
-- Роль/логин/пароль храним НЕ в БД, а в переменных окружения Vercel
-- (защищённее), кроме списка студентов.
create table if not exists app_state (
  key text primary key,          -- напр. 'settings', 'folders', 'students'
  value jsonb not null
);

alter table app_state enable row level security;

-- Публичное чтение/запись для простоты (это учебный проект).
-- Для реальных данных замени на auth.uid() и политики владения.
create policy "public read" on app_state for select using (true);
create policy "public write" on app_state for insert with check (true);
create policy "public update" on app_state for update using (true);
create policy "public delete" on app_state for delete using (true);

-- Таблица ответов студентов и оценок (отдельная — удобнее для аналитики)
create table if not exists exam_answers (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  student_name text,
  student_group text,
  exam_id text,
  exam_title text,
  ticket_number int,
  answer text,
  grade int,                     -- 5 / 4 / 3 / 2 / null
  created_at timestamptz default now()
);

alter table exam_answers enable row level security;
create policy "public read answers" on exam_answers for select using (true);
create policy "public insert answers" on exam_answers for insert with check (true);
create policy "public update answers" on exam_answers for update using (true);
create policy "public delete answers" on exam_answers for delete using (true);

-- Хранилище файлов (PDF/Word/PPT) — использовать Supabase Storage бакет 'materials'.
-- Бакет создаётся в веб-интерфейсе: Storage → New bucket → name "materials" → Public.

-- Индекс для быстрого списка оценок
create index if not exists idx_exam_answers_user on exam_answers(user_id);
create index if not exists idx_exam_answers_exam on exam_answers(exam_id);