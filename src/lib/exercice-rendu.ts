// Le rendu d'un exercice ouvert côté cliente (maquettes B-v3-exercice-ouvert, 29 novembre 2026).
// Un greffon remark : il reconnaît des formes dans le texte écrit par Cloé et les habille,
// sans jamais retirer un mot (seulement la virgule ou les deux-points après un gras, et l'emoji 💡).
// Le texte en base ne change pas, l'éditeur non plus : c'est seulement le rendu.

type Noeud = { type: string; value?: string; children?: Noeud[]; ordered?: boolean | null; depth?: number; data?: { hName?: string; hProperties?: Record<string, unknown> } };

const bloc = (classe: string, children: Noeud[], balise = "div"): Noeud => ({ type: "bloc", data: { hName: balise, hProperties: { className: classe } }, children });
const habiller = (n: Noeud, classe: string): Noeud => ({ ...n, data: { ...n.data, hProperties: { ...n.data?.hProperties, className: classe } } });
const texte = (value: string): Noeud => ({ type: "text", value });

export const CLASSES = {
  paragraphe: "text-[17px] leading-[1.65] text-encre",
  libelle: "font-titre text-[12px] font-semibold uppercase tracking-[0.09em]",
  titre: "mt-3 font-titre text-[26px] font-semibold leading-[1.05] tracking-[-0.02em] text-violet",
};

const texteDe = (n: Noeud | undefined): string => (!n ? "" : n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(texteDe).join(""));
const aDesMots = (n: Noeud) => /[\p{L}\p{N}]/u.test(texteDe(n));
const AMPOULE = /^\s*💡️?\s*/u;
const QUESTION = /^\s*une question à garder/i;

