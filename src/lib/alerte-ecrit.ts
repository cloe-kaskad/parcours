import "server-only";
import { ClienteAEcrit } from "@/emails/ClienteAEcrit";
import { envoyerUneFois } from "@/lib/emails";
import { createServiceClient } from "@/lib/supabase/service";

const UN_JOUR = 24 * 3_600_000;

// Prévient Cloé qu'une cliente a écrit. Un email par salve : si un email de moins de 24 h attend encore
// que Cloé ouvre la fiche, on n'en renvoie pas. Dès qu'elle l'a ouverte, un nouveau texte la prévient à nouveau.
// Ne lève jamais d'erreur : ce que la cliente écrit est gardé quoi qu'il arrive.
export async function prevenirCloe(entree: { id: string; clienteId: string; prenom: string; vocal?: boolean }) {
  try {
    const service = createServiceClient();
    const type = `cliente_a_ecrit:${entree.clienteId}`;
    const { data: dernier } = await service
      .from("emails_envoyes")
      .select("envoye_at")
      .like("type", `${type}:%`)
      .gte("envoye_at", new Date(Date.now() - UN_JOUR).toISOString())
      .order("envoye_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ envoye_at: string }>();
    if (dernier) {
      const { count } = await service
        .from("journal")
        .select("id", { count: "exact", head: true })
        .eq("cliente_id", entree.clienteId)
        .is("vu_par_coach_at", null)
        .lte("created_at", dernier.envoye_at);
      if (count) return;
    }
    const { data: coach } = await service.from("profiles").select("email").eq("role", "coach").eq("actif", true).limit(1).maybeSingle<{ email: string }>();
    if (!coach) return;
    const vocal = Boolean(entree.vocal);
    await envoyerUneFois({
      type: `${type}:${entree.id}`,
      destinataire: coach.email,
      seanceId: null,
      sujet: `${entree.prenom} ${vocal ? "a laissé un vocal" : "a écrit"} sur la plateforme`,
      corps: ClienteAEcrit({ prenom: entree.prenom, clienteId: entree.clienteId, vocal }),
    });
  } catch (e) {
    console.error("Email « elle a écrit »", e instanceof Error ? e.message : e);
  }
}
