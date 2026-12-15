// Tests de la fonction d'état partagée (docs/REFONTE-PAR-SEANCE.md, section 11, point 2).
// Lancer : npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ajouterJours, etatCliente, intervalleDeNote, jourParis, ligneSuite, suiteDeSeance, type EntreeSuite, type SeanceCliente } from "./suite";

// Le cas réel du brief : séance 7 de Vanessa le lundi 16 novembre 2026, séance 8 le jeudi 10 décembre 2026.
const S7 = "2026-11-16T14:30:00.000Z"; // 15h30 à Paris
const S8 = "2026-12-10T14:00:00.000Z"; // 15h à Paris
const le = (jour: string, heure = "12:00") => new Date(`${jour}T${heure}:00+01:00`);

const base = (x: Partial<EntreeSuite> = {}): EntreeSuite => ({
  seance: { numero: 7, date: S7, statut: "faite" },
  audioDepose: true,
  transcriptPret: true,
  motsValides: true,
  retourEnvoyeAt: null,
  pratiques: null,
  suivante: { numero: 8, date: S8, statut: "planifiee" },
  ...x,
});
const etape = (s: ReturnType<typeof suiteDeSeance>, cle: string) => s.etapes.find((e) => e.cle === cle)!;

describe("jours du calendrier à Paris", () => {
  it("compte en jours de Paris, pas en UTC", () => {
    assert.equal(jourParis("2026-11-29T23:30:00.000Z"), "2026-11-30");
    assert.equal(ajouterJours("2026-12-10", -10), "2026-11-30");
    assert.equal(ajouterJours("2026-03-29", 1), "2026-03-30"); // passage à l'heure d'été
  });
});

describe("échéances à rebours de la séance suivante", () => {
  it("pratiques 10 jours avant (lundi 30 novembre), retour 13 jours avant (vendredi 27 novembre)", () => {
    const s = suiteDeSeance(base(), le("2026-11-20"));
    assert.deepEqual(s.echeances, { pratiques: "2026-11-30", retour: "2026-11-27" });
    assert.equal(etape(s, "pratiques").echeance, "2026-11-30");
    assert.equal(etape(s, "retour").echeance, "2026-11-27");
    assert.equal(s.dateSuivante.etat, "fixee");
  });

  it("pratiques : pas en retard le 30 novembre, en retard le 1er décembre", () => {
    assert.equal(etape(suiteDeSeance(base(), le("2026-11-30", "23:00")), "pratiques").etat, "a_faire");
    assert.equal(etape(suiteDeSeance(base(), le("2026-12-01", "00:30")), "pratiques").etat, "en_retard");
  });

  it("retour d'Émilien : en attente le 27 novembre, en retard le 28", () => {
    assert.equal(etape(suiteDeSeance(base(), le("2026-11-27")), "retour").etat, "en_attente");
    const s = suiteDeSeance(base(), le("2026-11-28"));
    assert.equal(etape(s, "retour").etat, "en_retard");
    assert.equal(etape(s, "retour").qui, "emilien");
    assert.equal(s.retard, true);
  });

  it("brouillon commencé : « brouillon » avant l'échéance, avec le jour de modification", () => {
    const s = suiteDeSeance(base({ pratiques: { publieeAt: null, prevenueAt: null, modifieeAt: "2026-11-28T21:14:00.000Z" } }), le("2026-11-29"));
    assert.equal(etape(s, "pratiques").etat, "brouillon");
    assert.equal(etape(s, "pratiques").modifieLe, "2026-11-28");
  });

  it("le cas de la maquette, le 29 novembre : retour en retard, on attend Émilien, l'étape ouverte est la 4", () => {
    const s = suiteDeSeance(base({ pratiques: { publieeAt: null, prevenueAt: null, modifieeAt: "2026-11-28T21:14:00.000Z" } }), le("2026-11-29"));
    assert.equal(s.courante?.cle, "retour");
    assert.equal(s.attend, "emilien");
    assert.equal(s.ouverte?.cle, "pratiques");
    assert.equal(ligneSuite(s, 7), "étape 3 sur 5 · on attend Émilien");
  });
});

