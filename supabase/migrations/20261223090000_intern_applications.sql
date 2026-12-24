-- The internship form asks for more than the basic one: contact and study details, skills,
-- availability, and that the person knows the internship is unpaid. All columns are empty for the
-- other applications. The same limits as src/lib/careers-schema.ts.
alter table public.career_applications
  add column if not exists phone text check (phone ~ '^\+?[0-9]{10,15}$'),
  add column if not exists city text check (char_length(city) between 2 and 120),
  add column if not exists college text check (char_length(college) between 2 and 120),
  add column if not exists course text check (char_length(course) between 2 and 120),
  add column if not exists study_year text check (char_length(study_year) between 1 and 40),
  add column if not exists portfolio text check (char_length(portfolio) <= 300),
  add column if not exists skills text check (char_length(skills) between 10 and 1000),
  add column if not exists availability text check (char_length(availability) between 3 and 200),
  add column if not exists unpaid_ack_at timestamptz;
