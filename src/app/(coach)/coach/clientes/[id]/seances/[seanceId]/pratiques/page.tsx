import Link from "next/link";
import { notFound } from "next/navigation";
import { Colonne, PageCoach } from "@/components/coach/base";
import { Barre } from "@/components/coach/Entete";
import { TexteLettre } from "@/components/espace/TexteLettre";
import { EditeurLettre } from "@/components/coach/EditeurLettre";
import { Confirmer, FormAction } from "@/components/coach/interactifs";
import { texteWhatsapp } from "@/components/coach/Suite";
import { ajouterRessourceSeance, retirerPartage } from "@/lib/actions/ressources";
import { exigerEquipe } from "@/lib/auth";
import { avantOuverture, jourEtMois } from "@/lib/dates";
import { chargerLettreCoach, clienteDuParcours, epinglesDe, serieDeSeance, texteSeance } from "@/lib/db/coach";
import { creerLettre, retirerLettre } from "@/lib/actions/lettres";
import { libelleType } from "@/lib/ressources";
import { entreeSuite, suiteDeSeance } from "@/lib/suite";
import { createClient } from "@/lib/supabase/server";
import type { PratiquesSerie, Ressource, RessourceAffectation, Seance } from "@/lib/supabase/types";
import { lireLettre } from "@/lib/lettre";
import { titrePropre } from "@/lib/textes";

export const metadata = { title: "Écrire les pratiques" };

async function PasEncore({ clienteId, seanceId, estCoach }: { clienteId: string; seanceId: string; estCoach: boolean }) {
  const { data: seance } = await (await createClient()).from("seances").select("numero, parcours_id").eq("id", seanceId).maybeSingle<{ numero: number; parcours_id: string }>();
  const qui = seance ? await clienteDuParcours(seance.parcours_id) : null;
  if (!seance || !qui || qui.cliente.id !== clienteId) notFound();
  return (
    <PageCoach>
      <Barre retour={{ href: `/coach/clientes/${clienteId}/seances/${seanceId}`, libelle: `Séance ${seance.numero}` }} cliente={qui.cliente.prenom} />
      <Colonne className="gap-4 pb-16 pt-7">
        <p className="surtitre m-0 text-violet">Étape 4 · pratiques pour la séance {seance.numero + 1}</p>
        <p className="m-0 text-[16px] text-encre">Rien d’écrit pour l’instant.</p>
        {estCoach ? (
          <form action={creerLettre}>
            <input type="hidden" name="parcours_id" value={seance.parcours_id} />
            <input type="hidden" name="cliente_id" value={clienteId} />
            <input type="hidden" name="seance_id" value={seanceId} />
            <button type="submit" className="bouton-rouge">
              Écrire les pratiques
            </button>
          </form>
        ) : null}
      </Colonne>
    </PageCoach>
  );
}

const jourLong = (jour: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date(`${jour}T12:00:00Z`));

