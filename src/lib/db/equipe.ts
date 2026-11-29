import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Seance } from "@/lib/supabase/types";

// Ce que l'équipe pose sur une séance et que la cliente ne voit pas : les mots et la station
// proposés, la station validée. Depuis la migration 0011, ils vivent dans seances_equipe
// (lisible par l'équipe seule). Les anciennes colonnes de seances restent en place tant que
// la copie n'est pas vérifiée ; tant que la migration n'est pas appliquée, on lit et on écrit
// encore là, pour que le site marche avant comme après.

// Client navigateur, serveur ou service : les trois passent.
type Client = SupabaseClient;
export type ChampsEquipe = Pick<Seance, "mots_proposes" | "station_proposee" | "station_validee">;

// La table est-elle absente (migration 0011 pas encore appliquée) ?
const tableAbsente = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /could not find the table/i.test(e.message ?? ""));

// Remplace, sur chaque séance, les trois champs par ceux de seances_equipe.
export async function avecEquipe<T extends { id: string } & Partial<ChampsEquipe>>(supabase: Client, seances: T[]): Promise<T[]> {
  if (!seances.length) return seances;
  const { data, error } = await supabase
    .from("seances_equipe")
    .select("seance_id, mots_proposes, station_proposee, station_validee")
    .in("seance_id", seances.map((s) => s.id))
    .returns<(ChampsEquipe & { seance_id: string })[]>();
  if (error) {
    if (tableAbsente(error)) return seances;
    throw new Error(error.message);
  }
  const parId = new Map((data ?? []).map((e) => [e.seance_id, e]));
  return seances.map((s) => {
    const e = parId.get(s.id);
    return { ...s, mots_proposes: e?.mots_proposes ?? [], station_proposee: e?.station_proposee ?? null, station_validee: e?.station_validee ?? null };
  });
}

export async function avecEquipeUne<T extends { id: string } & Partial<ChampsEquipe>>(supabase: Client, seance: T | null): Promise<T | null> {
  return seance ? (await avecEquipe(supabase, [seance]))[0] : null;
}

// Écrit un ou plusieurs des trois champs d'une séance.
export async function ecrireEquipe(supabase: Client, seanceId: string, champs: Partial<ChampsEquipe>) {
  const { error } = await supabase.from("seances_equipe").upsert({ seance_id: seanceId, ...champs }, { onConflict: "seance_id" });
  if (!error) {
    // La station validée se voit aussi sur le chemin de la cliente (correction du 30 novembre) :
    // elle est recopiée dans seances.station_validee, que la cliente lit. La migration 0012 doit garder cette colonne.
    if ("station_validee" in champs) return supabase.from("seances").update({ station_validee: champs.station_validee }).eq("id", seanceId);
    return { error: null };
  }
  if (tableAbsente(error)) return supabase.from("seances").update(champs).eq("id", seanceId);
  return { error };
}
