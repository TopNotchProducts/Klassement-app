-- ============================================================================
-- Fase 3 — wedstrijdstatus 'concept': een gegenereerd programma is eerst concept;
-- de beheerder schuift en publiceert daarna (concept → gepland).
-- Eigen migratie: een nieuwe enumwaarde is pas na de commit bruikbaar.
-- Concept-wedstrijden zijn voor scheidsrechters niet te wijzigen (de trigger staat
-- alleen gepland/bezig/bevestigd toe) en worden op de publieke pagina's niet getoond.
-- ============================================================================

alter type public.wedstrijd_status add value if not exists 'concept' before 'gepland';
