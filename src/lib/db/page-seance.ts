import "server-only";
import { chargerSeanceCoach } from "@/lib/db/coach";
import { ecritsAvant, entreeSuite, suiteDeSeance } from "@/lib/suite";
import { createClient } from "@/lib/supabase/server";
import type { JournalEntree, PratiquesSerie, Seance } from "@/lib/supabase/types";

// La page d'une séance côté Cloé (docs/REFONTE-PAR-SEANCE.md, 5.2) : la séance, sa suite, la séance suivante,
// et « Avant cette séance » (ma préparation, ce qu'elle avait écrit).
export async function chargerPageSeance(seanceId: string, maintenant: Date) {
  const base = await chargerSeanceCoach(seanceId);
  if (!base) return null;
  const { seance, cliente, parcours } = base;
  const supabase = await createClient();
  const [{ data: seances }, { data: series }, { data: journal }, { data: preparation }] = await Promise.all([
    supabase.from("seances").select("id, numero, date, statut, audio_path, transcript_statut, transcript_formate, transcript_pdf_path, transcript_segments, mots_cles").eq("parcours_id", parcours.id).order("numero").returns<Seance[]>(),
    supabase.from("pratiques_series").select("id, seance_id").eq("parcours_id", parcours.id).returns<Pick<PratiquesSerie, "id" | "seance_id">[]>(),
    supabase.from("journal").select("*").eq("cliente_id", cliente.id).order("created_at").returns<JournalEntree[]>(),
    supabase.from("seances_preparations").select("contenu, updated_at").eq("seance_id", seanceId).maybeSingle<{ contenu: string; updated_at: string }>(),
  ]);
  const toutes = seances ?? [];
  const envoyee = base.lettres.find((l) => l.publiee_at) ?? null;
  const brouillon = base.lettres.find((l) => !l.publiee_at) ?? null;
  const serie = envoyee ?? brouillon;
  const retourEnvoye = base.retours.find((r) => r.envoye_at)?.envoye_at ?? null;
  const suite = suiteDeSeance(entreeSuite(seance, toutes, retourEnvoye, serie), maintenant);
  const suivante = toutes.find((s) => s.numero === seance.numero + 1) ?? null;
  const ecrits = ecritsAvant(seance.numero, toutes, series ?? [], journal ?? []);
  return { ...base, suite, envoyee, brouillon, suivante, ecrits, preparation: preparation ?? null };
}
