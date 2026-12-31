"use client";

/**
 * A luz da cena na mesa: o que está guardado, o que o narrador está mexendo
 * agora e onde está a luz de cada token que carrega uma.
 *
 * Arrastar um foco ou correr um controle muda só o rascunho, que as camadas
 * do mapa e a barra escutam sozinhas: a mesa não redesenha a cada passo, e o
 * servidor recebe só o resultado.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { grausDaDirecao } from "../../dominio/direcao";
import type { MovimentoVisualToken } from "../../dominio/animacaoToken";
import type { PontoAxial } from "../../dominio/escalaMapa";
import { type Foco, iluminar, type LuzDaCena, luzEmUso, levarDosJogadores, mudarSalas, type LuzDeSala, type Planta, plantaDaLuz, type TokenNaLuz } from "../../dominio/luz";
import type { AberturaParede, ParedeCena } from "../../dominio/paredes";
import { dentroDaSala, meioDaSala, type Sala, salasFechadas } from "../../dominio/salas";
import { type P, paraMundo } from "../../dominio/visao";
import type { Comando } from "../../ferramentas/controlador";
import { useLugarDaLuz } from "../../mapa/useLugarDaLuz";

export type ModeloDeFoco = Omit<Foco, "id" | "pontos">;
/** O que a barra de cima ajusta. */
export type EscolhaDaLuz =
  | { tipo: "sala"; ponto: PontoAxial }
  | { tipo: "todas" }
  | { tipo: "fora" }
  | { tipo: "foco"; id: string }
  /** À espera do clique que põe o foco; na linha, os pontos já marcados. */
  | { tipo: "colocar"; modelo: ModeloDeFoco; pontos: PontoAxial[] };
export interface SalaClicavel { sala: Sala; dentro: P; chave: string; longa: boolean }
export type Mudanca = (l: LuzDaCena) => LuzDaCena;
export type AjusteDeSala = Partial<Omit<LuzDeSala, "ponto">>;

