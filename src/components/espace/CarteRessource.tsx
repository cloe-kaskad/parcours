import Image from "next/image";
import { libelleType, type Media } from "@/lib/ressources";
import type { RessourceSuivi, RessourceType } from "@/lib/supabase/types";
import { titrePropre } from "@/lib/textes";
import { Papier } from "./Papier";
import { SuiviRessource } from "./SuiviRessource";

export function CarteRessource({
  affectationId,
  type,
  titre,
  auteur,
  mot,
  image,
  lien,
  media = null,
  statut,
  pleine = false,
  lectureSeule = false,
  pied,
}: {
  affectationId: string;
  type: RessourceType;
  titre: string;
  auteur: string;
  mot: string;
  image: string | null;
  lien: string | null;
  // Un fichier déposé qui s'écoute ou se regarde dans la carte.
  media?: Media | null;
  statut: RessourceSuivi["statut"];
  pleine?: boolean;
  lectureSeule?: boolean;
  pied?: React.ReactNode;
}) {
  const nom = titrePropre(titre);
  return (
    <Papier className={`flex ${pleine ? "w-full" : "w-[250px] shrink-0 md:w-auto"} flex-col overflow-hidden`}>
      {image ? <Image src={image} alt="" width={250} height={130} unoptimized className={`w-full object-cover ${pleine ? "h-[150px]" : "h-[130px]"}`} /> : null}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="font-titre text-[14px] font-semibold uppercase tracking-[0.08em] text-rouge">{libelleType(type)}</p>
        <h3 className={`t-carte [overflow-wrap:anywhere] ${pleine ? "text-[20px]!" : ""}`}>
          {lien && !media ? (
            <a href={lien} target="_blank" rel="noreferrer">
              {nom}
            </a>
          ) : (
            nom
          )}
        </h3>
        {auteur ? <p className="text-[14px] text-encre/70">{auteur}</p> : null}
        {media ? (
          media.video ? (
            <video controls preload="metadata" playsInline src={media.src} className="mt-1 w-full rounded-[2px] bg-encre" />
          ) : (
            <audio controls preload="none" src={media.src} className="mt-1 w-full" />
          )
        ) : null}
        {mot ? <p className="pt-1 font-italique text-[14px] italic leading-[1.5] text-violet">{mot}</p> : null}
        <div className="mt-auto flex flex-col">
          <SuiviRessource affectationId={affectationId} statut={statut} lectureSeule={lectureSeule} />
          {pied}
        </div>
      </div>
    </Papier>
  );
}
