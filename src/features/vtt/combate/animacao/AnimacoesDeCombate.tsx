"use client";

/**
 * Lê o registro da mesa e manda tocar cada ataque no mapa. Aqui ficam só as
 * etiquetas; o desenho, o corpo dos tokens e o lugar delas são do pintor.
 */

import { BrickWall, type LucideIcon, Shield, Swords, Target, Wind } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import type { TableLogEntry } from "@/lib/table";
import type { PontoAxial } from "../../dominio/escalaMapa";
import type { Segmento } from "../../dominio/visao";
import type { ObjetoDaCena } from "../cobertura";
import { emMetros } from "../area";
import { lerConjuracoes } from "../conjuracao";
import type { Efeito } from "../efeitos";
import { IconeDaCondicao, IconeDaMagia } from "../icones";
import { VELADA_NO_REGISTRO } from "../familias";
import { armaUsadaDe, lerTrocas } from "../troca";
import { esquecer, segurar, soltar, soltarTudo } from "./ateOImpacto";
import type { Pessoa } from "./magias/base";
import { criarRoteiroDasMagias, orbitasDe } from "./magias/roteiroDasMagias";
import { type CenaDeAtaque, condicaoDaLinha, type Icone } from "./motor";
import type { Palco, PintorDoCombate } from "./pintorDoCombate";
import { cenaDaTroca, criarRoteiro, faltaEmpurrar, type NoMapa, temCena } from "./roteiro";

const ICONES: Record<Icone, LucideIcon> = { alvo: Target, escudo: Shield, vento: Wind, espadas: Swords, parede: BrickWall };

/** As palavras da faixa sobre cada alvo. Apagadas até o pintor pôr no lugar. */
export function EtiquetasDoAtaque({ cenas }: { cenas: readonly CenaDeAtaque[] }) {
  return cenas.flatMap((c) => c.linhas.map((l, i) => {
    const Desenho = l.rotulo && ICONES[l.rotulo.icone], fica = l.rotulo && (condicaoDaLinha(l) ?? c.magia?.[i]?.condicao);
    return l.rotulo && Desenho && [
      <span key={`${c.id}:${i}`} data-etiqueta={`${c.id}:${i}`} data-familia={c.familia?.nome} className={`cbt-etq ${l.rotulo.tom}`} aria-hidden="true">{l.rotulo.slug ? <IconeDaCondicao slug={l.rotulo.slug} tam={13} traco={2.3} /> : l.rotulo.magia ? <IconeDaMagia magia={l.rotulo.magia} tam={13} traco={2.3} /> : <Desenho size={13} strokeWidth={2.3} />}{l.rotulo.texto}{l.rotulo.numero !== undefined && <b>{l.rotulo.numero > 0 ? `–${l.rotulo.numero}` : 0}</b>}</span>,
      fica && <span key={`${c.id}:${i}:c`} data-etiqueta={`${c.id}:${i}:c`} className={`cbt-etq ${l.rotulo.tom}`} aria-hidden="true"><IconeDaCondicao slug={fica.slug} tam={13} traco={2.3} />{fica.texto}</span>,
    ];
  }));
}

