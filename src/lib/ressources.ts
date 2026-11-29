import type { RessourceType } from "@/lib/supabase/types";
import { titrePropre } from "@/lib/textes";

const LIBELLES: Record<RessourceType, string> = {
  podcast: "Podcast",
  video: "Vidéo",
  lecture: "Lecture",
  film: "Film",
  pdf: "Lecture",
  autre: "Ressource",
};

export const libelleType = (type: RessourceType) => LIBELLES[type];

// Les filtres de la médiathèque, dans l'ordre des maquettes.
export const ORDRE_FILTRES = ["Podcast", "Vidéo", "Lecture", "Film", "Ressource"];

// D'où vient une entrée de carnet : un exercice, ou la fin d'une lettre.
export function origineEntree(e: { exercice: string | null; lettre: { id: string; titre: string } | null }) {
  if (!e.lettre) return null;
  const lettre = titrePropre(e.lettre.titre);
  return { texte: e.exercice ? `sous « ${titrePropre(e.exercice)} », ${lettre}` : `dans « ${lettre} »`, href: `/espace/pratiques/${e.lettre.id}` };
}

// Un fichier déposé dans la bibliothèque qui s'écoute ou se regarde sur place.
// Une ressource de type « Vidéo » ouvre un lecteur vidéo, les autres un lecteur audio
// (un .mp4 peut ne contenir que du son, c'est le type choisi qui décide).
const EXTENSIONS_MEDIA = ["mp3", "m4a", "wav", "aac", "ogg", "webm", "mp4"];

export type Media = { src: string; video: boolean };

export function mediaRessource(r: { type: RessourceType; url: string | null; fichier_path: string | null }, lien: string | null): Media | null {
  if (r.url || !r.fichier_path || !lien) return null;
  const extension = r.fichier_path.split(".").pop()?.toLowerCase() ?? "";
  if (!EXTENSIONS_MEDIA.includes(extension)) return null;
  return { src: lien, video: r.type === "video" };
}
