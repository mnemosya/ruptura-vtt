"use client";

/**
 * A Trama na mesa: junta as Tramas da cena com o mapa, os tokens e quem
 * controla cada um. `VttClient` só passa o que é dele e monta `camada`.
 *
 * Quem resolve cada ação é sempre a mesa do narrador: no clique em
 * Liberar ou sozinha, no automático.
 */

import type { EscolhaDoDado } from "../../combate/useEscolhaDoDado";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { publicarSessoesDaTrama } from "@/features/ficha/console/sessaoDaTrama";
import { CLASSES_TRAMA } from "@/lib/rulesetV12/trama";
import { CORES_VERTENTE } from "@/styles/coresVertente";
import type { AcaoResolvida, OrdemNoMapa, PedidoNaMesa } from "../../acoes/tramaActions";
import { luzDaSala, plantaDaLuz, pontoDaSala, salaDoPonto, usarInterruptor, type LuzDaCena } from "../../dominio/luz";
import type { AberturaParede, EstadoPorta, ParedeCena } from "../../dominio/paredes";
import { centroGeometrico, pegadaEfetiva } from "../../dominio/pegada";
import { meioDaSala, salasFechadas } from "../../dominio/salas";
import type { TokenApresentacao } from "../../dominio/tokenApresentacao";
import type { LigacaoMapa, PontoDoMapa } from "../../dominio/trama";
import { naoEspera, precisaDoNarrador } from "../../dominio/tramaSessao";
import type { OlharDaTrama } from "../../dominio/tramaNoMapa";
import { paraMundo, type PortaNoMapa, type Segmento } from "../../dominio/visao";
import { type Dispositivo } from "../../combate/efeitos";
import { CamadaDoJogador } from "./CamadaDoJogador";
import { CamadaDoNarrador } from "./CamadaDoNarrador";
import { FaixaDaTarefa, type CoisaDoMapa } from "./NoMapa";
import type { EstadoNoMapa } from "./ordens";
import { ICONE_DA_ACAO, type Rosto } from "./pecas";
import { useTramasDaCena, type Resposta } from "./useTramasDaCena";

export interface MesaDaTrama {
  /** Quem opera é magista: os dois dados e a troca. */ escolhaDoDado: EscolhaDoDado;
  campaignId: string;
  sceneId: string | null;
  /** É o narrador, mesmo quando "vê como" alguém: a mesa dele resolve as ações. */
  dono: boolean;
  /** Está vendo como narrador. */
  narrador: boolean;
  versao: number;
  /** Sobe quando o canal das paredes volta de uma queda. */
  versaoVolta: number;
  rodada: number | null;
  tokens: readonly TokenApresentacao[];
  /** Os tokens que esta pessoa controla (ou o que o narrador "vê como"). */
  meus: readonly string[];
  selecionado: string | null;
  /** Este ponto do mapa está à vista de quem olha? */
  veLugar: (p: PontoDoMapa) => boolean;
  metrosAte: (token: string, p: PontoDoMapa) => number;
  /** O movimento em curso termina antes de o servidor medir. */
  assentar: () => Promise<unknown>;
  abrirMenu: (botao: HTMLElement) => void;
  /** O que tapa a visão, e quantos pontos do mapa valem uma unidade do mundo. */
  segmentos: readonly Segmento[];
  tam: number;
  aoOlhar: (o: OlharDaTrama | null) => void;
  /** Volta a ver como narrador. */
  voltarANarrar: () => void;
  portas: readonly PortaNoMapa[];
  paredes: readonly ParedeCena[];
  aberturas: readonly AberturaParede[];
  luz: LuzDaCena;
  naTela: (p: PontoDoMapa) => { x: number; y: number } | null;
  paraHex: (x: number, y: number) => PontoDoMapa | null;
  usarPorta: (id: string, estado: EstadoPorta) => Promise<{ ok: boolean; erro?: string }>;
  mexerLuz: (muda: (l: LuzDaCena) => LuzDaCena, rotulo: string) => void;
  rosto: (token: string, s?: { nome: string; sigla: string }) => Rosto;
  onErro: (erro: string | null) => void;
}
export const NOME_DA_PORTA: Record<EstadoPorta, string> = { aberta: "Porta aberta", fechada: "Porta fechada", trancada: "Porta trancada", secreta: "Porta secreta" };

