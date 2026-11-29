/*
 * Refonte « tout s'accroche à une séance » (docs/REFONTE-PAR-SEANCE.md, section 2, point 4).
 * Rattache chaque série de pratiques et chaque ressource à la séance qui l'a produite.
 * Rien n'est effacé : seul seance_id change, et seulement sur les lignes listées.
 *
 * Règles, dans cet ordre :
 *   1. Série dont le titre dit « pour la séance N » : produite par la séance N-1.
 *   2. Série nommée par un mois (« Pratiques de juillet ») : la séance vécue juste avant le 15 de ce mois.
 *   3. Envoi daté après l'ouverture de la plateforme (8 novembre 2026) : la séance vécue juste avant l'envoi.
 *      Avant l'ouverture, les dates d'envoi sont celles de la migration Notion : on ne s'en sert pas.
 *   4. Ressource reprise de Notion : la série dont le texte cite son lien ou son titre, et la séance de cette série.
 *   Sinon : rien ne change, la ligne est signalée.
 *
 * Usage : npx tsx scripts/rattacher-seances.ts              (lecture à blanc : rien n'est écrit)
 *         npx tsx scripts/rattacher-seances.ts --appliquer  (écrit, après arbitrage de Cloé)
 * Les arbitrages éventuels : scripts/rattachements-corrections.json (gitignoré), { "<id de la ligne>": <numéro de séance ou null> }.
 * Les secrets sont lus dans .env.local (vercel env pull .env.local).
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const APPLIQUER = process.argv.includes("--appliquer");
const CORRECTIONS_PATH = "scripts/rattachements-corrections.json";
const corrections: Record<string, number | null> = existsSync(CORRECTIONS_PATH) ? JSON.parse(readFileSync(CORRECTIONS_PATH, "utf8")) : {};

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(), process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(), {
  auth: { autoRefreshToken: false, persistSession: false },
});

const OUVERTURE = Date.parse("2026-11-08T00:00:00+01:00");
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

type Seance = { id: string; numero: number; date: string | null; statut: string };
type Serie = { id: string; titre: string; seance_id: string | null; publiee_at: string | null; contenu: string; intro: string };
type Affectation = { id: string; seance_id: string | null; publiee_at: string | null; ressources: { titre: string; url: string | null } | null };
type Proposition = { id: string; quoi: string; avant: number | null; apres: number | null; raison: string; table: "pratiques_series" | "ressources_affectations" };

const jour = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }) : "sans date");
const plier = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// La séance vécue juste avant un instant (celle dont l'intervalle le contient).
function seanceAvant(seances: Seance[], instant: number) {
  return [...seances].filter((s) => s.statut !== "annulee" && s.date && Date.parse(s.date) <= instant).sort((a, b) => b.numero - a.numero)[0] ?? null;
}

function proposerSerie(serie: Serie, seances: Seance[]): { numero: number | null; raison: string } {
  const pour = serie.titre.match(/pour la s[ée]ance\s+(\d+)/i);
  if (pour) {
    const n = Number(pour[1]) - 1;
    if (n < 1) return { numero: null, raison: "pratiques pour la séance 1 : rien ne les précède" };
    return seances.some((s) => s.numero === n) ? { numero: n, raison: `titre « pour la séance ${n + 1} »` } : { numero: null, raison: `titre « pour la séance ${n + 1} », mais pas de séance ${n}` };
  }
  const mois = MOIS.findIndex((m) => plier(serie.titre).includes(plier(m)));
  if (mois >= 0) {
    const s = seanceAvant(seances, Date.UTC(2026, mois, 15));
    return s ? { numero: s.numero, raison: `nommée par le mois (${MOIS[mois]}) : séance vécue juste avant` } : { numero: null, raison: `nommée par le mois (${MOIS[mois]}), aucune séance avant` };
  }
  if (serie.publiee_at && Date.parse(serie.publiee_at) >= OUVERTURE) {
    const s = seanceAvant(seances, Date.parse(serie.publiee_at));
    return s ? { numero: s.numero, raison: `envoyée le ${jour(serie.publiee_at)}, après la séance ${s.numero}` } : { numero: null, raison: "envoyée avant toute séance" };
  }
  return { numero: null, raison: "ni numéro dans le titre, ni mois, ni date d'envoi réelle" };
}

async function main() {
  const { data: profils } = await supabase.from("profiles").select("id, prenom");
  const { data: parcours } = await supabase.from("parcours").select("id, cliente_id");
  const propositions: Proposition[] = [];
  const signalements: string[] = [];

  for (const p of parcours ?? []) {
    const prenom = profils?.find((x) => x.id === p.cliente_id)?.prenom ?? "?";
    const [{ data: seances }, { data: series }, { data: affectations }] = await Promise.all([
      supabase.from("seances").select("id, numero, date, statut").eq("parcours_id", p.id).order("numero").returns<Seance[]>(),
      supabase.from("pratiques_series").select("id, titre, seance_id, publiee_at, contenu, intro").eq("parcours_id", p.id).order("created_at").returns<Serie[]>(),
      supabase.from("ressources_affectations").select("id, seance_id, publiee_at, ressources(titre, url)").eq("parcours_id", p.id).returns<Affectation[]>(),
    ]);
    const liste = seances ?? [];
    const numero = (id: string | null) => liste.find((s) => s.id === id)?.numero ?? null;
    console.log(`\n== ${prenom} : ${liste.length ? liste.map((s) => `${s.numero} (${jour(s.date)}${s.statut === "planifiee" ? ", à venir" : ""})`).join(", ") : "aucune séance"}`);

    const serieVers = new Map<string, number | null>();
    for (const serie of series ?? []) {
      const prop = serie.id in corrections ? { numero: corrections[serie.id], raison: "arbitrage de Cloé" } : proposerSerie(serie, liste);
      const avant = numero(serie.seance_id);
      const apres = prop.numero ?? avant;
      serieVers.set(serie.id, apres);
      const etat = serie.publiee_at ? "" : " (brouillon)";
      if (prop.numero === null) {
        signalements.push(`${prenom} : « ${serie.titre} »${etat} reste ${avant ? `sur la séance ${avant}` : "sans séance"} (${prop.raison})`);
        console.log(`  ?  « ${serie.titre} »${etat} : ${avant ?? "sans séance"}, inchangé · ${prop.raison}`);
      } else if (apres === avant) {
        console.log(`  =  « ${serie.titre} »${etat} : séance ${avant}, déjà juste · ${prop.raison}`);
      } else {
        propositions.push({ id: serie.id, quoi: `${prenom} · « ${serie.titre} »${etat}`, avant, apres, raison: prop.raison, table: "pratiques_series" });
        console.log(`  →  « ${serie.titre} »${etat} : ${avant ? `séance ${avant}` : "sans séance"} → séance ${apres} · ${prop.raison}`);
      }
    }
    // Deux séries sur la même séance : à trancher (une seule série de pratiques par séance).
    const parSeance = new Map<number, string[]>();
    for (const serie of series ?? []) {
      const n = serieVers.get(serie.id);
      if (n != null) parSeance.set(n, [...(parSeance.get(n) ?? []), serie.titre]);
    }
    for (const [n, titres] of parSeance) if (titres.length > 1) signalements.push(`${prenom} : séance ${n} porterait ${titres.length} séries (${titres.map((t) => `« ${t} »`).join(", ")})`);

    for (const a of affectations ?? []) {
      const titre = a.ressources?.titre ?? "ressource sans titre";
      const avant = numero(a.seance_id);
      let apres: number | null = null;
      let raison = "";
      if (a.id in corrections) {
        apres = corrections[a.id];
        raison = "arbitrage de Cloé";
      } else if (a.publiee_at && Date.parse(a.publiee_at) >= OUVERTURE) {
        const s = seanceAvant(liste, Date.parse(a.publiee_at));
        apres = s?.numero ?? null;
        raison = s ? `partagée le ${jour(a.publiee_at)}, après la séance ${s.numero}` : "partagée avant toute séance";
      } else {
        const url = a.ressources?.url?.trim();
        const cle = plier(titre).slice(0, 40);
        const citee = (series ?? []).find((s) => {
          const texte = plier(`${s.intro}\n${s.contenu}`);
          return (url && texte.includes(plier(url))) || (cle.length >= 12 && texte.includes(cle));
        });
        if (citee) {
          apres = serieVers.get(citee.id) ?? null;
          raison = `citée dans « ${citee.titre} »`;
        } else raison = "reprise de Notion, citée dans aucun envoi";
      }
      if (apres === null) {
        signalements.push(`${prenom} : ressource « ${titre} » reste ${avant ? `sur la séance ${avant}` : "sans séance"} (${raison}) ; elle reste dans « Toutes mes ressources »`);
        console.log(`  ?  ressource « ${titre} » : ${avant ?? "sans séance"}, inchangé · ${raison}`);
      } else if (apres === avant) {
        console.log(`  =  ressource « ${titre} » : séance ${avant}, déjà juste`);
      } else {
        propositions.push({ id: a.id, quoi: `${prenom} · ressource « ${titre} »`, avant, apres, raison, table: "ressources_affectations" });
        console.log(`  →  ressource « ${titre} » : ${avant ? `séance ${avant}` : "sans séance"} → séance ${apres} · ${raison}`);
      }
    }
    // Les notes libres du carnet ne sont pas rattachées en base : leur intervalle se calcule à la lecture.
    const { data: carnet } = await supabase.from("journal").select("created_at, serie_id").eq("cliente_id", p.cliente_id).is("serie_id", null).returns<{ created_at: string; serie_id: null }[]>();
    for (const e of carnet ?? []) {
      const s = seanceAvant(liste, Date.parse(e.created_at));
      const reprise = Date.parse(e.created_at) < OUVERTURE;
      console.log(`  ·  note libre du ${jour(e.created_at)}${reprise ? " (date de la migration Notion)" : ""} : ${s ? `après la séance ${s.numero}` : "avant la séance 1"}, calculé à la lecture`);
    }
  }

  // Copie de la migration 0011 : les propositions et stations sont-elles les mêmes des deux côtés ?
  const { data: equipe, error } = await supabase.from("seances_equipe").select("seance_id, mots_proposes, station_proposee, station_validee");
  if (error) console.log("\nseances_equipe : pas encore là (migration 0011 non appliquée), copie à vérifier après.");
  else {
    const { data: toutes } = await supabase.from("seances").select("id, mots_proposes, station_proposee, station_validee");
    const ecarts = (toutes ?? []).filter((s) => {
      const e = equipe?.find((x) => x.seance_id === s.id);
      const vide = !s.mots_proposes?.length && !s.station_proposee && !s.station_validee;
      if (!e) return !vide;
      return (s.mots_proposes ?? []).join("|") !== (e.mots_proposes ?? []).join("|") || s.station_proposee !== e.station_proposee || s.station_validee !== e.station_validee;
    });
    console.log(`\nseances_equipe : ${equipe?.length ?? 0} lignes ; ${ecarts.length ? `${ecarts.length} écart(s) avec les anciennes colonnes (écrits depuis la copie)` : "identique aux anciennes colonnes"}.`);
  }

  console.log(`\n${propositions.length} rattachement(s) à écrire, ${signalements.length} point(s) à trancher :`);
  for (const s of signalements) console.log(`  - ${s}`);

  if (!APPLIQUER) return console.log("\nLecture à blanc : rien n'a été écrit.");
  for (const prop of propositions) {
    const { data: p } = await supabase.from(prop.table === "pratiques_series" ? "pratiques_series" : "ressources_affectations").select("parcours_id").eq("id", prop.id).single();
    const { data: s } = await supabase.from("seances").select("id").eq("parcours_id", p!.parcours_id).eq("numero", prop.apres!).single();
    const { error: e } = await supabase.from(prop.table).update({ seance_id: s!.id }).eq("id", prop.id);
    console.log(e ? `  ÉCHEC ${prop.quoi} : ${e.message}` : `  écrit : ${prop.quoi} → séance ${prop.apres}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
