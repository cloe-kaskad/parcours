import { CarteRessource } from "@/components/espace/CarteRessource";
import { InvitationInstallation } from "@/components/espace/InvitationInstallation";
import { Pied } from "@/components/espace/Pied";
import { Tableau } from "@/components/espace/Tableau";
import { exigerCliente } from "@/lib/auth";
import { debutDuParcours } from "@/lib/chemin";
import { urlCouverture } from "@/lib/couvertures";
import { avantOuverture, jourEtMois, jourEtMoisCourt } from "@/lib/dates";
import { cartesRessources, entreesCarnet, mesNotesEmilien, mesSeances, meteoDuJour, monParcours, pratiquesPourProchaine } from "@/lib/db/cliente";
import { mediaRessource, origineEntree } from "@/lib/ressources";
import type { Seance } from "@/lib/supabase/types";
import { titrePropre } from "@/lib/textes";

export const metadata = { title: "Ton espace" };

const nomStation = (s: Seance) => s.station_validee ?? s.mots_cles[0] ?? null;
const transcriptPret = (s: Seance) => Boolean(s.transcript_formate || s.transcript_pdf_path || s.transcript_segments?.length);

export default async function MonEspace() {
  const profil = await exigerCliente();
  const parcours = await monParcours(profil.id);
  const seances = parcours ? await mesSeances(parcours.id) : [];
  const [{ etats, meteo, traces, musiques }, { etat, enCours, precedentes }, carnet, cartes, notes] = await Promise.all([
    meteoDuJour(profil.id),
    parcours ? pratiquesPourProchaine(parcours.id, profil.id, seances) : Promise.resolve({ etat: null, enCours: null, precedentes: null }),
    entreesCarnet(profil.id, 1),
    parcours ? cartesRessources(parcours.id, profil.id) : Promise.resolve([]),
    mesNotesEmilien(profil.id),
  ]);

  const faites = seances.filter((s) => s.statut === "faite");
  const derniere = faites.at(-1);
  // La prochaine séance et le « point » : le même calcul que la zone pratiques (le jour de la séance, c'est encore elle).
  const prochaine = etat?.prochaine ?? null;
  const point = etat?.derniere && prochaine ? `entre la séance ${etat.derniere.numero} et la séance ${prochaine.numero}` : null;
  // Mémoire (« tes séances ») : toutes les séances passées, la plus récente en tête ; la dernière dès que son transcript est prêt.
  // Avant la séance 1 : ni zone pratiques, ni mémoire.
  const avantPremiere = !etat || etat.etat === "avant_premiere";
  const memoire = avantPremiere ? [] : [...faites].reverse().filter((s) => s !== derniere || transcriptPret(s));
  const titrePratiques = `Mes pratiques pour la séance ${etat?.prochaine?.numero ?? (derniere?.numero ?? 0) + 1}`;
  const seanceARelire = etat?.derniere ? seances.find((s) => s.id === etat.derniere!.id) : undefined;
  const nomDe = (code: string) => etats.find((e) => e.code === code)?.libelle ?? "";
  const entree = carnet[0];

  return (
    <>
      <Tableau
        prenom={profil.prenom}
        couverture={urlCouverture(parcours?.couverture_path ?? null)}
        chemin={{ debut: debutDuParcours(parcours?.date_debut, seances), stations: faites.map((s) => ({ id: s.id, nom: nomStation(s) })), graine: parcours?.id ?? profil.id }}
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
                      lien: `/espace/pratiques/${enCours.lettre.id}`,
                    }
                  : null,
                relire: seanceARelire && transcriptPret(seanceARelire) ? { numero: seanceARelire.numero, lien: `/espace/seance/${seanceARelire.id}` } : null,
                precedentes: precedentes ? { numero: precedentes.numero, lien: `/espace/pratiques/${precedentes.serieId}` } : null,
              }
        }
        seances={memoire.map((s) => ({ id: s.id, numero: s.numero, date: s.date, station: s.station_validee, mots: s.mots_cles, lien: transcriptPret(s) ? `/espace/seance/${s.id}` : null }))}
        notes={notes}
        meteo={{ etats, etatInitial: meteo?.etat_code ?? null, noteInitiale: meteo?.note ?? "", musiques, traces: traces.map((t) => `${nomDe(t.etat_code)} · ${jourEtMoisCourt(t.date)}`) }}
        carnet={entree ? { id: entree.id, date: entree.date, contenu: entree.contenu, origine: origineEntree(entree) } : null}
        ressources={cartes.map(({ a, r, lien, statut }) => (
          <CarteRessource key={a.id} affectationId={a.id} type={r.type} titre={r.titre} auteur={r.auteur} mot={a.pourquoi} image={r.image_url} lien={lien} media={mediaRessource(r, lien)} statut={statut} />
        ))}
        liens={{ carnet: "/espace/carnet", ressources: "/espace/ressources" }}
      />
      <InvitationInstallation />
      <Pied />
    </>
  );
}