// Majuscule au premier mot, en sautant les espaces et la ponctuation d'ouverture.
function majuscule(enfants: Noeud[]) {
  const premier = enfants.find((e) => e.type === "text" && e.value?.trim()) ?? enfants[0];
  if (!premier) return;
  if (premier.type !== "text") return majuscule(premier.children ?? []);
  premier.value = premier.value!.replace(/^(\s*[«"“(]?\s*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
}

// Retire en tête du reste la virgule ou les deux-points (et les espaces, sauts de ligne) qui suivaient le gras.
function sansPonctuationEnTete(enfants: Noeud[]) {
  while (enfants[0]?.type === "break") enfants.shift();
  const t = enfants[0];
  if (t?.type === "text") {
    t.value = t.value!.replace(/^[\s ]*[,:;]?[\s ]*/, "");
    if (!t.value) {
      enfants.shift();
      sansPonctuationEnTete(enfants);
    }
  }
}

// Retire en fin de gras la virgule ou les deux-points.
function sansPonctuationEnFin(enfants: Noeud[]) {
  const t = enfants.at(-1);
  if (t?.type === "text") t.value = t.value!.replace(/[\s ]*[,:;][\s ]*$/, "").replace(/[\s ]+$/, "");
}

const commenceParGras = (p: Noeud) => p.type === "paragraph" && p.children?.[0]?.type === "strong" && aDesMots(p.children[0]);

// Une ligne « **Mot :** texte » (les deux-points dans le gras ou juste après).
function ligneDefinie(item: Noeud) {
  const p = item.children?.[0];
  if (!p || !commenceParGras(p)) return false;
  const gras = texteDe(p.children![0]).trim();
  const apres = p.children![1];
  return /:$/.test(gras) || (apres?.type === "text" && /^[\s ]*:/.test(apres.value ?? ""));
}

function paragrapheEnTitre(p: Noeud): Noeud[] {
  const [gras, ...reste] = p.children!;
  const enfantsGras = [...(gras.children ?? [])];
  sansPonctuationEnFin(enfantsGras);
  const titre: Noeud = { type: "heading", depth: 3, children: enfantsGras, data: { hProperties: { className: CLASSES.titre } } };
  sansPonctuationEnTete(reste);
  if (!reste.length || !aDesMots({ type: "x", children: reste })) return [titre];
  majuscule(reste);
  return [titre, habiller({ type: "paragraph", children: reste }, CLASSES.paragraphe)];
}

function listeDefinie(liste: Noeud): Noeud {
  return bloc(
    "flex flex-col border-b border-violet/14",
    (liste.children ?? []).map((item) => {
      const [p, ...suite] = item.children!;
      const [gras, ...reste] = p.children!;
      const mot = [...(gras.children ?? [])];
      sansPonctuationEnFin(mot);
      sansPonctuationEnTete(reste);
      majuscule(reste);
      return bloc("flex flex-col gap-1 border-t border-violet/14 py-3.5 md:flex-row md:gap-4", [
        bloc("font-titre text-[18px] font-semibold leading-[1.2] text-violet md:w-[108px] md:shrink-0 md:pt-[3px]", mot, "span"),
        bloc("flex min-w-0 flex-col gap-2", [habiller({ type: "paragraph", children: reste }, CLASSES.paragraphe), ...suite]),
      ]);
    }),
  );
}

function listeSimple(liste: Noeud): Noeud {
  return {
    ...liste,
    data: { hProperties: { className: "flex list-none flex-col gap-3 rounded-[10px] bg-papier px-[18px] py-4" } },
    children: (liste.children ?? []).map((item) => ({
      ...item,
      data: { hProperties: { className: "flex items-start gap-3 before:mt-[11px] before:size-2 before:shrink-0 before:rounded-full before:border-[1.5px] before:border-violet before:bg-rose before:content-['']" } },
      children: [bloc("flex min-w-0 flex-1 flex-col gap-2 [&_p]:text-[17px] [&_p]:leading-[1.65]", item.children ?? [])],
    })),
  };
}

function carteAmpoule(p: Noeud): Noeud {
  const enfants = [...(p.children ?? [])];
  const t = enfants[0];
  if (t?.type === "text") t.value = t.value!.replace(AMPOULE, "");
  majuscule(enfants);
  return bloc("flex items-start gap-4 rounded-[12px] bg-rose px-5 pb-6 pt-5 md:gap-5 md:px-[30px] md:pb-7 md:pt-[26px]", [
    bloc("ampoule", [], "span"),
    habiller({ type: "paragraph", children: enfants }, "min-w-0 flex-1 text-[19px] leading-[1.6] text-violet-nuit"),
  ]);
}

function carteQuestion(p: Noeud): Noeud | null {
  const t = p.children?.[0];
  if (t?.type !== "text" || !t.value!.includes(":")) return null;
  const i = t.value!.indexOf(":");
  const libelle = t.value!.slice(0, i).trim();
  const reste = [texte(t.value!.slice(i + 1)), ...p.children!.slice(1)];
  sansPonctuationEnTete(reste);
  if (!aDesMots({ type: "x", children: reste })) return null;
  majuscule(reste);
  return bloc("flex flex-col gap-3 rounded-[12px] bg-violet px-[22px] pb-7 pt-6 md:px-[34px] md:pb-8 md:pt-[30px]", [
    bloc(`${CLASSES.libelle} text-rose`, [texte(libelle)], "p"),
    habiller({ type: "paragraph", children: reste }, "font-titre text-[28px] font-semibold leading-[1.1] tracking-[-0.02em] text-creme md:text-[34px]"),
  ]);
}

const estQuestion = (p: Noeud) => p.type === "paragraph" && QUESTION.test(texteDe(p));
const estAmpoule = (p: Noeud) => p.type === "paragraph" && AMPOULE.test(texteDe(p)) && aDesMots(p);
const paragrapheSimple = (p: Noeud) => p.type === "paragraph" && !commenceParGras(p) && !estAmpoule(p) && !estQuestion(p);

// « Pourquoi ça compte » : les paragraphes simples en tête d'une citation ; le premier en plus grand.
function pourquoi(paragraphes: Noeud[]): Noeud {
  return bloc("flex flex-col gap-3", [
    bloc(`${CLASSES.libelle} text-rouge`, [texte("Pourquoi ça compte")], "p"),
    ...paragraphes.map((p, i) => habiller(p, i === 0 ? "text-[19px] leading-[1.5] text-encre md:text-[21px]" : CLASSES.paragraphe)),
  ]);
}

function regle(blocs: Noeud[]): Noeud[] {
  const sortie: Noeud[] = [];
  let ampouleSuivante = false;
  for (const n of blocs) {
    if (n.type === "blockquote") {
      // Une citation sans mot : « > 💡 » laissé par Notion habille le paragraphe qui suit ; les autres ne s'affichent pas.
      if (!aDesMots(n)) {
        if (texteDe(n).includes("💡")) ampouleSuivante = true;
        continue;
      }
      const enfants = n.children ?? [];
      let i = 0;
      while (i < enfants.length && paragrapheSimple(enfants[i])) i++;
      if (i) {
        sortie.push(pourquoi(enfants.slice(0, i)));
        if (i < enfants.length) sortie.push(bloc("h-px bg-violet/18", []));
      }
      sortie.push(...regle(enfants.slice(i)));
      continue;
    }
    if (ampouleSuivante && n.type === "paragraph" && aDesMots(n)) {
      ampouleSuivante = false;
      sortie.push(carteAmpoule(n));
      continue;
    }
    ampouleSuivante = false;
    if (n.type === "paragraph") {
      if (estAmpoule(n)) sortie.push(carteAmpoule(n));
      else if (estQuestion(n)) sortie.push(carteQuestion(n) ?? habiller(n, CLASSES.paragraphe));
      else if (commenceParGras(n)) sortie.push(...paragrapheEnTitre(n));
      else sortie.push(habiller(n, CLASSES.paragraphe));
    } else if (n.type === "list" && !n.ordered) {
      sortie.push((n.children ?? []).every(ligneDefinie) ? listeDefinie(n) : listeSimple(n));
    } else sortie.push(n);
  }
  return sortie;
}

export function reglesExercice() {
  return (arbre: Noeud) => {
    arbre.children = regle(arbre.children ?? []);
  };
}
