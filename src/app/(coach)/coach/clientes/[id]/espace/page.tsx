import Link from "next/link";
import { notFound } from "next/navigation";
import { Deconnexion } from "@/components/Deconnexion";
import { CarteRessource } from "@/components/espace/CarteRessource";
import { Tableau } from "@/components/espace/Tableau";
import { exigerEquipe } from "@/lib/auth";
import { debutDuParcours } from "@/lib/chemin";
import { urlCouverture } from "@/lib/couvertures";
import { avantOuverture, jourEtMois, jourEtMoisCourt } from "@/lib/dates";
import { cartesRessources, entreesCarnet, mesNotesEmilien, meteoDuJour, monParcours, pratiquesPourProchaine } from "@/lib/db/cliente";
import { complementFiche } from "@/lib/db/coach";
import { mediaRessource, origineEntree } from "@/lib/ressources";
import { titrePropre } from "@/lib/textes";

export const metadata = { title: "Voir comme elle" };

// Son espace exactement tel qu'elle le voit, sans aucun outil (docs/REFONTE-PAR-SEANCE.md, 5.1, mise en page v2).
// Les réglages de couverture, d'intention et de chemin sont dans l'onglet « Elle » de la fiche.
// Les liens mènent aux pages de l'équipe ; rien ne s'écrit d'ici (humeur et carnet en lecture seule).
export default async function VoirCommeElle({ params }: PageProps<"/coach/clientes/[id]/espace">) {
  const moi = await exigerEquipe();
  const estCoach = moi.role === "coach";
  const { id } = await params;
  const parcours = await monParcours(id);
  const { profil, seances } = await complementFiche(id, parcours?.id ?? null);
  if (!profil || profil.role !== "cliente") notFound();
  const parNumero = [...seances].reverse();
  const [{ etats, meteo, traces, musiques }, { etat, enCours, precedentes }, carnet, cartes, notes] = await Promise.all([
    meteoDuJour(id),
    parcours ? pratiquesPourProchaine(parcours.id, id, parNumero) : Promise.resolve({ etat: null, enCours: null, precedentes: null }),
    entreesCarnet(id, 1),
    parcours ? cartesRessources(parcours.id, id) : Promise.resolve([]),
    mesNotesEmilien(id),
  ]);

  const transcriptPret = (s: (typeof seances)[number]) => Boolean(s.transcript_formate || s.transcript_pdf_path || s.transcript_segments?.length);
  const lienSeance = (seanceId: string) => (estCoach ? `/coach/clientes/${id}/seances/${seanceId}` : `/emilien/seances/${seanceId}`);
  const faites = parNumero.filter((s) => s.statut === "faite");
  const derniere = faites.at(-1);
  // La prochaine séance et le « point » : le même calcul que la zone pratiques (le jour de la séance, c'est encore elle).
  const prochaine = etat?.prochaine ?? null;
  const point = etat?.derniere && prochaine ? `entre la séance ${etat.derniere.numero} et la séance ${prochaine.numero}` : null;
  // Les mêmes règles que chez elle (src/app/(cliente)/espace/page.tsx).
  const avantPremiere = !etat || etat.etat === "avant_premiere";
  const memoire = avantPremiere ? [] : [...faites].reverse().filter((s) => s !== derniere || transcriptPret(s));
  const titrePratiques = `Mes pratiques pour la séance ${etat?.prochaine?.numero ?? (derniere?.numero ?? 0) + 1}`;
  const aRelire = etat?.derniere ? seances.find((s) => s.id === etat.derniere!.id) : undefined;
  const nomDe = (code: string) => etats.find((e) => e.code === code)?.libelle ?? "";
  const entree = carnet[0];
  const origine = entree ? origineEntree(entree) : null;

  return (
    <>
      <div className="papier papier-page flex min-h-[44px] items-center justify-between px-[22px] py-1 md:px-10">
        <Link href={`/coach/clientes/${id}`} className="t-action inline-flex min-h-[44px] items-center text-[14px] text-violet">
          ← Vue équipe
        </Link>
        <div className="flex items-center gap-4">
          <span className="font-italique text-[14px] italic text-violet">comme elle le voit</span>
          <Deconnexion className="text-violet/70" />
        </div>
      </div>

      <Tableau
        equipe
        prenom={profil.prenom}
        couverture={urlCouverture(parcours?.couverture_path ?? null)}
        chemin={{ debut: debutDuParcours(parcours?.date_debut, seances), stations: faites.map((s) => ({ id: s.id, nom: s.station_validee ?? s.mots_cles[0] ?? null })), graine: parcours?.id ?? id }}
        prochaine={{ date: prochaine?.date ?? null, point }}
        pratiques={
          avantPremiere
            ? null
            : {
                titre: titrePratiques,
                enCours: enCours
                  ? {
                      date: enCours.lettre.publiee_at && !avantOuverture(enCours.lettre.publiee_at) ? jourEtMois(enCours.lettre.publiee_at) : null,
                      exercices: enCours.exercices.map((e, i) => ({ id: e.id, titre: titrePropre(e.titre) || `Exercice ${i + 1}`, ecrit: enCours.ecrits.has(e.id), bonus: Boolean(e.bonus) })),
                      lien: `/coach/clientes/${id}/seances/${enCours.lettre.seance_id}/pratiques/apercu`,
                    }
                  : null,
                relire: aRelire && transcriptPret(aRelire) ? { numero: aRelire.numero, lien: lienSeance(aRelire.id) } : null,
                precedentes: precedentes ? { numero: precedentes.numero, lien: `/coach/clientes/${id}/seances/${precedentes.seanceId}/pratiques/apercu` } : null,
              }
        }
        seances={memoire.map((s) => ({ id: s.id, numero: s.numero, date: s.date, station: s.station_validee, mots: s.mots_cles, lien: transcriptPret(s) ? lienSeance(s.id) : null }))}
        notes={notes}
        meteo={{ etats, etatInitial: meteo?.etat_code ?? null, noteInitiale: meteo?.note ?? "", musiques, traces: traces.map((t) => `${nomDe(t.etat_code)} · ${jourEtMoisCourt(t.date)}`) }}
        carnet={entree ? { id: entree.id, date: entree.date, contenu: entree.contenu, origine: origine && { ...origine, href: `/coach/clientes/${id}/pratiques/${entree.lettre!.id}` } } : null}
        ressources={cartes.map(({ a, r, lien, statut }) => (
          <CarteRessource key={a.id} lectureSeule affectationId={a.id} type={r.type} titre={r.titre} auteur={r.auteur} mot={a.pourquoi} image={r.image_url} lien={lien} media={mediaRessource(r, lien)} statut={statut} />
        ))}
        liens={{ carnet: `/coach/clientes/${id}/carnet`, ressources: `/coach/clientes/${id}?onglet=elle` }}
      />
    </>
  );
}
