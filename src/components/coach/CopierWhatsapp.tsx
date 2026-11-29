"use client";

import { useState, useTransition } from "react";
import { noterPrevenue } from "@/lib/actions/suite";

// Étape 5 : le texte WhatsApp prêt à copier. Le clic ferme l'étape (aucun email ne part).
export function CopierWhatsapp({ texte, serieId, prenom }: { texte: string; serieId: string | null; prenom: string }) {
  const [copie, setCopie] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  return (
    <div className="flex flex-col gap-2.5">
      <p className="rounded-[6px] border border-carte-filet bg-carte px-3.5 py-3 text-[15px] leading-[1.5] text-encre">{texte}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          disabled={enCours}
          className="bouton-rouge disabled:opacity-50"
          onClick={() =>
            demarrer(async () => {
              setErreur(null);
              try {
                await navigator.clipboard.writeText(texte);
              } catch {
                setErreur("La copie n’a pas marché : sélectionne le texte et copie-le à la main.");
                return;
              }
              setCopie(true);
              if (!serieId) return;
              const r = await noterPrevenue(serieId);
              if (!r.ok) setErreur(r.message ?? "Ça n’a pas marché.");
            })
          }
        >
          {copie ? "Copié" : "Copier le texte"}
        </button>
        <span className="text-[14px] text-violet">Aucun email ne part : c’est toi qui préviens {prenom}.</span>
      </div>
      {erreur ? <p className="text-[14px] text-rouge">{erreur}</p> : null}
    </div>
  );
}
