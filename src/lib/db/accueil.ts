import "server-only";
import { cartesRessources, mesSeances, monParcours } from "@/lib/db/cliente";
import { preparerPratiques } from "@/lib/pratiques-page";
import { etatCliente, type EtatCliente } from "@/lib/suite";
import { createClient } from "@/lib/supabase/server";

// L'accueil de la cliente (docs/REFONTE-PAR-SEANCE.md, section 5.1), pour elle et pour « Voir comme elle ».
// L'état vient de etatCliente : aucune règle n'est refaite ici.
export async function chargerAccueil(clienteId: string, maintenant: Date) {
  const parcours = await monParcours(clienteId);
  const seances = parcours ? await mesSeances(parcours.id) : [];
  const supabase = await createClient();
  const { data: series } = parcours
    ? await supabase.from("pratiques_series").select("id, seance_id, publiee_at").eq("parcours_id", parcours.id).returns<{ id: string; seance_id: string | null; publiee_at: string | null }[]>()
    : { data: [] };
  const etat: EtatCliente = etatCliente(seances, series ?? [], maintenant);
  const derniere = etat.derniere ? seances.find((s) => s.id === etat.derniere!.id)! : null;

  const [pratiques, cartes] = await Promise.all([
    etat.pratiquesAFaire ? preparerPratiques(etat.pratiquesAFaire.id, clienteId) : Promise.resolve(null),
    parcours && derniere ? cartesRessources(parcours.id, clienteId) : Promise.resolve([]),
  ]);

  // Les ressources envoyées avec les pratiques de la dernière séance (une ressource ajoutée après l'envoi y est aussi).
  const ressources = derniere ? cartes.filter((c) => c.a.seance_id === derniere.id) : [];
  const transcriptPret = Boolean(derniere && (derniere.transcript_statut === "pret" || derniere.transcript_formate || derniere.transcript_pdf_path || derniere.transcript_segments));
  // Mes séances : les séances vécues, de la plus récente à la plus ancienne.
  const vecues = etat.derniere ? seances.filter((s) => s.statut !== "annulee" && s.numero <= etat.derniere!.numero).reverse() : [];

  return { parcours, etat, pratiques, ressources, transcriptPret, vecues };
}

export type DonneesAccueil = Awaited<ReturnType<typeof chargerAccueil>>;
