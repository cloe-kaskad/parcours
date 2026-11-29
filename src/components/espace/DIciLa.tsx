"use client";

import { useCallback, useState } from "react";
import { FeuilleEcriture, MotDeCloe, NoteEcrite, type Exercice, type Feuille } from "./Pratiques";
import { TexteLettre } from "./TexteLettre";

// « D'ici là » (maquette refonte-1-accueil-cliente) : les exercices à faire, en cartes à déplier
// directement sur l'accueil. Texte de l'exercice, ce qu'elle a déjà écrit, zone pour écrire.
// Aucun compteur, aucun pourcentage, aucune case à cocher.
export function DIciLa({ serieId, motDeCloe, exercices, apercu = false }: { serieId: string; motDeCloe: string; exercices: Exercice[]; apercu?: boolean }) {
  const [ouvert, setOuvert] = useState<string | null>(exercices[0]?.id ?? null);
  const [feuille, setFeuille] = useState<Feuille | null>(null);
  const fermer = useCallback(() => setFeuille(null), []);
  const nonBonus = exercices.filter((e) => !e.bonus);
  const numero = (e: Exercice) => (e.bonus ? "+" : String(nonBonus.indexOf(e) + 1));

  return (
    <>
      {motDeCloe ? (
        <div className="carte-blanche rounded-[10px] px-4 py-4">
          <MotDeCloe texte={motDeCloe} />
        </div>
      ) : null}
      {exercices.map((e) => {
        const estOuvert = ouvert === e.id;
        const ecrire = () =>
          setFeuille(
            e.note
              ? { cle: `note-${e.note.id}`, surtitre: `Ta note · sous l’exercice ${numero(e)}`, titre: e.titre, pratiqueId: e.id, note: e.note, aAborder: e.note.aAborder }
              : { cle: `ex-${e.id}`, surtitre: `Ta note · sous l’exercice ${numero(e)}`, titre: e.titre, pratiqueId: e.id, aAborder: false },
          );
        return (
          <section key={e.id} id={`ex-${e.id}`} className="carte-blanche flex flex-col gap-3.5 rounded-[10px] px-4 pb-4 pt-4">
            <h3 className="m-0">
              <button type="button" aria-expanded={estOuvert} aria-controls={`corps-${e.id}`} onClick={() => setOuvert(estOuvert ? null : e.id)} className="flex w-full items-start gap-3 text-left">
                <span className="w-5 shrink-0 font-titre text-[26px] font-semibold leading-none text-violet">{numero(e)}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-titre text-[20px] font-semibold leading-[1.1] tracking-[-0.01em] text-encre">{e.bonus && !/^bonus/i.test(e.titre) ? `Bonus : ${e.titre}` : e.titre}</span>
                  {!estOuvert && e.description ? <span className="line-clamp-1 text-[14px] text-violet">{e.description}</span> : null}
                  {!estOuvert && e.note ? <span className="text-[14px] font-semibold text-rouge">tu as écrit</span> : null}
                </span>
                <span className="inline-flex min-h-[44px] shrink-0 items-start whitespace-nowrap pt-1 font-titre text-[14px] font-semibold text-violet">{estOuvert ? "Fermer ▴" : "Ouvrir ▾"}</span>
              </button>
            </h3>
            {estOuvert ? (
              <div id={`corps-${e.id}`} className="flex flex-col gap-3.5 motion-safe:animate-[apparition_.25s_ease-out]">
                <TexteLettre>{e.texte}</TexteLettre>
                {e.note ? <NoteEcrite note={e.note} modifier={ecrire} /> : null}
                {e.note ? null : (
                  <button type="button" onClick={ecrire} className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[6px] border border-dashed border-violet/35 bg-white px-4 py-3.5 text-left">
                    <span className="text-[16px] text-violet/75">Écrire ici</span>
                    <span className="font-titre text-[15px] font-semibold text-rouge">Écrire</span>
                  </button>
                )}
              </div>
            ) : null}
          </section>
        );
      })}
      {feuille ? <FeuilleEcriture key={feuille.cle} serieId={serieId} feuille={feuille} fermer={fermer} apercu={apercu} /> : null}
    </>
  );
}
