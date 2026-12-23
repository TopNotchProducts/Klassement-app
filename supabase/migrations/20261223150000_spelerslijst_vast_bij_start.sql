-- Spelerslijst (feedback Bart 2026-12-23):
-- 1. De aanvoerder past de lijst aan tot de start van de wedstrijd (status gepland); daarna
--    alleen nog de beheerder.
-- 2. Staat er een lijst voor dit team, dan kan een doelpunt of kaart alleen naar een speler van
--    die lijst.
-- 3. Een doelpunt mag zonder speler ("onbekende speler", bijv. iemand die niet op de lijst staat):
--    het telt voor de score, niet voor de topscorers, en blokkeert het bevestigen niet (anders dan
--    doelpunt_onbekend = "later invullen"). Kaarten houden altijd een speler.
-- Geen wijziging aan RLS-policies of is_lid().

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.wedstrijd_event'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%speler_id IS NOT NULL%'
  loop
    execute format('alter table public.wedstrijd_event drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.wedstrijd_event add constraint wedstrijd_event_speler_check check (
  (type in ('geel', 'groen', 'rood') and speler_id is not null)
  or type = 'doelpunt'
  or (type in ('eigen_doelpunt', 'doelpunt_onbekend') and speler_id is null)
);

create or replace function public.wedstrijd_event_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  v_seizoen uuid;
  v_handmatig boolean;
begin
  select wd.thuis_team_id, wd.uit_team_id, wd.status, o.seizoen_id
    into w
  from public.wedstrijd wd
  join public.fase f on f.id = wd.fase_id
  join public.onderdeel o on o.id = f.onderdeel_id
  where wd.id = new.wedstrijd_id;

  if new.team_id is distinct from w.thuis_team_id
     and new.team_id is distinct from w.uit_team_id then
    raise exception 'team speelt niet mee in deze wedstrijd';
  end if;

  if new.speler_id is not null and not exists (
    select 1 from public.selectie s
    where s.seizoen_id = w.seizoen_id
      and s.team_id = new.team_id
      and s.speler_id = new.speler_id
  ) then
    raise exception 'speler zit dit seizoen niet in de selectie van het team';
  end if;

  -- Heeft de aanvoerder een spelerslijst doorgegeven, dan alleen spelers van die lijst.
  if new.speler_id is not null
     and exists (select 1 from public.spelerslijst l where l.wedstrijd_id = new.wedstrijd_id and l.team_id = new.team_id)
     and not exists (
       select 1 from public.spelerslijst l
       where l.wedstrijd_id = new.wedstrijd_id and l.team_id = new.team_id and l.speler_id = new.speler_id
     ) then
    raise exception 'speler staat niet op de spelerslijst van deze wedstrijd';
  end if;

  if new.type = 'doelpunt_onbekend' and w.status = 'bevestigd' then
    select u.handmatig into v_handmatig
    from public.wedstrijd_uitslag u where u.wedstrijd_id = new.wedstrijd_id;
    if not coalesce(v_handmatig, false) then
      raise exception 'een bevestigde wedstrijd kan geen onbekend doelpunt krijgen';
    end if;
  end if;

  return new;
end;
$$;


create or replace function public.spelerslijst_check()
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

  if w.status <> 'gepland'
     and public.is_ingelogde_niet_beheerder(coalesce(new.organisatie_id, old.organisatie_id)) then
    raise exception 'de spelerslijst kan alleen tot de start van de wedstrijd veranderen';
  end if;

  return coalesce(new, old);
end;
$$;