// Étape 4 de la suite (docs/REFONTE-PAR-SEANCE.md, sections 4 et 6) : les exercices et les ressources
// dans le même écran, un seul envoi, l'échéance affichée ; sur ordinateur, le retour d'Émilien à côté.
// Après l'envoi : l'étape 5, le texte WhatsApp à copier.
export default async function PageEditeur({ params }: PageProps<"/coach/clientes/[id]/seances/[seanceId]/pratiques">) {
  const profil = await exigerEquipe();
  const { id, seanceId } = await params;
  const lettreId = await serieDeSeance(seanceId);
  // Rien d'écrit encore pour cette séance : le premier geste ouvre le brouillon.
  if (!lettreId) return <PasEncore clienteId={id} seanceId={seanceId} estCoach={profil.role === "coach"} />;
  const d = await chargerLettreCoach(lettreId);
  if (!d || d.cliente.id !== id) notFound();
  const { lettre, cliente, seance, retours, carnet } = d;
  const date = (x: string | null) => (x && !avantOuverture(x) ? jourEtMois(x) : null);
  const texte = seance ? texteSeance(seance) : "";
  const supabase = await createClient();
  const [epingles, { data: exercices }, { data: toutes }, { data: affectations }, { data: bibliotheque }, { data: autres }] = await Promise.all([
    epinglesDe(lettre.parcours_id),
    supabase.from("pratiques").select("slug, accroche").eq("serie_id", lettre.id).returns<{ slug: string | null; accroche: string }[]>(),
    supabase.from("seances").select("*").eq("parcours_id", lettre.parcours_id).returns<Seance[]>(),
    lettre.seance_id ? supabase.from("ressources_affectations").select("*, ressources(*)").eq("parcours_id", lettre.parcours_id).eq("seance_id", lettre.seance_id).returns<(RessourceAffectation & { ressources: Ressource | null })[]>() : Promise.resolve({ data: [] as (RessourceAffectation & { ressources: Ressource | null })[] }),
    supabase.from("ressources").select("id, titre").eq("en_attente", false).order("titre").returns<{ id: string; titre: string }[]>(),
    supabase.from("pratiques_series").select("id, titre, intro, contenu, seance_id, publiee_at, created_at").eq("parcours_id", lettre.parcours_id).neq("id", lettre.id).returns<Pick<PratiquesSerie, "id" | "titre" | "intro" | "contenu" | "seance_id" | "publiee_at" | "created_at">[]>(),
  ]);
  // « Reprendre un exercice » : les exercices de ses autres séries, la plus récente d'abord.
  const numeroDe = new Map((toutes ?? []).map((s) => [s.id, s.numero]));
  const anciens = (autres ?? [])
    .map((x) => ({ x, numero: x.seance_id ? (numeroDe.get(x.seance_id) ?? null) : null }))
    .sort((a, b) => (b.numero ?? -1) - (a.numero ?? -1) || b.x.created_at.localeCompare(a.x.created_at))
    .map(({ x, numero }) => ({
      id: x.id,
      libelle: [numero !== null ? `Séance ${numero}` : null, titrePropre(x.titre), x.publiee_at ? null : "brouillon"].filter(Boolean).join(" · "),
      exercices: lireLettre(x.contenu || x.intro).chapitres.map((c) => ({ titre: c.titre, texte: c.texte.replace(/(?:\n\s*(?:[-*_]\s*){3,})+\s*$/, "").trim() })),
    }))
    .filter((a) => a.exercices.length);
  const accroches = Object.fromEntries((exercices ?? []).filter((e) => e.slug).map((e) => [e.slug!, e.accroche]));

  // L'échéance vient de la suite, comme partout.
  const retourEnvoye = retours.find((r) => r.envoye_at)?.envoye_at ?? null;
  const suite = seance ? suiteDeSeance(entreeSuite(seance, toutes ?? [], retourEnvoye, lettre), new Date()) : null;
  const etape4 = suite?.etapes.find((e) => e.cle === "pratiques") ?? null;
  const echeance = suite?.echeances.pratiques ? { texte: `à envoyer avant le ${jourLong(suite.echeances.pratiques)}`, retard: etape4?.etat === "en_retard" } : null;
  const numeroPour = (seance?.numero ?? 0) + 1;

  const retourTexte = retours.map((r) => r.contenu).join("\n\n");
  const sourceEmilien = {
    libelle: "Émilien",
    titre: retours[0] ? ["Son retour", date(retours[0].created_at)].filter(Boolean).join(" · ") : "Pas encore de retour",
    texte: retourTexte || "Rien pour l’instant.",
  };
  const sources = [
    // Le retour d'Émilien d'abord, quand il est là : il se lit à côté de l'écriture.
    ...(retourTexte ? [sourceEmilien] : []),
    {
      libelle: "Transcript",
      titre: seance ? [`Séance ${seance.numero}`, date(seance.date)].filter(Boolean).join(" · ") : "Pas encore de séance",
      texte: texte || (seance?.transcript_pdf_path ? "Le texte de cette séance est dans son PDF, sur la page de la séance." : "Pas de texte pour cette séance."),
    },
    ...(retourTexte ? [] : [sourceEmilien]),
    {
      libelle: "Carnet",
      titre: `Le carnet de ${cliente.prenom}`,
      texte: carnet.map((e) => `${e.pour_prochaine_seance ? "À aborder. " : ""}${e.contenu}`).join("\n\n") || "Rien pour l’instant.",
    },
    ...(epingles.length
      ? [{ libelle: "Épinglé", titre: `${epingles.length} phrase${epingles.length > 1 ? "s" : ""} épinglée${epingles.length > 1 ? "s" : ""}`, texte: epingles.map((e) => `« ${e.texte} »`).join("\n\n") }]
      : []),
  ];

  if (profil.role === "relecteur") {
    return (
      <PageCoach>
        <Barre retour={{ href: `/coach/clientes/${id}`, libelle: cliente.prenom }} cliente={cliente.prenom} />
        <Colonne className="gap-6 pb-16 pt-7">
          <h1 className="t-page text-violet">{titrePropre(lettre.titre)}</h1>
          <Link href={`/coach/clientes/${id}/seances/${seanceId}/pratiques/apercu`} className="pilule min-h-[44px] self-start">
            Voir comme {cliente.prenom} les voit
          </Link>
          <TexteLettre>{lettre.contenu || lettre.intro}</TexteLettre>
        </Colonne>
      </PageCoach>
    );
  }

  // Les ressources de cette séance : elles partent avec les pratiques, en un seul envoi.
  const dejaLa = new Set((affectations ?? []).map((a) => a.ressource_id));
  const ressources = (
    <section className="flex flex-col gap-3 border-t border-violet/20 pt-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="m-0 font-titre text-[22px] font-semibold tracking-[-0.02em] text-violet">Ressources</h2>
        <p className="m-0 text-[14px] text-violet/80">{lettre.publiee_at ? "Une ressource ajoutée maintenant est visible tout de suite, sans nouvelle notification." : "Elles partent avec les pratiques, en un seul envoi."}</p>
      </div>
      {(affectations ?? []).map((a) =>
        a.ressources ? (
          <div key={a.id} className="carte-blanche flex items-center gap-3 rounded-[10px] px-3.5 py-2.5">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-titre text-[12px] font-semibold uppercase tracking-[0.09em] text-rouge">{libelleType(a.ressources.type)}</span>
              <span className="font-titre text-[17px] font-semibold leading-[1.15] [overflow-wrap:anywhere]">{titrePropre(a.ressources.titre)}</span>
              {a.pourquoi ? <span className="text-[14px] text-violet">{a.pourquoi}</span> : null}
            </span>
            <Confirmer action={retirerPartage} libelle="retirer" question="Tu confirmes ?" valeurs={{ id: a.id }} />
          </div>
        ) : null,
      )}
      <FormAction action={ajouterRessourceSeance} bouton="Ajouter">
        <input type="hidden" name="serie_id" value={lettre.id} />
        <label className="etiquette">
          dans la bibliothèque
          <select name="ressource_id" className="champ">
            {(bibliotheque ?? []).filter((r) => !dejaLa.has(r.id)).map((r) => (
              <option key={r.id} value={r.id}>
                {titrePropre(r.titre)}
              </option>
            ))}
          </select>
        </label>
        <label className="etiquette">
          ton mot, pourquoi pour elle
          <textarea name="pourquoi" className="champ-zone min-h-[80px]" />
        </label>
      </FormAction>
    </section>
  );

  return (
    <PageCoach>
      <Barre retour={seance ? { href: `/coach/clientes/${id}/seances/${seance.id}`, libelle: `Séance ${seance.numero}` } : { href: `/coach/clientes/${id}`, libelle: cliente.prenom }} cliente={cliente.prenom} />
      <EditeurLettre
        id={lettre.id}
        prenom={cliente.prenom}
        titreInitial={titrePropre(lettre.titre)}
        contenuInitial={lettre.contenu || lettre.intro}
        dejaEnvoyee={Boolean(lettre.publiee_at)}
        sources={sources}
        accroches={accroches}
        anciens={anciens}
        apercu={`/coach/clientes/${id}/seances/${seanceId}/pratiques/apercu`}
        surtitre={`Étape 4 · pratiques pour la séance ${numeroPour}`}
        echeance={echeance}
        sansRetour={!retourEnvoye}
        ressources={ressources}
        apres={{
          whatsapp: texteWhatsapp(cliente.prenom, suite?.dateSuivante.date ?? null),
          voirCommeElle: `/coach/clientes/${id}/espace`,
          fiche: `/coach/clientes/${id}`,
          nombreRessources: (affectations ?? []).length,
        }}
      />
      {/* Retirer des pratiques déjà envoyées : avant, dans « Voir comme elle », qui ne montre plus que son espace. */}
      {lettre.publiee_at ? (
        <Colonne className="pb-16">
          <div className="flex flex-wrap items-center gap-x-3 border-t border-[var(--filet-papier)] pt-4 text-[14px] text-violet">
            <span>Envoyées{avantOuverture(lettre.publiee_at) ? "" : ` le ${jourEtMois(lettre.publiee_at)}`}.</span>
            <Confirmer action={retirerLettre} libelle="retirer de son espace" question={`Elles disparaissent de l’espace de ${cliente.prenom}. Tu confirmes ?`} valeurs={{ id: lettre.id }} />
          </div>
        </Colonne>
      ) : null}
    </PageCoach>
  );
}
