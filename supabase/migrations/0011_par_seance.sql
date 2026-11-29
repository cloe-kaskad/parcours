-- 0011_par_seance.sql : refonte « tout s'accroche à une séance » (docs/REFONTE-PAR-SEANCE.md).
-- À coller en une fois dans Supabase > SQL Editor, APRÈS 0010. Tout passe, ou rien ne change.
--
-- Aucune donnée n'est effacée. Ce qui change :
--   1. l'étape 5 de la suite (« La prévenir ») est notée sur la série de pratiques ;
--   2. les mots et la station proposés, et la station validée, sont copiés dans une table
--      réservée à l'équipe (la cliente pouvait les lire dans public.seances) ;
--   3. les essais d'Émilien peuvent être rangés sous une séance ;
--   4. le chemin (étapes) n'est plus lisible par la cliente : les stations restent côté équipe.
--
-- Ce qui ne change pas, et suffit au modèle :
--   - pratiques_series.seance_id = la séance qui produit les pratiques (pour la séance suivante),
--     publiee_at = envoyées ;
--   - ressources_affectations.seance_id et publiee_at ;
--   - retours (équipe seule), envoye_at = retour fait ;
--   - seances_preparations (Cloé seule), sur la séance qu'elle prépare ;
--   - la date de la séance suivante = la date de la ligne seances numéro N+1.
--
-- Plus tard, dans une migration à part et avec l'accord de Cloé : vider les anciennes colonnes
-- seances.mots_proposes, station_proposee, station_validee (une fois la copie vérifiée), et
-- l'index « une seule série de pratiques par séance » (après le rattachement des envois).
begin;

-- ---------------------------------------------------------------------
-- 1. Étape 5 : la cliente a été prévenue (clic sur « Copier le texte »).
-- Pas d'email : la date du clic, rien d'autre.
-- ---------------------------------------------------------------------
alter table public.pratiques_series add column prevenue_at timestamptz;

-- ---------------------------------------------------------------------
-- 2. Ce que l'équipe pose sur une séance et que la cliente ne voit pas.
-- La Row Level Security filtre des lignes, pas des colonnes : dans public.seances,
-- une cliente pouvait lire les propositions de sa propre séance. Table à part,
-- Cloé et Émilien seulement. Les trois mots validés restent dans seances.mots_cles :
-- ceux-là, la cliente les voit.
-- ---------------------------------------------------------------------
create table public.seances_equipe (
  seance_id uuid primary key references public.seances (id) on delete cascade,
  mots_proposes text[] not null default '{}',
  station_proposee text,
  station_validee text,
  updated_at timestamptz not null default now()
);
create trigger seances_equipe_updated_at before update on public.seances_equipe
  for each row execute function public.set_updated_at();
alter table public.seances_equipe enable row level security;
create policy "seances equipe seule" on public.seances_equipe for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());
grant select, insert, update, delete on public.seances_equipe to authenticated;
grant all on public.seances_equipe to service_role;

-- Copie (les anciennes colonnes restent telles quelles pour l'instant).
insert into public.seances_equipe (seance_id, mots_proposes, station_proposee, station_validee)
select id, mots_proposes, station_proposee, station_validee
from public.seances
where cardinality(mots_proposes) > 0 or station_proposee is not null or station_validee is not null;

-- ---------------------------------------------------------------------
-- 3. Les essais d'Émilien (zone « mémoire ») se rangent sous une séance.
-- Rattachement fait ensuite par scripts/rattacher-seances.ts, après arbitrage.
-- ---------------------------------------------------------------------
alter table public.notes_emilien
  add column seance_id uuid references public.seances (id) on delete set null;
create index notes_emilien_seance_idx on public.notes_emilien (seance_id);

-- ---------------------------------------------------------------------
-- 4. Le chemin et ses stations : équipe seule (la cliente ne voit plus le chemin).
-- Les lignes restent ; seule la lecture par la cliente est retirée.
-- ---------------------------------------------------------------------
drop policy "etapes lecture" on public.etapes;
create policy "etapes lecture" on public.etapes for select to authenticated
  using (public.est_equipe());

commit;
