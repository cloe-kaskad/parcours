import { redirect } from "next/navigation";
import { LigneSeance, PageCoach } from "@/components/coach/base";
import { Barre } from "@/components/coach/Entete";
import { exigerEquipe } from "@/lib/auth";
import { chargerALire } from "@/lib/db/coach";

export const metadata = { title: "Séances à lire" };

const jourLong = (jour: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date(`${jour}T12:00:00Z`));

const NOMBRES = ["", "Une", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf", "Dix"];

function dureeTexte(sec: number | null) {
  if (!sec) return null;
  const min = Math.round(sec / 60);
  return min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}` : `${min} min`;
}

export default async function ALire() {
  const profil = await exigerEquipe();
  if (profil.role === "coach") redirect("/coach");
  const { aLire, traitees } = await chargerALire(profil.id);
  const n = aLire.length;
  return (
    <PageCoach>
      <Barre />
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-[22px]">
        <div className="flex flex-col gap-2 pt-8">
          <h1 className="t-page text-violet">Bonjour {profil.prenom}</h1>
          <p className="font-italique text-[15px] italic text-violet">{n === 0 ? "Rien ne t’attend pour l’instant." : `${NOMBRES[n] ?? n} séance${n > 1 ? "s" : ""} t’attend${n > 1 ? "ent" : ""}. La plus ancienne d’abord.`}</p>
        </div>
        {n ? (
          <section className="flex flex-col pt-[30px]">
            <h2 className="pb-2.5 font-titre text-[22px] font-semibold tracking-[-0.02em] text-violet">Séances à lire</h2>
            {aLire.map((l) => (
              <LigneSeance
                key={l.seance.id}
                href={`/emilien/seances/${l.seance.id}`}
                date={l.seance.date}
                retardee={l.retard}
                prenom={l.prenom}
                numero={l.seance.numero}
                libelle={[l.echeance ? `${l.retard ? "en retard · retour attendu le" : "ton retour avant le"} ${jourLong(l.echeance)}` : null, dureeTexte(l.seance.audio_duree_sec) && `audio ${dureeTexte(l.seance.audio_duree_sec)}`].filter(Boolean).join(" · ")}
                droite={<span className="t-action shrink-0 text-[14px] text-violet">Lire et écouter →</span>}
              />
            ))}
          </section>
        ) : null}
        {traitees.length ? (
          <details className="group flex flex-col pt-10">
            <summary className="flex min-h-[44px] cursor-pointer items-baseline justify-between pb-2.5">
              <span className="font-titre text-[22px] font-semibold tracking-[-0.02em]">Déjà traitées</span>
              <span className="font-italique text-[14px] italic text-violet group-open:hidden">replié · {traitees.length} séances</span>
            </summary>
            {traitees.map((l) => (
              <LigneSeance key={l.seance.id} href={`/emilien/seances/${l.seance.id}`} date={l.seance.date} prenom={l.prenom} numero={l.seance.numero} libelle={l.envoye ? "retour envoyé · modifiable" : "reprise de Notion"} droite={null} />
            ))}
          </details>
        ) : null}
        <div className="mt-auto flex flex-col gap-3 pb-14 pt-10">
          <p className="text-[14px] text-violet/70">Les fiches clientes sont accessibles en lecture.</p>
        </div>
      </div>
    </PageCoach>
  );
}
