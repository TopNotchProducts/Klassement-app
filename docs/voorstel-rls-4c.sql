-- ============================================================================
-- VOORSTEL (Fase 4c) — NOG NIET TOEGEPAST. Chokepoint 2: RLS-wijzigingen alleen
-- met akkoord van Bart. Na akkoord wordt dit
-- supabase/migrations/2026122212xxxx_aanvoerder_spelerslijst_concept.sql,
-- samen met een isolatietest, de aanvoerder-UI en `npm run types`.
--
-- 1. Aanvoerder: hoort per seizoen bij één team (tabel `aanvoerder`).
-- 2. Spelerslijst vooraf: per wedstrijd en team welke spelers meedoen. De
--    scheidsrechter kiest dan uit die lijst; zonder lijst uit de hele selectie
--    (blokkeert nooit een wedstrijd).
-- 3. Conceptwedstrijden niet meer publiek leesbaar (bevinding uit Fase 3b).
-- ============================================================================

-- 1. Aanvoerder: per seizoen bij één team ------------------------------------
-- Eigen tabel i.p.v. een kolom bij organisatie_lid, omdat het per seizoen kan
-- wisselen. De rol 'aanvoerder' in organisatie_lid blijft het lidmaatschap.
create table public.aanvoerder (
  id uuid primary key default gen_random_uuid(),
  organisatie_id uuid not null references public.organisatie (id) on delete cascade,
  seizoen_id uuid not null,
  team_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  unique (seizoen_id, user_id),  -- één team per seizoen
  unique (id, organisatie_id),
  foreign key (seizoen_id, organisatie_id) references public.seizoen (id, organisatie_id) on delete cascade,
  foreign key (team_id, organisatie_id) references public.team (id, organisatie_id) on delete cascade
);
alter table public.aanvoerder enable row level security;
create policy aanvoerder_select on public.aanvoerder
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_lid(organisatie_id, '{beheerder}'));
create policy aanvoerder_insert on public.aanvoerder
  for insert to authenticated with check (public.is_lid(organisatie_id, '{beheerder}'));
create policy aanvoerder_update on public.aanvoerder
  for update to authenticated
  using (public.is_lid(organisatie_id, '{beheerder}'))
  with check (public.is_lid(organisatie_id, '{beheerder}'));
create policy aanvoerder_delete on public.aanvoerder
  for delete to authenticated using (public.is_lid(organisatie_id, '{beheerder}'));

-- Mag de ingelogde gebruiker de spelerslijst van dit team bij deze wedstrijd
-- wijzigen? Beheerder, of aanvoerder van dat team in het seizoen van de wedstrijd.
create function public.is_aanvoerder_van(p_organisatie_id uuid, p_wedstrijd_id uuid, p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_lid(p_organisatie_id, '{beheerder}') or exists (
    select 1
    from public.aanvoerder a
    join public.wedstrijd wd on wd.id = p_wedstrijd_id
    join public.fase f on f.id = wd.fase_id
    join public.onderdeel o on o.id = f.onderdeel_id
    where a.organisatie_id = p_organisatie_id
      and a.user_id = (select auth.uid())
      and a.team_id = p_team_id
      and a.seizoen_id = o.seizoen_id
  );
$$;

-- 2. Spelerslijst vooraf --------------------------------------------------------
create table public.spelerslijst (
  id uuid primary key default gen_random_uuid(),
  organisatie_id uuid not null references public.organisatie (id) on delete cascade,
  wedstrijd_id uuid not null,
  team_id uuid not null,
  speler_id uuid not null,
  aangemaakt_op timestamptz not null default now(),
  unique (wedstrijd_id, team_id, speler_id),
  foreign key (wedstrijd_id, organisatie_id) references public.wedstrijd (id, organisatie_id) on delete cascade,
  foreign key (team_id, organisatie_id) references public.team (id, organisatie_id) on delete cascade,
  foreign key (speler_id, organisatie_id) references public.speler (id, organisatie_id) on delete cascade
);
create index on public.spelerslijst (wedstrijd_id);

alter table public.spelerslijst enable row level security;

-- Lezen — KEUZE VOOR BART:
--   A (voorstel): alleen ingelogde leden (scheidsrechter, aanvoerder, beheerder).
create policy spelerslijst_select on public.spelerslijst
  for select to authenticated using (public.is_lid(organisatie_id));
--   B: publiek (bijv. "opstelling" bij de wedstrijd op de publieke pagina):
--   create policy spelerslijst_select on public.spelerslijst
--     for select to anon, authenticated using (true);
-- Schrijven: de aanvoerder van dát team, of de beheerder.
create policy spelerslijst_insert on public.spelerslijst
  for insert to authenticated with check (public.is_aanvoerder_van(organisatie_id, wedstrijd_id, team_id));
create policy spelerslijst_delete on public.spelerslijst
  for delete to authenticated using (public.is_aanvoerder_van(organisatie_id, wedstrijd_id, team_id));

-- Het team speelt in de wedstrijd, de speler zit in de selectie, en na het
-- bevestigen verandert de lijst niet meer (behalve door de beheerder).
create function public.spelerslijst_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
begin
  select wd.thuis_team_id, wd.uit_team_id, wd.status, o.seizoen_id into w
  from public.wedstrijd wd
  join public.fase f on f.id = wd.fase_id
  join public.onderdeel o on o.id = f.onderdeel_id
  where wd.id = coalesce(new.wedstrijd_id, old.wedstrijd_id);

  if tg_op = 'INSERT' then
    if new.team_id is distinct from w.thuis_team_id and new.team_id is distinct from w.uit_team_id then
      raise exception 'team speelt niet mee in deze wedstrijd';
    end if;
    if not exists (
      select 1 from public.selectie s
      where s.seizoen_id = w.seizoen_id and s.team_id = new.team_id and s.speler_id = new.speler_id
    ) then
      raise exception 'speler zit dit seizoen niet in de selectie van het team';
    end if;
  end if;

  if w.status in ('bevestigd', 'afgelast', 'gestaakt')
     and public.is_ingelogde_niet_beheerder(coalesce(new.organisatie_id, old.organisatie_id)) then
    raise exception 'de spelerslijst van een gespeelde wedstrijd kan niet meer veranderen';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger a_spelerslijst_check
  before insert or delete on public.spelerslijst
  for each row execute function public.spelerslijst_check();

-- 3. Conceptwedstrijden alleen voor de beheerder --------------------------------
drop policy wedstrijd_select on public.wedstrijd;
create policy wedstrijd_select on public.wedstrijd
  for select to anon, authenticated
  using (status <> 'concept' or public.is_lid(organisatie_id, '{beheerder}'));
