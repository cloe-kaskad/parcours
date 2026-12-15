"use client";

import { useOptimistic, useState, useTransition } from "react";
import { changerSuiviRessource } from "@/lib/actions/cliente";
import { avecReseau } from "@/lib/reseau";

const ETATS = [
  ["a_voir", "à découvrir"],
  ["commence", "commencé"],
  ["termine", "terminé"],
] as const;

type Statut = (typeof ETATS)[number][0];

export function SuiviRessource({ affectationId, statut, lectureSeule = false }: { affectationId: string; statut: Statut; lectureSeule?: boolean }) {
  const [valeur, changer] = useOptimistic<Statut>(statut);
  const [, demarrer] = useTransition();
  // Un choix qui n'a pas pu s'enregistrer revient en arrière : on le dit, sinon elle croit l'avoir noté.
  const [erreur, setErreur] = useState("");
  return (
    <>
      <div className="suivi mt-2 self-start">
        {ETATS.map(([code, libelle]) => (
          <button
            key={code}
            type="button"
            aria-pressed={valeur === code}
            disabled={lectureSeule}
            onClick={() =>
              demarrer(async () => {
                changer(code);
                const r = await avecReseau(() => changerSuiviRessource(affectationId, code));
                const garde = r.ok && r.valeur.ok;
                demarrer(() => setErreur(garde ? "" : "Ton choix n’a pas été enregistré. Réessaie dans un instant."));
              })
            }
          >
            {libelle}
          </button>
        ))}
      </div>
      {erreur ? (
        <p role="alert" className="m-0 pt-2 text-[14px] text-rouge">
          {erreur}
        </p>
      ) : null}
    </>
  );
}