export function AnimacoesDeCombate(p: {
  registro: readonly TableLogEntry[]; sceneId: string | null;
  pintor: RefObject<PintorDoCombate | null>;
  /** O que fica por cima do mapa e acompanha os corpos. */ palco: RefObject<HTMLElement | null>;
  corpos: ReadonlyMap<string, NoMapa>; objetos: readonly ObjetoDaCena[]; paredes: readonly Segmento[];
  efeitos: readonly Efeito[]; /** As magias que não precisam mais da marcação simples no mapa. */ aoDesenhar: (ids: ReadonlySet<string>) => void;
  /** Os dispositivos que esta pessoa já achou. */ dispositivos: readonly { c: PontoAxial }[]; /** Este token é de um jogador. */ doJogador: (id: string) => boolean;
}) {
  const { registro, sceneId, pintor, efeitos, corpos: corposAgora, aoDesenhar } = p;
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

  const trocasLidas = useMemo(() => (sceneId ? lerTrocas(registro, sceneId) : []), [registro, sceneId]), conjuracoes = useMemo(() => (sceneId ? lerConjuracoes(registro, sceneId) : []), [registro, sceneId]);
  /** Ataques cujas esferas saíram, ou vão sair, nesta tela. */
  const tocados = useRef(new Set<string>()), jaTeve = useRef<(grupoId: string) => boolean>(() => true);
  /** As coberturas que cada ataque atingiu: racham ou partem quando ele chega. */
  const objetosDe = useRef(new Map<string, string[]>());
  const [doPalco] = useState(() => (): Palco => ({
    el: aqui.current.palco.current, paredes: aqui.current.paredes,
    aoAcertar: (cena, alvo, m) => { soltar(cena, alvo, m); if (m === "golpe") objetosDe.current.get(cena)?.forEach((id) => soltar(cena, id)); },
    lugarDe: (id) => { const l = aqui.current.corpos.get(id); return l ? emMetros(l.centro) : null; },
    gente: () => [...aqui.current.corpos].flatMap(([id, l]): Pessoa[] => { const c = emMetros(l.centro); return l.visto ? [{ id, em: [c.x, c.y], raio: l.raio, ...(l.olhos ? { olhos: l.olhos } : {}), ...(l.maquina ? { maquina: true } : {}) }] : []; }),
    aoEsvaziar: () => { setCenas([]); noAr.current.forEach((id) => soltar(id)); noAr.current.clear(); },
  }));

  useEffect(() => {
    const { corpos, objetos, paredes, narrador: comNarrador, isNarrator: souEu } = aqui.current, trocas = trocasLidas, antes = lugares.current;
    for (const a of trocas.flatMap((t) => t.alvos)) { const l = corpos.get(a.alvo.tokenId); if (l && !antes.has(a.workflowId)) antes.set(a.workflowId, l.centro); }
    const decidem = new Set(registro.filter((l) => l.type === "attack_damage_waiting").map((l) => l.payload.workflowId));
    const testes = new Map(conjuracoes.filter((c) => c.golpe).map((c) => [c.id, c]));
    const oPalco = doPalco();
    const { tocar, tirar, pesam, ja, volta } = roteiro(trocas, sceneId, Date.now(), { narrador: comNarrador, decidindo: (a) => decidem.has(a.workflowId), testes });
    jaTeve.current = ja;
    for (const id of tirar) { pintor.current?.tirar(id); soltar(id); esquecer(id); tocados.current.delete(id); }
    for (const t of pesam) if (temCena(t)) {
      const atingidos = t.alvos.flatMap((a) => a.naCobertura?.id ?? []);
      if (atingidos.length) objetosDe.current.set(t.grupoId, atingidos);
      segurar(t.grupoId, [...t.alvos.map((a) => (a.bloqueou && a.defesa?.por ? a.defesa.por : a.alvo).tokenId), ...atingidos]);
      // O token muda de lugar antes de a cena o empurrar: até lá, continua onde estava.
      for (const a of t.alvos) {
        const em = a.empurrao?.de ?? (a.aplicado && faltaEmpurrar(a) ? antes.get(a.workflowId) : null);
        if (em && corpos.has(a.alvo.tokenId)) pintor.current?.prender(t.grupoId, a.alvo.tokenId, emMetros(em), oPalco);
      }
    }

    const novas = tocar.flatMap((t) => {
      const c = pintor.current && cenaDaTroca(t, { mapa: corpos, objetos, paredes, narrador: souEu, antes: (id) => antes.get(id) ?? null, testes,
        cargas: (id) => aqui.current.efeitos.find((e) => e.id === `${id}:colheita`)?.esferas ?? 0,
        velada: (id) => registro.flatMap((l) => (l.type === VELADA_NO_REGISTRO && l.payload.grupoId === id ? [armaUsadaDe(l.payload.armaUsada)] : []))[0] ?? null,
        pulso: (id) => registro.flatMap((l) => (l.type === "arma_pulso" && l.payload.workflowId === id && Array.isArray(l.payload.pontos) ? l.payload.pontos as PontoAxial[] : [])) });
      if (!c) { soltar(t.grupoId); pintor.current?.largar(t.grupoId); }
      return c ? [c] : [];
    });
    if (novas.length) setCenas((c) => [...c.filter((x) => !novas.some((n) => n.id === x.id)), ...novas]);
    for (const c of novas) {
      noAr.current.add(c.id);
      tocados.current.add(c.id);
      pintor.current!.tocar(c, oPalco);
    }
    if (volta === null) return;
    const x = setTimeout(() => setHora((n) => n + 1), volta);
    return () => clearTimeout(x);
  }, [registro, trocasLidas, conjuracoes, sceneId, pintor, roteiro, hora, doPalco]);

  // ── As magias ─────────────────────────────────────────────────────
  const dasMagias = useRef<{ pintor: PintorDoCombate | null; ler: ReturnType<typeof criarRoteiroDasMagias>; primeira: boolean }>({ pintor: null, ler: criarRoteiroDasMagias(), primeira: true });
  const [horaDaMagia, setHoraDaMagia] = useState(0), semMarca = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const d = pintor.current, { paredes, narrador: comNarrador, isNarrator: souEu, dispositivos, doJogador } = aqui.current, onde = lugares.current;
    const deNovo = (ms: number) => { const x = setTimeout(() => setHoraDaMagia((n) => n + 1), ms); return () => clearTimeout(x); };
    if (!d) return efeitos.length ? deNovo(250) : undefined;
    // O mapa montou outra tela: o que está valendo entra pronto.
    if (dasMagias.current.pintor !== d) dasMagias.current = { pintor: d, ler: criarRoteiroDasMagias(), primeira: true };
    const { ler, primeira } = dasMagias.current, oPalco = doPalco();
    dasMagias.current.primeira = false;
    for (const c of conjuracoes) if (c.tipo === "conjurar") for (const id of [c.de.tokenId, c.para?.tokenId, ...(c.juntos ?? []), ...(c.atingidos ?? [])]) {
      const l = id && corposAgora.get(id), chave = `${c.id}:${id}`;
      if (l && !onde.has(chave)) onde.set(chave, l.centro);
    }
    const m = ler(conjuracoes, efeitos, sceneId, Date.now(), { mapa: corposAgora, paredes, narrador: souEu, comNarrador, antes: (c, id) => onde.get(`${c}:${id}`) ?? null, dispositivos: dispositivos.map((q) => q.c), doJogador,
      tiros: new Map(trocasLidas.flatMap((t) => t.alvos.map((a) => [a.workflowId, tocados.current.has(t.grupoId) ? "agora" : jaTeve.current(t.grupoId) || t.fase === "cancelada" || t.encerrada ? "antes" : "espera"] as const))),
      ataques: trocasLidas.filter((t) => t.fase !== "cancelada" && !t.encerrada && (tocados.current.has(t.grupoId) || jaTeve.current(t.grupoId))).map((t) => ({ de: t.atacante.tokenId, para: t.alvos.map((a) => a.alvo.tokenId), em: t.mudou })) });
    for (const id of m.tirar) { d.tirarMagia(id); d.tirar(id); soltar(id); esquecer(id); }
    for (const { cena, ids } of m.seguram) segurar(cena, ids);
    for (const { cena, id, em } of m.prendem) d.prender(cena, id, emMetros(em), oPalco);
    const etiquetas = m.tocar.flatMap((x) => (x.etiquetas ? [x.etiquetas] : []));
    if (etiquetas.length) setCenas((c) => [...c.filter((x) => !etiquetas.some((n) => n.id === x.id)), ...etiquetas]);
    for (const x of m.tocar) {
      d.largar(x.id);
      if (x.magia) { d.porMagia(x.id, x.magia, oPalco, x.pronta, x.golpeada); }
      if (x.etiquetas) { noAr.current.add(x.etiquetas.id); d.tocar(x.etiquetas, oPalco); } else soltar(x.id);
    }
    for (const id of m.golpear) d.golpearMagia(id);
    for (const { id, chave, antigo } of m.avisar) d.avisarMagia(id, chave, antigo);
    for (const id of m.acabar) d.acabarMagia(id);
    d.porEsferas(orbitasDe(efeitos, conjuracoes, trocasLidas, (id) => jaTeve.current(id) && !tocados.current.has(id), corposAgora, primeira), oPalco);
    if (m.semMarca.size !== semMarca.current.size || [...m.semMarca].some((id) => !semMarca.current.has(id))) aoDesenhar(semMarca.current = m.semMarca);
    return m.volta === null ? undefined : deNovo(m.volta);
  }, [conjuracoes, trocasLidas, efeitos, corposAgora, sceneId, pintor, hora, horaDaMagia, doPalco, aoDesenhar]);

  // Outra cena, ou o combate acabou: nada fica no ar.
  useEffect(() => {
    const antes = lugares.current, tocando = noAr.current, esferas = tocados.current;
    return () => { antes.clear(); tocando.clear(); esferas.clear(); dasMagias.current.pintor = null; soltarTudo(); pintor.current?.limpar(); };
  }, [sceneId, pintor]);

  return <EtiquetasDoAtaque cenas={cenas} />;
}
