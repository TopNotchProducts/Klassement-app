-- Fase 4c: aanvoerder, spelerslijst per wedstrijd, conceptwedstrijden niet publiek.
-- Akkoord Bart op het voorstel (docs/voorstel-rls-4c.sql) op 2026-12-23 (chokepoint 2).
--
-- 1. Aanvoerder: een lid met rol aanvoerder, gekoppeld aan zijn speler; het team volgt uit de
--    selectie van het seizoen (een speler zit per seizoen in één team).
-- 2. Spelerslijst vooraf: per wedstrijd en team welke spelers meedoen. Niet publiek, wel bewaard
--    (voor latere statistieken). De scheidsrechter kiest dan uit die lijst; zonder lijst uit de
--    hele selectie (blokkeert nooit een wedstrijd).
-- 3. Conceptwedstrijden alleen leesbaar voor de beheerder.

-- 1. Aanvoerder = een speler met een login ----------------------------------
-- Een speler zit per seizoen in één team (bestaat al: selectie unique
-- (seizoen_id, speler_id)). Het team van de aanvoerder volgt dus uit de selectie
-- van het seizoen; er is geen aparte teamkoppeling nodig.
alter table public.organisatie_lid add column speler_id uuid;
alter table public.organisatie_lid
  add constraint organisatie_lid_speler_fk foreign key (speler_id, organisatie_id)
    references public.speler (id, organisatie_id) on delete cascade,
  add constraint organisatie_lid_speler_alleen_aanvoerder
    check (speler_id is null or rol = 'aanvoerder');

-- Mag de ingelogde gebruiker de spelerslijst van dit team bij deze wedstrijd
-- wijzigen? Beheerder, of aanvoerder wiens speler in het seizoen van de
-- wedstrijd in dat team zit.
create function public.is_aanvoerder_van(p_organisatie_id uuid, p_wedstrijd_id uuid, p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_lid(p_organisatie_id, '{beheerder}') or exists (
    select 1
    from public.organisatie_lid l
    join public.selectie s on s.speler_id = l.speler_id and s.team_id = p_team_id
    join public.wedstrijd wd on wd.id = p_wedstrijd_id
    join public.fase f on f.id = wd.fase_id
    join public.onderdeel o on o.id = f.onderdeel_id and o.seizoen_id = s.seizoen_id
    where l.organisatie_id = p_organisatie_id
      and l.user_id = (select auth.uid())
      and l.rol = 'aanvoerder'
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

-- Lezen: alleen ingelogde leden (scheidsrechter, aanvoerder, beheerder); niet
-- publiek (besluit Bart). De data blijft bewaard voor latere statistieken.
create policy spelerslijst_select on public.spelerslijst
  for select to authenticated using (public.is_lid(organisatie_id));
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
  -- Geen rechten op dit team? Dan geen inhoudelijke foutmelding (die zou iets verraden over
  -- een andere organisatie); RLS weigert de rij daarna.
  if tg_op = 'INSERT' and not public.is_aanvoerder_van(new.organisatie_id, new.wedstrijd_id, new.team_id) then
    return new;
  end if;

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
