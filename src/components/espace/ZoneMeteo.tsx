"use client";

import { useState, useTransition } from "react";
import { enregistrerMeteo } from "@/lib/actions/cliente";
import { Lecteur } from "./Lecteur";
import { avecReseau } from "@/lib/reseau";

type Etat = { code: string; libelle: string };
type Musique = { etat_code: string; titre: string; artiste: string; url: string };

export function ZoneMeteo({
  etats,
  etatInitial,
  noteInitiale,
  musiques,
  traces,
  lectureSeule = false,
  surPapier = false,
}: {
  etats: Etat[];
  etatInitial: string | null;
  noteInitiale: string;
  musiques: Musique[];
  traces: string[];
  lectureSeule?: boolean;
  // Dans la carte « ton carnet » (dashboard v2) : mêmes états, mêmes gestes, couleurs de papier.
  surPapier?: boolean;
}) {
  const [courant, setCourant] = useState(etatInitial);
  const [note, setNote] = useState(noteInitiale);
  const [noteGardee, setNoteGardee] = useState(noteInitiale);
  const [, demarrer] = useTransition();
  const musique = musiques.find((m) => m.etat_code === courant);

  function enregistrer(etat: string, mot: string) {
    const fd = new FormData();
    fd.set("etat_code", etat);
    fd.set("note", mot);
    demarrer(async () => {
      await avecReseau(() => enregistrerMeteo(fd));
    });
  }

  return (
    <div className={`flex flex-col ${surPapier ? "gap-2.5" : "gap-[18px]"}`}>
      <h2 className={surPapier ? "font-titre text-[18px] font-semibold leading-[1.1] text-encre" : "t-meteo text-creme"}>Comment tu te sens, là ?</h2>
      <div className={`flex flex-wrap ${surPapier ? "gap-1.5" : "gap-2"}`}>
        {etats.map((e) => (
          <button
            key={e.code}
            type="button"
            className={surPapier ? "pastille pastille-papier" : "pastille"}
            aria-pressed={courant === e.code}
            disabled={lectureSeule}
            onClick={() => {
              if (courant === e.code) return;
              setCourant(e.code);
              enregistrer(e.code, note);
            }}
          >
            {e.libelle}
          </button>
        ))}
      </div>
      {courant && lectureSeule ? (noteInitiale ? <p className={`font-italique text-[14px] italic ${surPapier ? "text-violet" : "text-creme/70"}`}>{noteInitiale}</p> : null) : null}
      {courant && !lectureSeule ? (
        <div className="flex flex-col gap-3.5 pt-1.5">
          {musique ? <Lecteur titre={musique.titre} artiste={musique.artiste} url={musique.url} /> : null}
          <label className={`block border-b pb-1.5 font-italique text-[14px] italic ${surPapier ? "border-violet/25 text-violet" : "border-creme/30 text-creme/70"}`}>
            un mot de plus, si tu veux
            <input
              type="text"
              value={note}
              maxLength={280}
              onChange={(ev) => setNote(ev.target.value)}
              onBlur={() => {
                if (note === noteGardee) return;
                setNoteGardee(note);
                enregistrer(courant, note);
              }}
              className={`block w-full bg-transparent pt-1.5 font-sans text-[16px] not-italic outline-none ${surPapier ? "text-encre" : "text-creme"}`}
            />
          </label>
        </div>
      ) : null}
      {traces.length ? <p className={`text-[14px] tracking-[0.02em] ${surPapier ? "text-violet/80" : "text-rose/60"}`}>{traces.join("   ")}</p> : null}
    </div>
  );
}