/** Um valor que muda a cada quadro sem passar pela mesa. */
export interface RascunhoDaLuz { ler: () => LuzDaCena | null; por: (l: LuzDaCena | null) => void; ouvir: (f: () => void) => () => void }
function criarRascunho(): RascunhoDaLuz {
  let valor: LuzDaCena | null = null;
  const ouvintes = new Set<() => void>();
  return {
    ler: () => valor,
    por: (l) => { if (l === valor) return; valor = l; for (const f of ouvintes) f(); },
    ouvir: (f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  };
}
const nada = () => null;
export const useLuzAoVivo = (rascunho: RascunhoDaLuz, valor: LuzDaCena): LuzDaCena => useSyncExternalStore(rascunho.ouvir, rascunho.ler, nada) ?? valor;

type TokenDaCena = { id: string; q: number; r: number; offsetQ: number; offsetR: number; direcao?: number | null; visivel: boolean };
/** Parado este tanto, o controle grava. */
const ESPERA_GRAVAR = 250;
/** Mexidas seguidas no mesmo controle valem um desfazer só. */
const MESMO_GESTO = 900;
/** A luz que volta ao normal ainda termina de acender antes de sair do mapa. */
const DESPEDIDA = 450;
const SEM_SALAS: Sala[] = [], SEM_TOKENS: TokenDaCena[] = [];
const PLANTA_VAZIA: Planta = { salas: [], vaos: [] };

export function useLuzDaCena({ cenaId, valor, paredes, aberturas, tokens = SEM_TOKENS, movimentos, aberta, autorId, ler, gravar, registrar }: {
  cenaId: string | undefined;
  valor: LuzDaCena;
  paredes: readonly ParedeCena[];
  aberturas: readonly AberturaParede[];
  tokens: readonly TokenDaCena[] | undefined;
  movimentos: ReadonlyMap<string, MovimentoVisualToken>;
  /** A ferramenta Luz está na mão do narrador. */
  aberta: boolean;
  autorId: string;
  /** O que vale agora, sem esperar a mesa redesenhar. */
  ler: () => LuzDaCena;
  gravar: (l: LuzDaCena) => Promise<void>;
  registrar: (c: Comando) => void;
}) {
  const [rascunho] = useState(criarRascunho);
  const [escolha, setEscolha] = useState<EscolhaDaLuz | null>(null);
  /** O foco que está sendo arrastado no mapa: as barras saem da frente. */
  const [puxando, setPuxando] = useState<string | null>(null);
  const emUso = luzEmUso(valor);

  // Uma cena que ganha a primeira luz escurece aos poucos; ao voltar ao normal, acende antes de a camada sair.
  const [vista, setVista] = useState<{ cena: string | undefined; acesaAntes: boolean } | null>(null);
  const [cenaPronta, setCenaPronta] = useState<string | undefined>(undefined);
  const precisa = emUso || aberta;
  useEffect(() => {
    if (precisa) { setVista((v) => v?.cena === cenaId ? v : { cena: cenaId, acesaAntes: cenaPronta === cenaId }); return; }
    setCenaPronta(cenaId);
    const t = window.setTimeout(() => setVista(null), DESPEDIDA);
    return () => window.clearTimeout(t);
  }, [precisa, cenaId, cenaPronta]);
  const montada = vista?.cena === cenaId ? vista : precisa ? { cena: cenaId, acesaAntes: cenaPronta === cenaId } : null;

  const comPlanta = montada !== null;
  const salas = useMemo(() => comPlanta ? salasFechadas(paredes) : SEM_SALAS, [comPlanta, paredes]);
  const planta = useMemo(() => comPlanta ? plantaDaLuz(salas, paredes, aberturas) : PLANTA_VAZIA, [comPlanta, salas, paredes, aberturas]);
  const clicaveis = useMemo<SalaClicavel[]>(() => planta.salas.map((s) => ({ sala: s.sala, chave: s.chave, longa: s.longa, dentro: meioDaSala(s.sala) })), [planta]);

  const comLuz = useMemo(() => {
    const ids = new Set([...valor.runica, ...valor.tatica, ...valor.focos.flatMap((f) => f.token ?? [])]);
    return ids.size ? tokens.filter((t) => ids.has(t.id)) : SEM_TOKENS;
  }, [valor, tokens]);
  const lugares = useLugarDaLuz(comLuz, movimentos);
  const tokensNaLuz = useMemo<TokenNaLuz[]>(() => comPlanta ? tokens.map((t) => ({
    id: t.id, centro: paraMundo(lugares.get(t.id) ?? { q: t.q + t.offsetQ, r: t.r + t.offsetR }), direcao: grausDaDirecao(t.direcao), visivel: t.visivel,
  })) : [], [comPlanta, tokens, lugares]);
  const il = useMemo(() => iluminar(valor, planta, tokensNaLuz), [valor, planta, tokensNaLuz]);

  // ── Mexer ──
  const agora = useRef({ ler, gravar, registrar, autorId, cenaId });
  useLayoutEffect(() => { agora.current = { ler, gravar, registrar, autorId, cenaId }; });
  const gesto = useRef<{ nome: string; ate: number; passo: { antes: LuzDaCena; depois: LuzDaCena } } | null>(null);
  /** O que valia quando o rascunho abriu. */
  const base = useRef<LuzDaCena | null>(null);
  const pendente = useRef<{ rotulo: string; nome: string; espera: number } | null>(null);
  // O rascunho sai quando o que ele mostrava virou o que vale.
  useLayoutEffect(() => { if (rascunho.ler() === valor) rascunho.por(null); }, [rascunho, valor]);

  /** Muda e grava. `nome`: mexidas seguidas com o mesmo nome se desfazem juntas. */
  const mexer = useCallback((mudar: Mudanca, rotulo: string, nome?: string) => {
    const a = agora.current;
    if (pendente.current) { window.clearTimeout(pendente.current.espera); pendente.current = null; }
    const antes = a.ler(), r = rascunho.ler();
    // Um jogador pode ter usado a lanterna ou o interruptor enquanto o rascunho estava aberto.
    const depois = mudar(r ? levarDosJogadores(r, base.current ?? antes, antes) : antes);
    if (JSON.stringify(depois) === JSON.stringify(antes)) { rascunho.por(null); return; }
    if (rascunho.ler()) rascunho.por(depois);
    void a.gravar(depois);
    const g = gesto.current, t = performance.now();
    if (nome && g?.nome === nome && t < g.ate) { g.passo.depois = depois; g.ate = t + MESMO_GESTO; return; }
    const passo = { antes, depois }, cena = a.cenaId;
    gesto.current = nome ? { nome, ate: t + MESMO_GESTO, passo } : null;
    const voltar = (alvo: LuzDaCena, deixou: LuzDaCena) => {
      if (agora.current.cenaId !== cena) return Promise.resolve();
      // O que os jogadores acenderam ou apagaram depois deste passo continua como está.
      const l = levarDosJogadores(alvo, deixou, agora.current.ler());
      gesto.current = null;
      rascunho.por(null);
      return agora.current.gravar(l);
    };
    a.registrar({ rotulo, autorId: a.autorId, executar: () => voltar(passo.depois, passo.antes), desfazer: () => voltar(passo.antes, passo.depois) });
  }, [rascunho]);
  const soltar = useCallback(() => {
    const p = pendente.current;
    if (p) mexer((l) => l, p.rotulo, p.nome);
  }, [mexer]);
  /** Muda só na tela de quem mexe; grava quando a mão para. */
  const aoVivo = useCallback((mudar: Mudanca, rotulo: string, nome: string) => {
    if (pendente.current && pendente.current.nome !== nome) soltar();
    if (!rascunho.ler()) base.current = agora.current.ler();
    rascunho.por(mudar(rascunho.ler() ?? agora.current.ler()));
    window.clearTimeout(pendente.current?.espera);
    pendente.current = { rotulo, nome, espera: window.setTimeout(soltar, ESPERA_GRAVAR) };
  }, [rascunho, soltar]);
  const ajustarSalas = useCallback((alvos: readonly SalaClicavel[], mudar: (s: Omit<LuzDeSala, "ponto">) => AjusteDeSala) => (l: LuzDaCena) => mudarSalas(l, alvos, mudar), []);

  // Trocar de ferramenta ou de cena larga o que estava aberto e guarda a última mexida.
  useEffect(() => {
    if (!aberta) return;
    return () => { soltar(); rascunho.por(null); setEscolha(null); };
  }, [aberta, cenaId, soltar, rascunho]);
  const sumiu = escolha?.tipo === "foco" && !valor.focos.some((f) => f.id === escolha.id);
  useEffect(() => { if (sumiu) setEscolha(null); }, [sumiu]);

  const salaEscolhida = escolha?.tipo === "sala" ? clicaveis.find((c) => dentroDaSala(paraMundo(escolha.ponto), c.sala)) ?? null : null;
  return { valor, rascunho, escolha: sumiu ? null : escolha, setEscolha, puxando, setPuxando, salaEscolhida, montada, planta, salas: clicaveis, tokensNaLuz, lugares, il, mexer, aoVivo, ajustarSalas };
}
export type LuzNaMesa = ReturnType<typeof useLuzDaCena>;
