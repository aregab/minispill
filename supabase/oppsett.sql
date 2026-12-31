-- Highscore-tabell for minispill-siden.
-- Kjør hele filen i Supabase: SQL Editor -> New query -> lim inn -> Run.
-- Filen kan trygt kjøres på nytt når det kommer nye spill.

create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  game text not null,
  name text not null,
  score integer not null,
  created_at timestamptz not null default now(),

  -- Enkle sperrer mot tull og juks
  constraint scores_name_ok check (char_length(btrim(name)) between 1 and 16)
);

-- Grenser for hva som er et mulig resultat i hvert spill.
alter table public.scores drop constraint if exists scores_score_ok;
alter table public.scores add constraint scores_score_ok check (
  case
    when game like 'sveiper-%' then score between 1 and 3600000      -- tid i millisekunder, maks 1 time
    when game like 'dam-%' then score between 3000 and 3600000      -- egen tenketid i millisekunder, maks 1 time
    when game = 'race' then score between 55000 and 3600000          -- tid i millisekunder, to runder
    when game = 'utfor' then score between 85000 and 3600000         -- tid i millisekunder
    when game = 'tarn' then score between 40 and 30000               -- høyde i centimeter
    when game = 'slange' then score between 10 and 4000 and score % 10 = 0
    else score between 4 and 10000000
  end
);

-- Listen over spill. Kjøres på nytt hver gang filen kjøres, så nye spill kommer med.
alter table public.scores drop constraint if exists scores_game_ok;
alter table public.scores add constraint scores_game_ok check (game in ('slange', 'gaver', 'sveiper-lett', 'sveiper-middels', 'sveiper-vanskelig', 'ord', 'fang', 'pipe', 'race', 'alpint', 'utfor', 'tarn', 'slede', 'dam-lett', 'dam-middels', 'dam-vanskelig'));

create index if not exists scores_game_score_idx on public.scores (game, score);

-- Radnivå-sikkerhet: alle kan lese og legge til, ingen kan endre eller slette.
alter table public.scores enable row level security;

drop policy if exists "Alle kan lese highscore" on public.scores;
create policy "Alle kan lese highscore" on public.scores
  for select to anon, authenticated using (true);

drop policy if exists "Alle kan sende inn highscore" on public.scores;
create policy "Alle kan sende inn highscore" on public.scores
  for insert to anon, authenticated with check (true);

grant select, insert on public.scores to anon, authenticated;