describe("repli à 12 jours sans date de séance suivante", () => {
  const sansDate = (x: Partial<EntreeSuite> = {}) => base({ suivante: null, ...x });

  it("tout ce qui n'est pas fait passe en retard 12 jours après la séance (le 28 novembre), pas avant", () => {
    const avant = suiteDeSeance(sansDate(), le("2026-11-28"));
    assert.equal(etape(avant, "retour").etat, "en_attente");
    assert.equal(etape(avant, "pratiques").etat, "a_faire");
    assert.equal(etape(avant, "prevenir").etat, "a_faire");
    const apres = suiteDeSeance(sansDate(), le("2026-11-29"));
    assert.equal(etape(apres, "retour").etat, "en_retard");
    assert.equal(etape(apres, "pratiques").etat, "en_retard");
    assert.equal(etape(apres, "prevenir").etat, "en_retard");
    assert.equal(etape(apres, "pratiques").echeance, "2026-11-28");
  });

  it("l'étape 2 (trois mots) n'est jamais en rouge", () => {
    const s = suiteDeSeance(sansDate({ motsValides: false }), le("2027-02-01"));
    assert.equal(etape(s, "mots").etat, "a_faire");
  });

  it("date à fixer : la séance suivante est annoncée sans date, sans échéance", () => {
    const s = suiteDeSeance(sansDate(), le("2026-11-20"));
    assert.deepEqual(s.dateSuivante, { numero: 8, date: null, etat: "a_fixer" });
    assert.deepEqual(s.echeances, { pratiques: null, retour: null });
  });

  it("une séance suivante annulée compte comme une date à fixer", () => {
    const s = suiteDeSeance(base({ suivante: { numero: 8, date: S8, statut: "annulee" } }), le("2026-11-20"));
    assert.equal(s.dateSuivante.etat, "a_fixer");
    assert.equal(s.echeances.pratiques, null);
  });

  it("pratiques envoyées et toujours pas de date : la date passe en retard", () => {
    const s = suiteDeSeance(sansDate({ pratiques: { publieeAt: "2026-11-25T20:00:00.000Z", prevenueAt: "2026-11-25T20:05:00.000Z", modifieeAt: "2026-11-25T20:00:00.000Z" } }), le("2026-11-26"));
    assert.equal(s.dateSuivante.etat, "en_retard");
    assert.equal(s.retard, true);
  });
});

describe("autres retards", () => {
  it("pas d'audio : en retard à partir du troisième jour après la séance", () => {
    const sans = base({ audioDepose: false, transcriptPret: false, motsValides: false });
    assert.equal(etape(suiteDeSeance(sans, le("2026-11-18")), "audio").etat, "a_faire");
    assert.equal(etape(suiteDeSeance(sans, le("2026-11-19")), "audio").etat, "en_retard");
    assert.equal(suiteDeSeance(sans, le("2026-11-19")).ouverte?.cle, "audio");
  });

  it("pratiques envoyées mais cliente pas prévenue : en retard après un jour", () => {
    const envoyees = base({ retourEnvoyeAt: "2026-11-26T10:00:00.000Z", pratiques: { publieeAt: "2026-11-30T09:00:00.000Z", prevenueAt: null, modifieeAt: "2026-11-30T09:00:00.000Z" } });
    assert.equal(etape(suiteDeSeance(envoyees, le("2026-12-01")), "prevenir").etat, "a_faire");
    assert.equal(etape(suiteDeSeance(envoyees, le("2026-12-02")), "prevenir").etat, "en_retard");
  });

  it("avec une date, l'étape 5 ne passe pas en rouge avant l'envoi : l'étape 4 porte le retard", () => {
    const s = suiteDeSeance(base(), le("2026-12-05"));
    assert.equal(etape(s, "pratiques").etat, "en_retard");
    assert.equal(etape(s, "prevenir").etat, "a_faire");
  });
});

