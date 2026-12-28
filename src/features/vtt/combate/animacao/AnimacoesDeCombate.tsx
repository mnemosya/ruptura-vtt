"use client";

/**
 * Lê o registro da mesa e manda tocar cada ataque no mapa. Aqui ficam só as
 * etiquetas; o desenho, o corpo dos tokens e o lugar delas são do pintor.
 */

import { BrickWall, type LucideIcon, Shield, Swords, Target, Wind } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import type { TableLogEntry } from "@/lib/table";
import type { PontoAxial } from "../../dominio/escalaMapa";
import type { Segmento } from "../../dominio/visao";
import type { ObjetoDaCena } from "../cobertura";
import { emMetros } from "../area";
import { lerConjuracoes } from "../conjuracao";
import { IconeDaCondicao } from "../icones";
import { lerTrocas } from "../troca";
import { esquecer, segurar, soltar, soltarTudo } from "./ateOImpacto";
import type { CenaDeAtaque, Icone } from "./motor";
import type { PintorDoCombate } from "./pintorDoCombate";
import { cenaDaTroca, criarRoteiro, faltaEmpurrar, type NoMapa, temCena } from "./roteiro";

const ICONES: Record<Icone, LucideIcon> = { alvo: Target, escudo: Shield, vento: Wind, espadas: Swords, parede: BrickWall };

/** As palavras da faixa sobre cada alvo. Apagadas até o pintor pôr no lugar. */
export function EtiquetasDoAtaque({ cenas }: { cenas: readonly CenaDeAtaque[] }) {
  return cenas.flatMap((c) => c.linhas.map((l, i) => {
    const Desenho = l.rotulo && ICONES[l.rotulo.icone], fica = l.rotulo && l.critico?.condicao;
    return l.rotulo && Desenho && [
      <span key={`${c.id}:${i}`} data-etiqueta={`${c.id}:${i}`} className={`cbt-etq ${l.rotulo.tom}`} aria-hidden="true"><Desenho size={13} strokeWidth={2.3} />{l.rotulo.texto}{l.rotulo.numero !== undefined && <b>{l.rotulo.numero > 0 ? `–${l.rotulo.numero}` : 0}</b>}</span>,
      fica && <span key={`${c.id}:${i}:c`} data-etiqueta={`${c.id}:${i}:c`} className={`cbt-etq ${l.rotulo.tom}`} aria-hidden="true"><IconeDaCondicao slug={fica.slug} tam={13} traco={2.3} />{fica.texto}</span>,
    ];
  }));
}

export function AnimacoesDeCombate(p: {
  registro: readonly TableLogEntry[]; sceneId: string | null;
  pintor: RefObject<PintorDoCombate | null>;
  /** O que fica por cima do mapa e acompanha os corpos. */ palco: RefObject<HTMLElement | null>;
  corpos: ReadonlyMap<string, NoMapa>; objetos: readonly ObjetoDaCena[]; paredes: readonly Segmento[];
}) {
  const { registro, sceneId, pintor } = p;
  const [cenas, setCenas] = useState<readonly CenaDeAtaque[]>([]);
  const [roteiro] = useState(criarRoteiro);
  /** Onde cada alvo estava quando o ataque apareceu. */
  const lugares = useRef(new Map<string, PontoAxial>());
  const noAr = useRef(new Set<string>());
  /** Muda quando chega a hora de tocar o que estava esperando. */
  const [hora, setHora] = useState(0);
  const { campaign, isNarrator, onlineUserIds, presenceSyncStatus } = useCampaignSession();
  // Sem notícia de quem está na mesa, vale que ele está.
  const narrador = isNarrator || presenceSyncStatus !== "subscribed" || !campaign.owner_id || onlineUserIds.has(campaign.owner_id);
  const aqui = useRef({ ...p, narrador, isNarrator });
  useEffect(() => { aqui.current = { ...p, narrador, isNarrator }; });

  useEffect(() => {
    const { corpos, objetos, paredes, palco, narrador: comNarrador, isNarrator: souEu } = aqui.current, trocas = sceneId ? lerTrocas(registro, sceneId) : [], antes = lugares.current;
    for (const a of trocas.flatMap((t) => t.alvos)) { const l = corpos.get(a.alvo.tokenId); if (l && !antes.has(a.workflowId)) antes.set(a.workflowId, l.centro); }
    const decidem = new Set(registro.filter((l) => l.type === "attack_damage_waiting").map((l) => l.payload.workflowId));
    const testes = new Map((sceneId ? lerConjuracoes(registro, sceneId) : []).filter((c) => c.golpe).map((c) => [c.id, c]));
    const oPalco = { el: palco.current, paredes, lugarDe: (id: string) => { const l = aqui.current.corpos.get(id); return l ? emMetros(l.centro) : null; } };
    const { tocar, tirar, pesam, volta } = roteiro(trocas, sceneId, Date.now(), { narrador: comNarrador, decidindo: (a) => decidem.has(a.workflowId), testes });
    for (const id of tirar) { pintor.current?.tirar(id); soltar(id); esquecer(id); }
    for (const t of pesam) if (temCena(t)) {
      segurar(t.grupoId, t.alvos.map((a) => (a.bloqueou && a.defesa?.por ? a.defesa.por : a.alvo).tokenId));
      // O token muda de lugar antes de a cena o empurrar: até lá, continua onde estava.
      for (const a of t.alvos) {
        const em = a.empurrao?.de ?? (a.aplicado && faltaEmpurrar(a) ? antes.get(a.workflowId) : null);
        if (em && corpos.has(a.alvo.tokenId)) pintor.current?.prender(t.grupoId, a.alvo.tokenId, emMetros(em), oPalco);
      }
    }

    const novas = tocar.flatMap((t) => {
      const c = pintor.current && cenaDaTroca(t, { mapa: corpos, objetos, paredes, narrador: souEu, antes: (id) => antes.get(id) ?? null, testes });
      if (!c) { soltar(t.grupoId); pintor.current?.largar(t.grupoId); }
      return c ? [c] : [];
    });
    if (novas.length) setCenas((c) => [...c.filter((x) => !novas.some((n) => n.id === x.id)), ...novas]);
    for (const c of novas) {
      noAr.current.add(c.id);
      pintor.current!.tocar(c, { ...oPalco, aoAcertar: soltar, aoEsvaziar: () => { setCenas([]); noAr.current.forEach((id) => soltar(id)); noAr.current.clear(); } });
    }
    if (volta === null) return;
    const x = setTimeout(() => setHora((n) => n + 1), volta);
    return () => clearTimeout(x);
  }, [registro, sceneId, pintor, roteiro, hora]);

  // Outra cena, ou o combate acabou: nada fica no ar.
  useEffect(() => {
    const antes = lugares.current, tocando = noAr.current;
    return () => { antes.clear(); tocando.clear(); soltarTudo(); pintor.current?.limpar(); };
  }, [sceneId, pintor]);

  return <EtiquetasDoAtaque cenas={cenas} />;
}
