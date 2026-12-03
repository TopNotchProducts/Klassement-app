-- ============================================================================
-- Fase 3 — knockout: winnaar stroomt automatisch door; bevestigen vereist een winnaar.
-- Geen wijziging aan RLS-policies of is_lid().
-- ============================================================================

-- Winnaar van een bevestigde wedstrijd (op score, of na strafschoppen); anders null.
create function public.wedstrijd_winnaar(p_wedstrijd_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when w.status <> 'bevestigd' or u.wedstrijd_id is null then null
    when u.score_thuis > u.score_uit then w.thuis_team_id
    when u.score_uit > u.score_thuis then w.uit_team_id
    else u.winnaar_na_strafschoppen_team_id
  end
  from public.wedstrijd w
  left join public.wedstrijd_uitslag u on u.wedstrijd_id = w.id
  where w.id = p_wedstrijd_id;
$$;

-- Zet de winnaar (of null) in het doel-slot van de volgende wedstrijd.
create function public.knockout_doorstroom(p_wedstrijd_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  doel record;
  v_winnaar uuid;
  v_huidig uuid;
begin
  select id, winnaar_naar_wedstrijd_id, winnaar_naar_slot into w
  from public.wedstrijd where id = p_wedstrijd_id;
  if w.winnaar_naar_wedstrijd_id is null then
    return;
  end if;

  v_winnaar := public.wedstrijd_winnaar(p_wedstrijd_id);
  select id, status, thuis_team_id, uit_team_id into doel
  from public.wedstrijd where id = w.winnaar_naar_wedstrijd_id;
  v_huidig := case when w.winnaar_naar_slot = 'thuis' then doel.thuis_team_id else doel.uit_team_id end;

  if v_huidig is not distinct from v_winnaar then
    return;
  end if;
  -- Een gespeelde vervolgwedstrijd niet stilletjes veranderen.
  if doel.status in ('bezig', 'bevestigd') or exists (
    select 1 from public.wedstrijd_event where wedstrijd_id = doel.id
  ) then
    raise exception 'de volgende wedstrijd is al begonnen; pas die eerst aan voordat deze uitslag verandert';
  end if;

  -- Markeer dat dit de automatische doorstroming is (zie wedstrijd_check_wijziging).
  perform set_config('klassement.doorstroom', 'aan', true);
  if w.winnaar_naar_slot = 'thuis' then
    update public.wedstrijd set thuis_team_id = v_winnaar where id = doel.id;
  else
    update public.wedstrijd set uit_team_id = v_winnaar where id = doel.id;
  end if;
  perform set_config('klassement.doorstroom', '', true);
end;
$$;

revoke execute on function public.knockout_doorstroom(uuid) from public, anon, authenticated;

create function public.wedstrijd_doorstroom_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.knockout_doorstroom(coalesce(new.id, old.id));
  return null;
end;
$$;

create trigger wedstrijd_doorstroom
  after update of status, thuis_team_id, uit_team_id on public.wedstrijd
  for each row execute function public.wedstrijd_doorstroom_trigger();

create function public.wedstrijd_uitslag_doorstroom_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.wedstrijd where id = coalesce(new.wedstrijd_id, old.wedstrijd_id)) then
    perform public.knockout_doorstroom(coalesce(new.wedstrijd_id, old.wedstrijd_id));
  end if;
  return null;
end;
$$;

create trigger wedstrijd_uitslag_doorstroom
  after insert or update or delete on public.wedstrijd_uitslag
  for each row execute function public.wedstrijd_uitslag_doorstroom_trigger();

revoke execute on function public.wedstrijd_doorstroom_trigger() from public, anon, authenticated;
revoke execute on function public.wedstrijd_uitslag_doorstroom_trigger() from public, anon, authenticated;

-- Vervangt de functie uit 20261120120200: nu met de knockout-regels en de
-- uitzondering voor de automatische doorstroming.
create or replace function public.wedstrijd_check_wijziging()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handmatig boolean;
  v_type public.fase_type;
  u record;
begin
  -- De automatische doorstroming mag het team in het doel-slot zetten.
  if current_setting('klassement.doorstroom', true) = 'aan' then
    return new;
  end if;

  -- Een scheidsrechter wijzigt alleen de status, en alleen binnen
  -- gepland → bezig → bevestigd (ook terug, om te corrigeren).
  if public.is_ingelogde_niet_beheerder(old.organisatie_id) then
    if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
      raise exception 'een scheidsrechter kan alleen de status van een wedstrijd wijzigen';
    end if;
    if old.status not in ('gepland', 'bezig', 'bevestigd')
       or new.status not in ('gepland', 'bezig', 'bevestigd') then
      raise exception 'een scheidsrechter kan een wedstrijd niet afgelasten, uitstellen of staken';
    end if;
  end if;

  if new.status = 'bevestigd' and old.status is distinct from 'bevestigd' then
    select * into u from public.wedstrijd_uitslag where wedstrijd_id = new.id;
    v_handmatig := coalesce(u.handmatig, false);

    -- Bevestigen kan niet zolang er een onbekend doelpunt staat (behalve bij een handmatige uitslag).
    if not v_handmatig and exists (
      select 1 from public.wedstrijd_event e
      where e.wedstrijd_id = new.id and e.type = 'doelpunt_onbekend'
    ) then
      raise exception 'bevestigen kan niet zolang er een onbekend doelpunt staat';
    end if;

    -- Knockout: beide teams bekend en een winnaar (bij gelijke stand na strafschoppen).
    select f.type into v_type from public.fase f where f.id = new.fase_id;
    if v_type = 'knockout' then
      if new.thuis_team_id is null or new.uit_team_id is null then
        raise exception 'beide teams moeten bekend zijn voordat de wedstrijd bevestigd kan worden';
      end if;
      if coalesce(u.score_thuis, 0) = coalesce(u.score_uit, 0) and u.winnaar_na_strafschoppen_team_id is null then
        raise exception 'bij een gelijke stand in een knockout moet de winnaar na strafschoppen worden ingevuld';
      end if;
    end if;
  end if;

  return new;
end;
$$;
