"use client";

/** O que o Desarme ou o arremesso pôs no chão: o marcador redondo da prancheta ATR, onde o item parou. Quem o perdeu clica e pega de volta por 1 PA. */

import { Sword } from "lucide-react";
import type { PontoAxial } from "../dominio/escalaMapa";
import { usePresos } from "./animacao/ateOImpacto";
import type { Participante } from "./modelo";

export function ItensNoChao({ participantes, naTela, podePegar, passa, onPegar }: {
  participantes: readonly Participante[]; naTela: (p: PontoAxial) => { x: number; y: number } | null;
  podePegar: (id: string) => boolean; /** Mirando: o clique passa. */ passa: boolean; onPegar: (id: string, item: string) => void;
}) {
  // Enquanto a cena não larga o item, ele ainda não está ali.
  const presos = usePresos("item");
  return participantes.flatMap((x) => (presos.has(x.id) ? [] : x.estado.soltos.map((s) => {
    if (s.em && presos.has(s.em)) return null;
    const q = naTela(s.para), pode = podePegar(x.id);
    return q && (
      <button key={`${x.id}:${s.id}`} type="button" className={`u chao${pode ? "" : " so"}`} style={{ left: q.x, top: q.y, pointerEvents: passa ? "none" : undefined }} aria-label={`${s.nome}, de ${x.nome}`} aria-disabled={!pode} onClick={() => { if (pode) onPegar(x.id, s.id); }} data-testid="item-no-chao">
        <span className="b"><Sword size={17} strokeWidth={2.2} aria-hidden="true" /></span>
        <span className="nm">{s.nome}{pode ? <small>Pegar · 1 PA</small> : <small>de {x.nome}</small>}</span>
      </button>
    );
  })));
}