describe("ordre et fin de la suite", () => {
  it("envoyer sans le retour d'Émilien : l'étape 4 est faite, la 3 reste en attente, l'étape ouverte est la 5", () => {
    const s = suiteDeSeance(base({ pratiques: { publieeAt: "2026-11-24T09:00:00.000Z", prevenueAt: null, modifieeAt: "2026-11-24T09:00:00.000Z" } }), le("2026-11-24"));
    assert.equal(etape(s, "pratiques").etat, "fait");
    assert.equal(etape(s, "retour").etat, "en_attente");
    assert.equal(s.ouverte?.cle, "prevenir");
  });

  it("ne reste que l'attente d'Émilien : c'est elle qui est ouverte", () => {
    const s = suiteDeSeance(base({ pratiques: { publieeAt: "2026-11-24T09:00:00.000Z", prevenueAt: "2026-11-24T09:10:00.000Z", modifieeAt: "2026-11-24T09:00:00.000Z" } }), le("2026-11-24"));
    assert.equal(s.ouverte?.cle, "retour");
    assert.equal(s.attend, "emilien");
  });

  it("tout est fait : cinq étapes faites, jours d'exécution, une ligne « tout est fait »", () => {
    const s = suiteDeSeance(base({ retourEnvoyeAt: "2026-11-28T10:00:00.000Z", pratiques: { publieeAt: "2026-11-30T09:00:00.000Z", prevenueAt: "2026-11-30T09:10:00.000Z", modifieeAt: "2026-11-30T09:00:00.000Z" } }), le("2026-12-01"));
    assert.equal(s.toutFait, true);
    assert.equal(s.courante, null);
    assert.equal(s.retard, false);
    assert.deepEqual(s.etapes.map((e) => e.faitLe), ["2026-11-16", null, "2026-11-28", "2026-11-30", "2026-11-30"]);
    assert.equal(ligneSuite(s, 7), "Après la séance 7 · tout est fait");
  });

  it("séance reprise de Notion (avant l'ouverture) : tout est fait, sans dates ni retard", () => {
    const s = suiteDeSeance(base({ seance: { numero: 6, date: "2026-10-26T14:00:00.000Z", statut: "faite" }, audioDepose: false, motsValides: false, suivante: null }), le("2026-12-20"));
    assert.equal(s.repriseNotion, true);
    assert.equal(s.toutFait, true);
    assert.equal(s.retard, false);
    assert.ok(s.etapes.every((e) => e.faitLe === null));
  });
});

