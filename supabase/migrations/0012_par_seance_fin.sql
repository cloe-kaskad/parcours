-- ---------------------------------------------------------------------
-- 0012 : refonte « tout s'accroche à une séance », fin (docs/REFONTE-PAR-SEANCE.md)
--
-- Prévue par 0011, à appliquer seulement avec l'accord de Cloé.
--
--   1. Les mots et la station PROPOSÉS ne restent que dans seances_equipe
--      (équipe seule). Aujourd'hui ils sont aussi dans seances, où une cliente
--      peut les lire par l'accès direct à la base (les droits filtrent des lignes,
--      pas des colonnes). On vide ces deux anciennes colonnes, seulement si la
--      copie équipe est identique : sinon la migration s'arrête et rien ne change.
--      Rien n'est perdu : tout est dans seances_equipe depuis 0011.
--   2. La station VALIDÉE reste dans seances : c'est elle que le chemin de la
--      cliente affiche (correction du 30 novembre). Elle n'est pas touchée.
--   3. Une seule série de pratiques par séance, pour les séries créées depuis
--      l'ouverture de la plateforme (8 novembre 2026). Les deux séries reprises
--      de Notion sur une même séance (décision du 29 novembre) restent telles quelles.
-- ---------------------------------------------------------------------
begin;

-- 1. Garde-fou : la copie équipe doit contenir exactement les mêmes propositions.
do $$
declare
  ecarts int;
begin
  select count(*) into ecarts
  from public.seances s
  left join public.seances_equipe e on e.seance_id = s.id
  where (cardinality(s.mots_proposes) > 0 or s.station_proposee is not null)
    and (e.seance_id is null
         or e.mots_proposes is distinct from s.mots_proposes
         or e.station_proposee is distinct from s.station_proposee);
  if ecarts > 0 then
    raise exception '0012 arrêtée : % séance(s) dont la copie équipe diffère. Rien n''a changé.', ecarts;
  end if;
end $$;

-- 2. Les propositions ne restent que côté équipe.
update public.seances
set mots_proposes = '{}', station_proposee = null
where cardinality(mots_proposes) > 0 or station_proposee is not null;

-- 3. Une seule série de pratiques par séance, depuis l'ouverture.
create unique index pratiques_series_une_par_seance
  on public.pratiques_series (seance_id)
  where seance_id is not null and created_at >= timestamptz '2026-11-08 00:00:00+01';

commit;