/** Meio do token, em axial. */
export function meioDoToken(t: Pick<TokenApresentacao, "pos" | "offset" | "tamanho" | "orientacao" | "pegadaPersonalizada">): PontoDoMapa {
  const c = centroGeometrico(pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }));
  return { q: t.pos.q + t.offset.q + c.q, r: t.pos.r + t.offset.r + c.r };
}

export function useTramaNaMesa(m: Omit<MesaDaTrama, "rosto">): { camada: ReactNode; aberta: boolean; alternar: () => void; emSessao: ReadonlySet<string>; /** O que a Trama liga no mapa, para a Sonda achar. Só na tela do narrador. */ dispositivos: readonly Dispositivo[] } {
  const { tokens, onErro, dono, narrador } = m;
  const porId = useMemo(() => new Map(tokens.map((t) => [t.id, t])), [tokens]);
  const rosto = useCallback<MesaDaTrama["rosto"]>((token, s) => {
    const t = porId.get(token) ?? null;
    return { sigla: s?.sigla || t?.sigla || "", nome: s?.nome || t?.nome || "", token: t, cor: t ? CORES_VERTENTE[t.vertente] : undefined };
  }, [porId]);
  const mesa: MesaDaTrama = { ...m, rosto }, mesaRef = useRef(mesa);
  mesaRef.current = mesa;
  const dados = useTramasDaCena({ campaignId: m.campaignId, sceneId: m.sceneId, versao: m.versao, versaoVolta: m.versaoVolta, onErro });
  const dadosRef = useRef(dados);
  dadosRef.current = dados;

  const [aberta, setAberta] = useState(false), [recolhida, setRecolhida] = useState(false), [ocupado, setOcupado] = useState(false);
  const alternar = useCallback(() => setAberta((v) => !v), []), abrir = useCallback(() => setAberta(true), []), fechar = useCallback(() => setAberta(false), []);
  useEffect(() => { setAberta(false); setRecolhida(false); }, [m.sceneId]);

  // As salas só são calculadas numa cena com Trama.
  const comSalas = aberta || dados.vistas.length > 0;
  const salas = useMemo(() => (comSalas ? salasFechadas(m.paredes) : []), [comSalas, m.paredes]);
  const planta = useMemo(() => plantaDaLuz(salas, comSalas ? m.paredes : [], comSalas ? m.aberturas : []), [salas, comSalas, m.paredes, m.aberturas]);
  /** O que uma ordem muda no mapa. Devolve o erro, se houver. */
  const aplicar = async ({ ordem: o, porta }: OrdemNoMapa): Promise<string | null> => {
    if (o.k === "porta") { const r = await m.usarPorta(o.id, porta ?? (o.abrir ? "aberta" : "fechada")); return r.ok ? null : r.erro ?? "A porta não mudou."; }
    if (o.k === "foco") { m.mexerLuz((l) => ({ ...l, focos: l.focos.map((f) => (f.id === o.id ? { ...f, nivel: o.ligar ? f.nivel || 2 : 0 } : f)) }), "luz pela Trama"); return null; }
    const sala = planta.salas[salaDoPonto(planta, paraMundo(o.p))]?.sala;
    if (!sala) return "A sala dessa luz não existe mais.";
    m.mexerLuz((l) => usarInterruptor(l, { sala, dentro: meioDaSala(sala) }, o.ligar), "luz pela Trama");
    return null;
  };
  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;

  // ── resolver ──────────────────────────────────────────────────────
  const depois = useCallback(async (r: Resposta<AcaoResolvida>, calado?: boolean) => {
    if (!r.ok) { if (!calado) onErro(r.erro); return r.ok; }
    const erro = r.dados.mapa ? await aplicarRef.current(r.dados.mapa) : null, avisos = [...r.dados.avisos, ...(erro ? [erro] : [])];
    onErro(avisos.length ? avisos.join(" ") : null);
    return true;
  }, [onErro]);
  const liberar = useCallback(async (p: PedidoNaMesa, defesa?: number, calado?: boolean) => {
    if (p.acao === "desfazer") return depois(await dadosRef.current.desfazer(p.trama, p.id), calado);
    const o = p.ordem, porta = o?.k === "porta" ? mesaRef.current.portas.find((x) => x.abertura.id === o.id)?.abertura.estado ?? "fechada" : undefined;
    return depois(await dadosRef.current.liberar(p, { rodada: mesaRef.current.rodada, defesa, porta }), calado);
  }, [depois]);
  const comEspera = async (f: () => Promise<unknown>) => { setOcupado(true); try { await f(); } finally { setOcupado(false); } };
  const recusar = useCallback(async (p: PedidoNaMesa) => { const r = await dadosRef.current.recusar(p); if (!r.ok) onErro(r.erro); }, [onErro]);

  // Automático, e o que nunca espera: sair e desfazer.
  const vistos = useRef(new Set<string>());
  const automaticas = useMemo(() => new Set(dados.tramas.filter((t) => t.auto).map((t) => t.id)), [dados.tramas]);
  const sozinha = useCallback((p: PedidoNaMesa) => naoEspera(p) || (automaticas.has(p.trama) && !precisaDoNarrador(p)), [automaticas]);
  useEffect(() => {
    if (!dono) return;
    for (const p of dados.pedidos) {
      if (!sozinha(p) || vistos.current.has(p.id)) continue;
      vistos.current.add(p.id);
      // Outra tela do narrador pode ter resolvido antes. O que não vale mais sai da frente.
      void liberar(p, undefined, true).then((ok) => { if (!ok) void dadosRef.current.recusar(p); });
    }
  }, [dono, dados.pedidos, sozinha, liberar]);
  const espera = useMemo(() => dados.pedidos.filter((p) => !sozinha(p)), [dados.pedidos, sozinha]);

  // ── o que um Nó pode operar no mapa ───────────────────────────────
  const { luz } = m;
  const chaveDaLigacao = useCallback((l: LigacaoMapa) => {
    if (l.k !== "sala") return `${l.k}:${l.id}`;
    const i = salaDoPonto(planta, paraMundo(l.p));
    return i < 0 ? `sala:${l.p.q},${l.p.r}` : `sala:${planta.salas[i].chave}`;
  }, [planta]);
  const coisas = useMemo<CoisaDoMapa[]>(() => (!narrador ? [] : [
    ...m.portas.map((p) => ({ chave: `porta:${p.abertura.id}`, liga: { k: "porta", id: p.abertura.id } as const, ponto: p.centro, nome: NOME_DA_PORTA[p.abertura.estado ?? "fechada"], porta: p.abertura.estado ?? "fechada" })),
    ...salas.map((sala) => {
      const p = pontoDaSala(luz, { sala, dentro: meioDaSala(sala) }), liga = { k: "sala", p } as const;
      return { chave: chaveDaLigacao(liga), liga, ponto: p, nome: "Luz da sala", acesa: luzDaSala(luz, sala).nivel > 0 };
    }),
    ...luz.focos.filter((f) => f.pontos.length && !f.token).map((f) => ({ chave: `foco:${f.id}`, liga: { k: "foco", id: f.id } as const, ponto: f.pontos[Math.floor(f.pontos.length / 2)], nome: "Foco de luz", acesa: f.nivel > 0 })),
    ...tokens.filter((t) => t.lado !== "pj").map((t) => ({ chave: `token:${t.id}`, liga: { k: "token", id: t.id } as const, ponto: meioDoToken(t), nome: t.nome })),
  ]), [narrador, m.portas, salas, luz, tokens, chaveDaLigacao]);

  /** Como está agora a porta, a luz ou a câmera de uma ligação. */
  const estadoDe = useCallback((l: LigacaoMapa): EstadoNoMapa | null => {
    if (l.k === "porta") { const p = m.portas.find((x) => x.abertura.id === l.id); return p ? { ponto: p.centro, porta: p.abertura.estado ?? "fechada" } : null; }
    if (l.k === "foco") { const f = luz.focos.find((x) => x.id === l.id); return f?.pontos.length ? { ponto: f.pontos[Math.floor(f.pontos.length / 2)], acesa: f.nivel > 0 } : null; }
    if (l.k === "sala") { const s = planta.salas[salaDoPonto(planta, paraMundo(l.p))]?.sala; return s ? { ponto: l.p, acesa: luzDaSala(luz, s).nivel > 0 } : null; }
    return l.k === "camera" ? { ponto: l.p } : null;
  }, [m.portas, luz, planta]);

  const { tramas } = dados;
  const dispositivos = useMemo<Dispositivo[]>(() => {
    const por = new Map<string, Dispositivo>(), luz = (acesa?: boolean) => (acesa ? "acesa" : "apagada");
    for (const t of tramas) for (const [id, e] of Object.entries(t.malha.els)) {
      if (e.t === "ent" && e.ponto) por.set(`${t.id}:${id}`, { id: `${t.id}:${id}`, tipo: "terminal", nome: e.n || "Terminal", estado: "ligado", c: e.ponto, sensor: false });
      for (const l of e.liga ?? []) {
        const s = estadoDe(l), chave = chaveDaLigacao(l);
        if (!s || l.k === "token") continue;
        por.set(chave, l.k === "camera" ? { id: chave, tipo: "camera", nome: l.n || "Câmera", estado: "gravando", c: s.ponto, sensor: true }
          : l.k === "porta" ? { id: chave, tipo: "trava", nome: "Trava da porta", estado: s.porta === "secreta" ? "fechada" : s.porta ?? "fechada", c: s.ponto, sensor: false }
            : { id: chave, tipo: "luz", nome: "Luz", estado: luz(s.acesa), c: s.ponto, sensor: false });
      }
    }
    return [...por.values()];
  }, [tramas, estadoDe, chaveDaLigacao]);

  const camada = !m.sceneId ? null : (
    <div className="tm" data-camada-trama="">
      {narrador && (
        <CamadaDoNarrador mesa={mesa} dados={dados} aberta={aberta} recolhida={recolhida} setRecolhida={setRecolhida} onAbrir={abrir} onFechar={fechar} espera={espera} ocupado={ocupado}
          coisas={coisas} chaveDaLigacao={chaveDaLigacao} onLiberar={(p, d) => void comEspera(() => liberar(p, d))} onRecusar={(p) => void comEspera(() => recusar(p))}
          onDesfazer={(id) => void comEspera(async () => depois(await dados.desfazer(id)))} />
      )}
      {!narrador && <CamadaDoJogador key={m.sceneId} mesa={mesa} dados={dados} estadoDe={estadoDe} />}
      {!narrador && dono && espera[0] && !m.meus.includes(espera[0].token) && (
        <FaixaDaTarefa icone={ICONE_DA_ACAO[espera[0].acao]} nome={espera[0].titulo} dica={espera[0].nome} rotulo="Ver" onFim={() => { m.voltarANarrar(); setAberta(true); }} />
      )}
    </div>
  );
  const conectados = dados.vistas.flatMap((v) => v.sessoes.filter((s) => s.ativa).map((s) => s.token)).join(",");
  const emSessao = useMemo(() => new Set(conectados ? conectados.split(",") : []), [conectados]);
  // A ficha aberta mostra a mesma RAM, Detecção e Rastro.
  const naFicha = JSON.stringify(Object.fromEntries(dados.vistas.flatMap((v) => v.sessoes.flatMap((s) => {
    const ficha = s.ativa ? porId.get(s.token)?.characterId : null;
    return ficha ? [[ficha, { ram: s.ram, ramMax: s.ramMax, deteccao: v.det, limite: CLASSES_TRAMA[v.classe].limite, rastro: s.rastro }]] : [];
  }))));
  useEffect(() => { publicarSessoesDaTrama(JSON.parse(naFicha)); }, [naFicha]);
  useEffect(() => () => publicarSessoesDaTrama({}), []);
  return { camada, aberta: aberta && narrador, alternar, emSessao, dispositivos };
}