describe("côté cliente", () => {
  const seance = (numero: number, date: string | null, statut: SeanceCliente["statut"] = "faite", mots: string[] = []): SeanceCliente => ({ id: `s${numero}`, numero, date, statut, mots_cles: mots });
  const vanessa = [seance(6, "2026-10-26T14:00:00.000Z"), seance(7, S7, "faite", ["tenir", "preuve", "partir"]), seance(8, S8, "planifiee")];

  it("avant la séance 1 : la date de la première séance, rien d'autre", () => {
    const e = etatCliente([seance(1, "2026-12-03T09:00:00.000Z", "planifiee")], [], le("2026-11-29"));
    assert.equal(e.etat, "avant_premiere");
    assert.deepEqual(e.prochaine, { numero: 1, date: "2026-12-03T09:00:00.000Z" });
    assert.equal(e.sousTitre, "dans 4 jours");
    assert.deepEqual(e.mots, []);
    assert.equal(e.pratiquesAFaire, null);
  });

  it("avant la séance 1, date pas encore fixée", () => {
    const e = etatCliente([], [], le("2026-11-29"));
    assert.equal(e.etat, "avant_premiere");
    assert.deepEqual(e.prochaine, { numero: 1, date: null });
    assert.equal(e.sousTitre, null);
  });

  it("pratiques reçues : celles produites par la séance 7, à faire jusqu'à la séance 8", () => {
    const e = etatCliente(vanessa, [{ id: "p6", seance_id: "s6", publiee_at: "2026-10-30T10:00:00.000Z" }, { id: "p7", seance_id: "s7", publiee_at: "2026-11-30T09:00:00.000Z" }], le("2026-11-30"));
    assert.equal(e.etat, "pratiques_recues");
    assert.equal(e.pratiquesAFaire?.id, "p7");
    assert.deepEqual(e.mots, ["tenir", "preuve", "partir"]);
    assert.equal(e.sousTitre, "dans 10 jours");
  });

  it("en attente : jamais les anciennes pratiques à la place, ni un brouillon", () => {
    const e = etatCliente(vanessa, [{ id: "p6", seance_id: "s6", publiee_at: "2026-10-30T10:00:00.000Z" }, { id: "p7", seance_id: "s7", publiee_at: null }], le("2026-11-20"));
    assert.equal(e.etat, "en_attente");
    assert.equal(e.pratiquesAFaire, null);
  });

  it("le jour de la séance 8, même après l'heure, les pratiques de la 7 restent à faire « aujourd'hui »", () => {
    const e = etatCliente(vanessa, [{ id: "p7", seance_id: "s7", publiee_at: "2026-11-30T09:00:00.000Z" }], le("2026-12-10", "18:00"));
    assert.equal(e.derniere?.numero, 7);
    assert.equal(e.etat, "pratiques_recues");
    assert.equal(e.pratiquesAFaire?.id, "p7");
    assert.deepEqual(e.prochaine, { numero: 8, date: S8 });
    assert.equal(e.sousTitre, "aujourd’hui");
  });

  it("côté équipe, la séance 8 compte comme passée dès son heure (pour enchaîner sur l'audio)", () => {
    const e = etatCliente(vanessa, [{ id: "p7", seance_id: "s7", publiee_at: "2026-11-30T09:00:00.000Z" }], le("2026-12-10", "18:00"), "equipe");
    assert.equal(e.derniere?.numero, 8);
    assert.equal(e.etat, "en_attente");
  });

  it("le lendemain de la séance 8, les pratiques de la 7 ne sont plus à faire (même si la 8 n'est pas encore marquée faite)", () => {
    const e = etatCliente(vanessa, [{ id: "p7", seance_id: "s7", publiee_at: "2026-11-30T09:00:00.000Z" }], le("2026-12-11", "09:00"));
    assert.equal(e.derniere?.numero, 8);
    assert.equal(e.etat, "en_attente");
    assert.deepEqual(e.prochaine, { numero: 9, date: null });
    assert.equal(e.sousTitre, null);
  });

  it("la veille « demain », le jour même « aujourd'hui »", () => {
    assert.equal(etatCliente(vanessa, [], le("2026-12-09", "22:00")).sousTitre, "demain");
    assert.equal(etatCliente(vanessa, [], le("2026-12-10", "09:00")).sousTitre, "aujourd’hui");
  });

  it("les mots proposés et pas validés ne remontent pas", () => {
    const e = etatCliente([seance(1, "2026-11-20T09:00:00.000Z")], [], le("2026-11-29"));
    assert.deepEqual(e.mots, []);
  });

  it("une séance annulée n'est ni la dernière ni la prochaine", () => {
    const e = etatCliente([...vanessa.slice(0, 2), seance(8, S8, "annulee"), seance(9, null, "planifiee")], [], le("2026-12-15"));
    assert.equal(e.derniere?.numero, 7);
    assert.deepEqual(e.prochaine, { numero: 9, date: null });
  });
});

describe("le carnet par intervalle", () => {
  const seances = [{ numero: 7, date: S7, statut: "faite" as const }, { numero: 8, date: S8, statut: "planifiee" as const }];
  it("une note écrite entre la séance 7 et la 8 se range après la 7", () => {
    assert.equal(intervalleDeNote("2026-11-28T20:00:00.000Z", seances), 7);
  });
  it("une note de début de parcours reprise de Notion (avant l'ouverture) se range avant la séance 1", () => {
    assert.equal(intervalleDeNote("2026-11-07T21:28:00.000Z", seances), null);
  });
});
