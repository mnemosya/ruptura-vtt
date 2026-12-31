"use client";

/**
 * A Trama nas mãos do narrador: montar a malha, acompanhar quem está em
 * Sessão e liberar cada ação. Portada das pranchetas N2 a N6.
 *
 * O clique na malha abre as peças; o "+" ou um clique numa ponta puxa uma
 * trilha, que é o rastro da mão. A câmera é a do mapa: roda e botão direito.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown, ChevronLeft, Crosshair, Eye, EyeOff, FileText, Link2, LockOpen, Plus, Route, SquareTerminal, Trash2, Undo2, Unplug, X, type LucideIcon } from "lucide-react";
import { CLASSES_TRAMA, RODADAS_DE_UM_MINUTO, type ClasseTramaV12 } from "@/lib/rulesetV12/trama";
import type { MudancaTrama, PedidoNaMesa, TramaDoNarrador } from "../../acoes/tramaActions";
import {
  chave, corteEm, cortarTrilha, direcaoLivre, distancia, dividir, editar, ehDefesa, espacoDe, espacoEm, FAMILIA, FAMILIA_CURTA, gradeDe, ligarTrilha, maisPerto, mesmo,
  moverElemento, niveisDe, nivelEm, novoElemento, novoId, ocupado, pontaDe, ramosDe, rastroDaMao, regioesDe, removerElemento, trecho, trocarClasse, vagaEm, xy,
  type ElementoTrama, type Espaco, type MalhaTrama, type TipoElemento,
} from "../../dominio/trama";
import { desenharTrama, MINI, type NomeDaPeca } from "../../dominio/tramaDesenho";
import { desconectar, emRodadas, limiteDe, marcaDe, mudarDeteccao, restam, type EstadoTrama, type SessaoTrama, type Trama } from "../../dominio/tramaSessao";
import { CampoNome } from "./CampoNome";
import { FaixaDoPedido } from "./FaixaDoPedido";
import { Automatico, Botao, Chevron, Deteccao, Hexagono, IconeHex, ICONE_DA_CLASSE, ICONE_DO_TIPO, JanelaTrama, Mini, Passo, Segmentos, TokenDaRede, useAreaLivre, VERMELHO, type Rosto, type TamanhoDaJanela } from "./pecas";
import { RedeDesenhada, type AparenciaDaPeca, type AvatarNaMalha } from "./RedeDesenhada";
import { useCameraDaMalha, type CameraDaMalha } from "./useCameraDaMalha";

const D = MINI.d;
/** Largura da janela e altura da malha: como ela nasce e o mínimo em que o cabeçalho e o rodapé cabem. */
export const TAMANHO_MONTAR: TamanhoDaJanela = { w: 756, h: 452 };
const MINIMO: TamanhoDaJanela = { w: 756, h: 300 }, BORDAS = 2, CABECA_E_RODAPE = 132, PEDIDO = 72;
/** Peças do menu, na ordem das pranchetas. A Transição nasce do botão Nível. */
const PECAS: [TipoElemento, string][] = [
  ["ent", "Ponto de Acesso"], ["ace", "Acesso"], ["dad", "Dados"], ["reg", "Registros"], ["sis", "Sistema Integrado"], ["uni", "Unidade Autônoma"], ["blo", "Bloqueio"], ["sen", "Sentinela"], ["adm", "Admin"],
];

type Ponto = { x: number; y: number };
/** Trilha sendo desenhada: segue a mão até o próximo clique. */
interface Fio { de: Espaco; rota: Espaco[]; c: Espaco | null; na?: boolean; novo?: boolean; livre?: boolean; fixos?: number; ramo?: Espaco[] }
type Gesto =
  | { t: "move"; id: string; c: Espaco; ramo: Espaco[] | null; rota: Espaco[] | null; moveu: boolean }
  | ({ t: "trilha"; moveu: boolean; toque: "alca" | "espaco" } & Fio)
  | { t: "vazio"; px: number; py: number; moveu: boolean }
  | { t: "toque"; id: string };
interface Menu { c: Espaco; rota?: Espaco[]; solto?: boolean; apaga?: boolean }
interface Tela { gesto: Gesto | null; menu: Menu | null; sobre: string | null; fio: Fio | null; corte: { c: Espaco | null } | null; conexao: boolean; classe: Ponto | null; doc: (Ponto & { base: number }) | null }
const PARADA: Tela = { gesto: null, menu: null, sobre: null, fio: null, corte: null, conexao: false, classe: null, doc: null };

function centrar(m: MalhaTrama, { w: LARGURA, h: ALTURA }: TamanhoDaJanela): CameraDaMalha {
  const ps = [...Object.values(m.els).map((e) => e.c), ...m.trs.flat()].map((c) => xy(c, D));
  if (!ps.length) return { x: LARGURA / 2, y: ALTURA / 2, z: 1 };
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
  return { x: Math.round(LARGURA / 2 - (Math.min(...xs) + Math.max(...xs)) / 2), y: Math.round(ALTURA / 2 + 14 - (Math.min(...ys) + Math.max(...ys)) / 2), z: 1 };
}
/** O fio segue a mão. Enquanto o mouse ainda está onde era o menu, ele vai direto. */
function puxar<F extends Fio>(f: F, c: Espaco, q: Ponto | null, eraMenu: { x: number; y: number; w: number; h: number } | null): F {
  const m = f.novo || f.livre ? eraMenu : null;
  const na = f.na || !m || !q || distancia(c, f.de) <= 1 || q.x < m.x || q.y < m.y || q.x > m.x + m.w || q.y > m.y + m.h;
  return { ...f, c, na, rota: f.na ? rastroDaMao(f.rota, c, f.fixos) : trecho(f.de, c) };
}
const ate = (f: Fio) => (mesmo(f.rota[f.rota.length - 1], f.c!) ? f.rota : rastroDaMao(f.rota, f.c!));

export interface PropsJanelaMontar {
  trama: TramaDoNarrador;
  pedido: PedidoNaMesa | null;
  rodada: number | null;
  ocupado: boolean;
  selecionado: string | null;
  recolhida: boolean;
  tamanho: TamanhoDaJanela;
  onTamanho: (t: TamanhoDaJanela) => void;
  rosto: (token: string, s?: SessaoTrama) => Rosto;
  /** Páginas que podem ser anexadas a um Nó de Dados. */
  documentos: () => Promise<{ id: string; n: string }[]>;
  onSelecionar: (id: string | null) => void;
  onMudar: (fn: (t: Trama) => MudancaTrama | null, semPasso?: boolean) => void;
  onDesfazer: () => void;
  onRecolher: () => void;
  onVoltar: () => void;
  onFechar: () => void;
  onLiberar: (defesa?: number) => void;
  onRecusar: () => void;
  onPorNoMapa: (id: string) => void;
  onLigarAoMapa: (id: string) => void;
}

export function JanelaMontar(p: PropsJanelaMontar) {
  const { trama, pedido, rodada, selecionado: sel, onSelecionar, onMudar, recolhida } = p, { malha, estado } = trama;
  const vp = useRef<HTMLDivElement>(null);
  // O tamanho escolhido volta sozinho quando a tela torna a ter espaço para ele.
  const area = useAreaLivre(p.tamanho !== TAMANHO_MONTAR), cabe = (v: number, max: number, min: number) => Math.max(min, Math.min(v, 2 * Math.floor(max / 2)));
  const largura = cabe(p.tamanho.w, area.direita - area.esquerda - 16, MINIMO.w), altura = cabe(p.tamanho.h, area.base - area.topo - 16 - CABECA_E_RODAPE - (pedido ? PEDIDO : 0), MINIMO.h);
  const quadroW = largura - BORDAS;
  const camera = useCameraDaMalha(vp, () => centrar(malha, { w: quadroW, h: altura })), { cam, camRef, noQuadro } = camera;
  const [tela, setTela] = useState<Tela>(PARADA), telaRef = useRef(tela);
  const por = useCallback((x: Partial<Tela>) => { telaRef.current = { ...telaRef.current, ...x }; setTela(telaRef.current); }, []);
  const malhaRef = useRef(malha), selRef = useRef(sel);
  malhaRef.current = malha; selRef.current = sel;
  const eraMenu = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const [docs, setDocs] = useState<{ id: string; n: string }[] | null>(null);
  const [verSessao, setVerSessao] = useState<string | null>(null);

  // Outra Trama: volta ao centro e larga o que estava na mão.
  const idRef = useRef(trama.id);
  useEffect(() => {
    if (idRef.current === trama.id) return;
    idRef.current = trama.id;
    por(PARADA); camera.por(centrar(malhaRef.current, { w: quadroW, h: altura }), false);
  }, [altura, camera, por, quadroW, trama.id]);
  // O que está no meio da malha continua no meio quando a janela muda de tamanho.
  const quadroAntes = useRef({ w: quadroW, h: altura });
  useLayoutEffect(() => {
    const a = quadroAntes.current;
    if (a.w === quadroW && a.h === altura) return;
    quadroAntes.current = { w: quadroW, h: altura };
    const v = camRef.current;
    camera.por({ ...v, x: v.x + (quadroW - a.w) / 2, y: v.y + (altura - a.h) / 2 }, camera.solta);
  }, [altura, camera, camRef, quadroW]);

  // ── quem está na Trama ────────────────────────────────────────────
  const sessoes = useMemo(() => Object.entries(estado.sessoes).filter(([, s]) => s.ativa || Object.values(s.ctrl).some((c) => restam(c, rodada))), [estado.sessoes, rodada]);
  const ses = sessoes.find(([t]) => t === verSessao) ?? sessoes.find(([, s]) => s.ativa) ?? sessoes[0] ?? null;
  const ativas = useMemo(() => sessoes.filter(([, s]) => s.ativa), [sessoes]), emSessao = ativas.length > 0, comDeteccao = emSessao || estado.det > 0;

  // ── edição ────────────────────────────────────────────────────────
  /** Muda a malha. Devolver `false` desiste sem gravar nada. */
  const editarMalha = useCallback((fn: (m: MalhaTrama) => void | boolean) => {
    onMudar((t) => { let vale = true; const nova = editar(t.malha, (m) => { vale = fn(m) !== false; }); return vale ? { malha: nova } : null; });
  }, [onMudar]);
  const mudarEstado = useCallback((fn: (e: EstadoTrama, t: Trama) => void) => {
    onMudar((t) => { const c: Trama = { ...t, estado: structuredClone(t.estado) }; fn(c.estado, c); return { estado: c.estado }; });
  }, [onMudar]);

  const criar = (t: TipoElemento) => {
    const m = telaRef.current.menu;
    if (!m) return;
    const id = novoId(malha), cd = CLASSES_TRAMA[trama.classe].cd;
    editarMalha((x) => { if (m.rota) ligarTrilha(x, m.rota); x.els[id] = novoElemento(t, m.c, cd); });
    onSelecionar(id);
    por({ ...PARADA, fio: m.solto ? { de: m.c, rota: [m.c], c: null, novo: true } : null });
  };
  /** Trilha sem peça: começa em qualquer espaço e termina onde a mão clicar. */
  const soTrilha = () => {
    const m = telaRef.current.menu;
    if (!m) return;
    if (m.rota) { const r = m.rota; editarMalha((x) => ligarTrilha(x, r)); por(PARADA); }
    else por({ ...PARADA, fio: { de: m.c, rota: [m.c], c: null, livre: true } });
    onSelecionar(null);
  };
  const apagarTrilha = (c: Espaco) => { editarMalha((m) => ramosDe(gradeDe(m), chave(c)).forEach((r) => cortarTrilha(m, r))); por(PARADA); };
  const fecharMenu = () => {
    if (telaRef.current.menu?.rota) { soTrilha(); return; }
    if (telaRef.current.menu) onSelecionar(null);
    por({ menu: null, classe: null, doc: null });
  };
  /** Numa peça ou num espaço a trilha nasce; no vazio, a peça nova segue pedindo destino e o "+" cria outra. */
  const ligar = (f: Fio) => {
    const m = malhaRef.current, g = gradeDe(m), c = f.c!, k = chave(c);
    if (mesmo(c, f.de)) { por({ fio: null, gesto: null }); return; }
    const rota = ate(f), vaga = vagaEm(m, c);
    if (g.em[k] || g.viz[k] || f.livre || (!vaga && !f.novo)) {
      editarMalha((x) => { if (f.ramo) cortarTrilha(x, f.ramo); ligarTrilha(x, rota); });
      por(PARADA);
    } else if (f.novo) por({ fio: { ...f, rota, na: true, fixos: rota.length }, gesto: null });
    else por({ ...PARADA, menu: { c, rota } });
  };

  // ── mão sobre a malha ─────────────────────────────────────────────
  const espacoSob = (q: Ponto) => { const v = camRef.current, r = vp.current; return espacoEm((Math.max(4, Math.min((r?.clientWidth ?? quadroW) - 4, q.x)) - v.x) / v.z, (Math.max(4, Math.min((r?.clientHeight ?? altura) - 4, q.y)) - v.y) / v.z, D); };
  /** Perto de uma peça, o alvo é ela. */
  const alvoSob = (q: Ponto) => {
    const v = camRef.current, x = (q.x - v.x) / v.z, y = (q.y - v.y) / v.z;
    return Object.values(malhaRef.current.els).find((e) => { const a = xy(e.c, D); return !ehDefesa(e.t) && Math.hypot(a[0] - x, a[1] - y) < 26; })?.c ?? espacoSob(q);
  };
  const corteSob = (q: Ponto) => { const v = camRef.current; return corteEm(malhaRef.current, (q.x - v.x) / v.z, (q.y - v.y) / v.z, D); };

  const mao = useRef<Ponto | null>(null), quadro = useRef(0), ritmo = useRef({ inicio: 0, antes: 0 });
  const arrastar = (q: Ponto) => {
    const a = telaRef.current.gesto;
    if (!a || a.t === "vazio" || a.t === "toque") return;
    const c = a.t === "trilha" ? alvoSob(q) : espacoSob(q);
    if (a.c && mesmo(c, a.c)) return;
    if (a.t === "trilha") { if (a.moveu || !mesmo(c, a.de)) por({ gesto: { ...puxar(a, c, null, null), moveu: true } }); return; }
    por({ gesto: { ...a, c, moveu: true, rota: a.ramo ? rastroDaMao(a.rota!, c, a.ramo.length - 1) : null } });
  };
  /** A malha anda quando a mão encosta na borda, como no mapa. */
  const borda = (agora: number) => {
    quadro.current = 0;
    const a = telaRef.current.gesto, q = mao.current, el = vp.current, r = ritmo.current;
    if (!a || !("moveu" in a) || !a.moveu || !q || !el) return;
    const f = (d: number) => Math.min(1, Math.max(0, (46 - d) / 46)), vx = f(q.x) - f(el.clientWidth - q.x), vy = f(q.y) - f(el.clientHeight - q.y);
    if (!vx && !vy) { r.inicio = r.antes = 0; return; }
    if (!r.inicio) r.inicio = r.antes = agora;
    const k = Math.min(1, (agora - r.inicio) / 320) * 620 * Math.min(0.05, (agora - r.antes) / 1000), v = camRef.current;
    r.antes = agora;
    camera.por({ ...v, x: v.x + Math.sign(vx) * vx * vx * k, y: v.y + Math.sign(vy) * vy * vy * k });
    arrastar(q);
    quadro.current = requestAnimationFrame(borda);
  };
  useEffect(() => () => cancelAnimationFrame(quadro.current), []);

  const selecionar = (id: string) => {
    const s = selRef.current;
    if (telaRef.current.conexao && s && id !== s) {
      editarMalha((m) => { const i = m.cons.findIndex((x) => x.includes(id) && x.includes(s)); if (i < 0) m.cons.push([s, id]); else m.cons.splice(i, 1); });
      return;
    }
    onSelecionar(s === id ? null : id); por({ conexao: false });
  };
  const abrirEspaco = (c: Espaco) => por({ menu: { c, apaga: Object.keys(gradeDe(malhaRef.current).viz[chave(c)] ?? {}).length < 3 }, sobre: null });
  const puxarDaPeca = (c: Espaco) => por({ gesto: null, sobre: null, fio: { de: c, rota: [c], na: true, c: null } });

  const apertar = (e: ReactPointerEvent<HTMLDivElement>) => {
    const t = telaRef.current, alvo = e.target as HTMLElement;
    e.stopPropagation();
    if (camera.apertar(e)) { e.currentTarget.setPointerCapture(e.pointerId); por({ sobre: null }); return; }
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = alvo.closest<HTMLElement>("[data-peca]")?.dataset.peca, k = alvo.closest<HTMLElement>("[data-espaco]")?.dataset.espaco, av = alvo.closest<HTMLElement>("[data-avatar]")?.dataset.avatar;
    if (av) { setVerSessao(av); onSelecionar(null); return; }
    if (t.conexao) { if (id) por({ gesto: { t: "toque", id } }); return; }
    if (!t.fio && !t.corte) {
      const m = malhaRef.current;
      if (alvo.closest("[data-alca]") && selRef.current && m.els[selRef.current]) { const de = m.els[selRef.current].c; por({ gesto: { t: "trilha", toque: "alca", de, rota: [de], na: true, c: null, moveu: false } }); return; }
      if (id && m.els[id]) { const ramo = pontaDe(m, id); por({ gesto: { t: "move", id, c: m.els[id].c, ramo, rota: ramo, moveu: false } }); return; }
      if (k) {
        // A ponta solta continua, ou volta por cima e encurta.
        const de = espacoDe(k), g = gradeDe(m), ramo = !g.em[k] && Object.keys(g.viz[k] ?? {}).length === 1 ? ramosDe(g, k)[0].slice().reverse() : null;
        por({ gesto: { t: "trilha", toque: "espaco", de, rota: ramo ?? [de], na: true, c: null, moveu: false, ...(ramo ? { ramo, fixos: ramo.length, livre: true } : {}) } });
        return;
      }
    }
    por({ gesto: { t: "vazio", px: e.clientX, py: e.clientY, moveu: false } });
  };
  const mover = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (camera.mover(e)) return;
    const t = telaRef.current, q = noQuadro(e), a = t.gesto;
    if (a) {
      if (a.t === "toque") return;
      if (a.t === "vazio") { if (!a.moveu && Math.hypot(e.clientX - a.px, e.clientY - a.py) >= 6) por({ gesto: { ...a, moveu: true } }); return; }
      mao.current = q; arrastar(q);
      if (!quadro.current) quadro.current = requestAnimationFrame(borda);
      return;
    }
    if (t.corte) { const c = corteSob(q); if (String(c) !== String(t.corte.c)) por({ corte: { c } }); return; }
    if (t.fio) { const c = alvoSob(q); if (!t.fio.c || !mesmo(c, t.fio.c)) por({ fio: puxar(t.fio, c, q, eraMenu.current) }); return; }
    const s = t.conexao || t.menu || (e.target as HTMLElement).closest("[data-peca],[data-alca],[data-avatar]") ? null : chave(espacoSob(q));
    if (s !== t.sobre) por({ sobre: s });
  };
  const soltar = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pan = camera.soltar(), t = telaRef.current, a = t.gesto, q = noQuadro(e);
    if (pan) { if (!pan.moveu && (t.fio || t.corte)) por({ fio: null, corte: null }); return; }
    mao.current = null; ritmo.current = { inicio: 0, antes: 0 };
    if (!a) return;
    if (a.t === "toque") { por({ gesto: null }); selecionar(a.id); return; }
    if (a.t === "vazio") {
      por({ gesto: null });
      if (a.moveu) return;
      if (t.corte) {
        const c = corteSob(q);
        if (!c) return;
        const id = novoId(malhaRef.current);
        onSelecionar(gradeDe(malhaRef.current).em[chave(c)] ?? id); editarMalha((m) => { dividir(m, c, id); }); por(PARADA);
        return;
      }
      if (t.fio) { ligar(puxar(t.fio, alvoSob(q), q, eraMenu.current)); return; }
      const v = vagaEm(malhaRef.current, espacoSob(q));
      // Em Sessão, clicar fora só solta o que está selecionado.
      if (v && !(emSessao && selRef.current && v.solto)) por({ menu: { c: v.c, solto: v.solto }, sobre: null });
      else if (selRef.current) onSelecionar(null);
      return;
    }
    if (!a.moveu) {
      por({ gesto: null });
      if (a.t === "move") selecionar(a.id); else if (a.toque === "alca") puxarDaPeca(a.de); else abrirEspaco(a.de);
      return;
    }
    if (a.t === "move") {
      const ok = moverElemento(structuredClone(malhaRef.current), a.id, a.c, a.ramo, a.rota);
      if (ok) { editarMalha((m) => moverElemento(m, a.id, a.c, a.ramo, a.rota)); onSelecionar(a.id); }
      por({ gesto: null });
      return;
    }
    // Soltou fora da janela: nada muda.
    const el = vp.current;
    if (!el || q.x < 0 || q.y < 0 || q.x > el.clientWidth || q.y > el.clientHeight) { por({ gesto: null }); return; }
    ligar(a);
  };
  const largar = () => por({ fio: null, corte: null });

  // Esc desfaz o gesto; sem gesto, solta a seleção.
  useEffect(() => {
    if (recolhida) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return;
      const t = telaRef.current;
      if (!t.gesto && !t.menu && !t.fio && !t.corte && !t.conexao && !t.classe && !t.doc && !selRef.current) return;
      e.preventDefault(); e.stopPropagation();
      if (!t.gesto && !t.menu && !t.fio && !t.corte && !t.conexao && !t.classe && !t.doc) onSelecionar(null);
      por(PARADA);
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onSelecionar, por, recolhida]);

  // ── desenho ───────────────────────────────────────────────────────
  const g0 = tela.gesto, movendo = g0?.t === "move" && g0.moveu ? g0 : null, puxando = g0?.t === "trilha" && g0.moveu ? g0 : null;
  const cena = useMemo(() => {
    let m = malha;
    if (movendo) { const n = structuredClone(malha); if (moverElemento(n, movendo.id, movendo.c, movendo.ramo, movendo.rota)) m = n; }
    if (puxando?.ramo) { const r = puxando.ramo; m = editar(m, (n) => cortarTrilha(n, r)); }
    const antes = tela.corte?.c ? niveisDe(m) : null;
    if (tela.corte?.c) { const c = tela.corte.c; m = editar(m, (n) => { dividir(n, c, "novo"); }); }
    const grade = gradeDe(m), nv = niveisDe(m, grade);
    return { malha: m, grade, nv, antes, regioes: regioesDe(m, grade, nv).de };
  }, [malha, movendo, puxando?.ramo, tela.corte?.c]);

  const avatarXY = ativas.map(([, s]) => xy(espacoDe(s.pos), D));
  /** Defesa que divide o espaço com uma peça ou com o avatar fica ao lado. */
  const lugar = (e: ElementoTrama): Ponto => {
    const [x, y] = xy(e.c, D), lados = [[21, -19], [-21, -19], [21, 19], [-21, 19]].map(([a, b]) => ({ x: x + a, y: y + b }));
    const longe = (q: Ponto, d: number) => avatarXY.every((a) => Math.hypot(a[0] - q.x, a[1] - q.y) > d);
    if (!ocupado(cena.malha, e.c)) return longe({ x, y }, 8) ? { x, y } : lados[0];
    return lados.find((q) => longe(q, 36)) ?? lados[0];
  };
  const defesas = Object.entries(cena.malha.els).filter(([, e]) => ehDefesa(e.t)).map(([id, e]) => ({ id, e, ...lugar(e), oculta: !!e.oc && !estado.alerta }));
  const controle = (id: string) => sessoes.map(([, s]) => restam(s.ctrl[id], rodada)).find((n) => n > 0) ?? 0;
  const visto = (id: string) => (emSessao ? Math.max(0, ...ativas.map(([, s]) => s.visto[id] ?? 0)) : 2);
  const nome = (id: string): NomeDaPeca => {
    const e = cena.malha.els[id], marca = marcaDe(estado.nos[id], rodada), c = controle(id), v = visto(id);
    if (c) return { nome: e.n, sub: emRodadas(c), cor: "vv" };
    if (marca) return { nome: e.n, sub: marca.t, cor: marca.cor, aberta: e.t === "blo" && !!estado.nos[id]?.ab };
    if (e.t === "blo") return { nome: e.n, sub: `CD ${e.cd}`, cor: "am" };
    return { nome: e.n, sub: v < 2 ? (v ? "Não identificado" : "Não visto") : e.t === "tra" || FAMILIA_CURTA[e.t] === e.n ? "" : FAMILIA_CURTA[e.t] };
  };
  const aparencia = (id: string): AparenciaDaPeca => {
    const e = cena.malha.els[id], ab = e.t === "blo" && !!estado.nos[id]?.ab;
    const cor = controle(id) ? "ctl" : e.t === "blo" ? (ab ? "bla" : "blo") : "";
    return { classe: `${cor}${sel === id || pedido?.alvo === id ? " sl" : ""}${visto(id) < 2 ? " oc" : ""}${tela.conexao && sel !== id ? " alv" : ""}`, icone: ab ? LockOpen : ICONE_DO_TIPO[e.t], rotulo: e.n };
  };

  // O fantasma do que vai nascer: trilha pontilhada e o "+".
  const fio = puxando ?? (tela.fio?.c && !movendo ? tela.fio : null);
  const vaga = tela.menu ?? (tela.sobre && !g0 && !tela.conexao && !tela.fio && !tela.corte ? vagaEm(malha, espacoDe(tela.sobre)) : null);
  let rota: string[] | null = null, fantasma: { x: number; y: number; passos: Ponto[]; mais: boolean } | null = null;
  const passos = (r: Espaco[], pula: number, corta: boolean) => {
    rota = r.map(chave);
    return r.slice(pula, corta ? -1 : undefined).filter((q) => !cena.grade.viz[chave(q)]).map((q) => { const [x, y] = xy(q, D); return { x, y }; });
  };
  if (fio?.c) { const [x, y] = xy(fio.c, D), k = chave(fio.c); fantasma = { x, y, passos: passos(ate(fio), fio.livre ? 0 : 1, false), mais: !fio.novo && !fio.livre && !cena.grade.em[k] && !cena.grade.viz[k] }; }
  else if (vaga && !(emSessao && sel && !tela.menu && "solto" in vaga && vaga.solto)) { const [x, y] = xy(vaga.c, D), r = "rota" in vaga ? vaga.rota : undefined; fantasma = { x, y, passos: r ? passos(r, 1, true) : [], mais: true }; }
  if (!rota && pedido?.rota) rota = pedido.rota;

  const fixas = Object.fromEntries(Object.entries(cena.malha.els).filter(([, e]) => !ehDefesa(e.t)).map(([id, e]) => [id, { t: e.t, c: e.c, muro: e.muro, nv: nivelEm(cena.nv, e.c) }]));
  const topo = Math.min(...Object.keys(cena.grade.viz).map((k) => xy(espacoDe(k), D)[1]));
  const desenho = desenharTrama({
    medidas: MINI, pecas: fixas, grade: cena.grade, vista: () => true, nome, nivelDe: (c) => nivelEm(cena.nv, c),
    regiaoDe: (c) => cena.regioes[chave(c)] ?? cena.regioes[maisPerto(cena.regioes, c) ?? ""] ?? 0,
    rota: rota ?? undefined, outros: defesas.map((d) => ({ id: d.id, x: d.x, y: d.y, nome: d.e.n, sub: d.oculta ? "Oculta" : "" })),
    topo: Number.isFinite(topo) ? topo : undefined, tituloMin: (14 - cam.y) / cam.z,
  });
  const onde = (id: string): Ponto => { const d = defesas.find((x) => x.id === id); if (d) return d; const [x, y] = xy(cena.malha.els[id].c, D); return { x, y }; };
  desenho.conexoes = cena.malha.cons.map(([a, b]) => { const u = onde(a), v = onde(b); return `M${u.x.toFixed(1)} ${u.y.toFixed(1)}L${v.x.toFixed(1)} ${v.y.toFixed(1)}`; });
  const avatares: AvatarNaMalha[] = ativas.map(([id, s]) => { const [x, y] = xy(espacoDe(s.pos), D); return { id, x, y, rosto: p.rosto(id, s), pulsa: true }; });

  const el = sel ? malha.els[sel] : undefined;
  let alca: Ponto | null = null;
  if (sel && el && !ehDefesa(el.t) && !movendo && !puxando && !tela.menu && !tela.conexao && !tela.fio && !tela.corte) {
    const v = xy(direcaoLivre(malha, sel, !!desenho.emCima[sel]), D), h = Math.hypot(...v), [x, y] = xy(el.c, D);
    alca = { x: x + (v[0] / h) * 38, y: y + (v[1] / h) * 38 };
  }

  // O menu abre perto do espaço, para cima ou para baixo, e nunca sai da tela.
  const menuRef = useRef<HTMLDivElement>(null), [lugarMenu, setLugarMenu] = useState<Ponto | null>(null);
  useLayoutEffect(() => {
    const m = tela.menu, r = vp.current?.getBoundingClientRect(), caixa = menuRef.current;
    if (!m || !r || !caixa) { setLugarMenu(null); return; }
    const v = camRef.current, [x, y] = xy(m.c, D), X = r.left + v.x + x * v.z, Y = r.top + v.y + y * v.z, f = 24 * v.z + 10, w = caixa.offsetWidth, h = caixa.offsetHeight;
    const vemDeBaixo = !!m.rota && xy(m.rota[m.rota.length - 2], D)[1] > y, cima = vemDeBaixo && Y - f - h > 12 ? true : Y + f + h > window.innerHeight - 12;
    const l = { x: Math.max(12, Math.min(window.innerWidth - 12 - w, X - w / 2)), y: Math.max(12, cima ? Y - f - h : Y + f) };
    setLugarMenu(l); eraMenu.current = { x: l.x - r.left, y: l.y - r.top, w, h };
  }, [camRef, tela.menu]);

  // ── rodapé ────────────────────────────────────────────────────────
  const mudaEl = (fn: (e: ElementoTrama) => void) => { const id = sel; if (id) editarMalha((m) => { if (!m.els[id]) return false; fn(m.els[id]); }); };
  const botao = (Icone: LucideIcon, rotulo: string, onClick: (e: React.MouseEvent<HTMLButtonElement>) => void, o: { n?: number; ligado?: boolean; soIcone?: boolean } = {}) => (
    <Botao key={rotulo} className="botao botao--neutro botao--m" aria-pressed={o.ligado === undefined ? undefined : o.ligado} aria-label={rotulo} title={o.soIcone ? rotulo : undefined} onClick={onClick}>
      <Icone size={15} strokeWidth={1.9} aria-hidden />{!o.soIcone && rotulo}{!!o.n && <b>{o.n}</b>}
    </Botao>
  );
  const abrirDocs = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (tela.doc) { por({ doc: null }); return; }
    const r = e.currentTarget.getBoundingClientRect();
    por({ doc: { x: Math.min(r.left, window.innerWidth - 304), y: 0, base: window.innerHeight - r.top + 8 } });
    void p.documentos().then(setDocs);
  };
  const rodapeDaPeca = () => {
    if (!sel || !el) return null;
    const blo = el.t === "blo", def = ehDefesa(el.t), aberto = !!estado.nos[sel]?.ab, alvoSes = ativas.length > 0 && !def && visto(sel) < 2;
    const abrir = (v: boolean) => mudarEstado((e) => { const n = (e.nos[sel] ??= {}); if (v) n.ab = 1; else delete n.ab; });
    return (
      <div className="fxa">
        <IconeHex icone={blo && aberto ? LockOpen : ICONE_DO_TIPO[el.t]} tamanho={17} className={blo && !aberto ? "am" : def ? "dg" : ""} />
        <span style={{ width: 158 }}>
          <CampoNome key={sel} className="p" style={{ width: 166 }} valor={el.n} rotulo="Nome" onGravar={(v) => mudaEl((e) => { e.n = v; })} />
          {FAMILIA[el.t] !== el.n && <small>{FAMILIA[el.t]}</small>}
        </span>
        {el.cd != null && <span className="stp"><em>CD</em><Passo rotulo="a CD" menos={() => mudaEl((e) => { e.cd = Math.max(1, e.cd! - 1); })} mais={() => mudaEl((e) => { e.cd = Math.min(60, e.cd! + 1); })} min={el.cd <= 1}><b>{el.cd}</b></Passo></span>}
        {blo && (emSessao || aberto) && (
          <span className="seg">
            <Botao aria-pressed={!aberto} onClick={() => aberto && abrir(false)}>Ativo</Botao>
            <Botao aria-pressed={aberto} onClick={() => !aberto && abrir(true)}>Superado</Botao>
          </span>
        )}
        {blo && !emSessao && !aberto && <Botao className="swv" aria-pressed={!!el.muro} onClick={() => mudaEl((e) => { if (e.muro) delete e.muro; else e.muro = true; })}><i />Divide níveis</Botao>}
        {el.t === "ent" && botao(SquareTerminal, el.ponto ? "Mudar no mapa" : "Pôr no mapa", () => p.onPorNoMapa(sel))}
        {(el.t === "sis" || el.t === "uni") && botao(Crosshair, "Ligar ao mapa", () => p.onLigarAoMapa(sel), { n: el.liga?.length })}
        {el.t === "dad" && botao(FileText, el.doc?.n || "Anexar documento", abrirDocs, { ligado: !!tela.doc })}
        {def && botao(el.oc && !estado.alerta ? EyeOff : Eye, el.oc && !estado.alerta ? "Oculta" : "À vista", () => mudaEl((e) => { if (e.oc) delete e.oc; else e.oc = true; }), { ligado: !el.oc || estado.alerta })}
        {alvoSes && botao(Eye, "Revelar", () => mudarEstado((e) => { for (const [t] of ativas) if (e.sessoes[t]) e.sessoes[t].visto[sel] = 2; }))}
        {el.t !== "ent" && el.t !== "tra" && botao(Link2, "Conexão", () => por({ conexao: !tela.conexao, fio: null }), { n: malha.cons.filter((x) => x.includes(sel)).length, ligado: tela.conexao, soIcone: emSessao })}
        <span className="vao" />
        <Mini rotulo="Remover" icone={Trash2} tamanho={16} onClick={() => { const id = sel; editarMalha((m) => removerElemento(m, id)); onSelecionar(null); por(PARADA); }} />
      </div>
    );
  };
  const automatico = <Automatico ligado={trama.auto} onMudar={() => onMudar((t) => ({ auto: !t.auto }), true)} />;
  const rodape = () => {
    if (tela.fio || tela.corte) return (
      <div className="fxa">
        <small style={{ margin: 0, lineHeight: 1.7, whiteSpace: "normal" }}>{tela.corte ? "Clique na trilha onde o próximo nível começa." : tela.fio?.novo ? "Desenhe o caminho e clique onde a trilha se liga." : "Desenhe o caminho e clique onde a trilha termina."}</small>
        <span className="vao" /><Botao className="botao botao--neutro botao--outline botao--m" onClick={largar}>{tela.fio?.novo ? "Deixar solta" : "Cancelar"}</Botao>
      </div>
    );
    if (el) return rodapeDaPeca();
    if (!ses) return <div className="fxa"><small style={{ margin: 0, lineHeight: 1.7, whiteSpace: "normal" }}>Clique na malha para pôr algo.</small><span className="vao" />{automatico}</div>;
    const [token, s] = ses, c = Math.max(0, ...Object.values(s.ctrl).map((x) => restam(x, rodada)));
    return (
      <div className="fxa" style={{ gap: 11 }}>
        <span className="mtk" style={{ width: 52, height: 52, margin: "0 -6px" }}><TokenDaRede rosto={p.rosto(token, s)} /></span>
        <span style={{ marginRight: 8 }}><b className="quem">{s.nome}</b><small>{s.ativa ? `Nível ${nivelEm(cena.nv, espacoDe(s.pos))}` : "Fora da Trama"}</small></span>
        <span className="val"><b>{s.ram}<small>/{s.ramMax}</small></b><span>RAM</span></span>
        <span className="val" style={{ marginLeft: 6 }}><b>{s.rastro}</b><span>Rastro</span></span>
        {c > 0 && <span className="val" style={{ marginLeft: 6 }}><Segmentos className="ci p" total={RODADAS_DE_UM_MINUTO} cheios={c} /><span>Controle</span></span>}
        <span className="vao" />{automatico}
        <Botao className="botao botao--vermelho botao--outline botao--m" aria-label="Encerrar Sessão" onClick={() => mudarEstado((e) => { if (e.sessoes[token]) desconectar(e.sessoes[token]); })}><Unplug size={15} strokeWidth={1.9} aria-hidden />Encerrar</Botao>
      </div>
    );
  };

  const limite = limiteDe(trama), classe = CLASSES_TRAMA[trama.classe];
  return (
    <>
      <JanelaTrama rotulo="Trama" largura={recolhida ? 528 : largura} testId="trama-janela" redimensiona={recolhida ? undefined : { altura, minimo: MINIMO, onMudar: p.onTamanho }} cabeca={(cab) => (
        <div {...cab} style={{ height: 58, padding: "0 14px 0 12px", gap: 6 }}>
          {!recolhida && <Mini rotulo="Todas as Tramas" icone={ChevronLeft} tamanho={17} onClick={p.onVoltar} />}
          <CampoNome key={trama.id} valor={trama.nome} rotulo="Nome da Trama" style={{ flex: 1 }} onGravar={(v) => onMudar(() => ({ nome: v }))} />
          {!recolhida && <Botao className="botao botao--neutro botao--m" aria-pressed={!!tela.corte} onClick={() => { onSelecionar(null); por({ ...PARADA, corte: tela.corte ? null : { c: null } }); }}><Plus size={13} strokeWidth={2.8} aria-hidden />Nível</Botao>}
          {!recolhida && !comDeteccao && (
            <Botao className="botao botao--neutro botao--m" aria-haspopup="menu" aria-expanded={!!tela.classe} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); por({ classe: tela.classe ? null : { x: Math.min(r.left, window.innerWidth - 312), y: r.bottom + 8 } }); }}>
              {classe.nome}<b>CD {classe.cd}</b><ChevronDown size={12} strokeWidth={2.6} aria-hidden />
            </Botao>
          )}
          {comDeteccao && <Deteccao det={estado.det} limite={limite} alerta={estado.alerta} passo={recolhida ? undefined : (d) => mudarEstado((_, t) => mudarDeteccao(t, d))} />}
          {trama.temDesfazer && !recolhida && (
            <Botao className="jf-mini cd" style={{ marginLeft: 6 }} aria-label="Desfazer" onClick={() => { por(PARADA); p.onDesfazer(); }} data-testid="trama-desfazer"><Undo2 size={17} strokeWidth={2} aria-hidden /><span className="di2">Desfazer</span></Botao>
          )}
          <Botao className="jf-mini" aria-expanded={!recolhida} aria-label={recolhida ? "Expandir" : "Recolher"} onClick={() => { por(PARADA); p.onRecolher(); }}><Chevron recolhida={recolhida} /></Botao>
          <Mini rotulo="Fechar" icone={X} onClick={p.onFechar} />
        </div>
      )}>
        {!recolhida && (
          <div ref={vp} className="vp" style={{ height: altura }} data-testid="trama-malha" onPointerDown={apertar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => { camera.soltar(); mao.current = null; por({ gesto: null }); }}
            onPointerLeave={() => { if (telaRef.current.sobre) por({ sobre: null }); }} onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => { // pelo teclado; o mouse já foi tratado ao soltar
              if (e.detail !== 0) return;
              const alvo = e.target as HTMLElement, id = alvo.closest<HTMLElement>("[data-peca]")?.dataset.peca, k = alvo.closest<HTMLElement>("[data-espaco]")?.dataset.espaco;
              if (id) selecionar(id); else if (k) abrirEspaco(espacoDe(k)); else if (el && alvo.closest("[data-alca]")) puxarDaPeca(el.c);
            }}>
            <RedeDesenhada desenho={desenho} medidas={MINI} cam={cam} parada aparencia={aparencia} avatares={avatares} nivelNovo={cena.antes ? (c) => cena.antes![chave(c)] !== cena.nv[chave(c)] : undefined}>
              {defesas.map((d) => (
                <div key={d.id} style={{ display: "contents" }}>
                  <Botao className={`df${sel === d.id ? " sl" : ""}${d.oculta ? " oc" : ""}`} style={{ left: d.x, top: d.y, ["--k" as string]: VERMELHO }} data-peca={d.id} aria-label={d.e.n}>
                    <TokenDaRede rosto={{ sigla: d.e.t === "sen" ? "SE" : "AD", nome: d.e.n, cor: VERMELHO, defesa: true }} />
                  </Botao>
                  <div className={`rot${desenho.emCima[d.id] ? " cima" : ""}`} style={{ left: d.x, top: d.y + (desenho.emCima[d.id] ? -30 : 30) }}><b>{d.e.n}</b>{d.oculta && <small>Oculta</small>}</div>
                </div>
              ))}
              {alca && <Botao className="alc" style={{ left: alca.x, top: alca.y }} data-alca="" aria-label="Puxar uma trilha"><Hexagono /><Plus size={13} strokeWidth={3.2} aria-hidden /></Botao>}
              {fantasma?.passos.map((q, i) => <div key={i} className="fan p" style={{ left: q.x, top: q.y }}><Hexagono /></div>)}
              {fantasma?.mais && <div className="fan" style={{ left: fantasma.x, top: fantasma.y }}><Hexagono /><Plus size={18} strokeWidth={2.6} aria-hidden /></div>}
            </RedeDesenhada>
          </div>
        )}
        {!recolhida && rodape()}
        {pedido && <FaixaDoPedido key={pedido.id} trama={trama} pedido={pedido} rodada={rodada} curta={recolhida} ocupado={p.ocupado} onLiberar={p.onLiberar} onRecusar={p.onRecusar} />}
      </JanelaTrama>

      {(tela.menu || tela.classe || tela.doc) && <div className="fecha-pop" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); fecharMenu(); }} onContextMenu={(e) => e.preventDefault()} />}
      {tela.menu && (
        <div ref={menuRef} className="pop" role="menu" data-testid="trama-pecas" style={{ left: lugarMenu?.x ?? 0, top: lugarMenu?.y ?? 0, visibility: lugarMenu ? undefined : "hidden" }}>
          <div className="jb"><div className="ji">
            <div className="qt">
              {PECAS.map(([t, n]) => { const Icone = ICONE_DO_TIPO[t]; return <Botao key={t} className="tile" role="menuitem" data-tipo={t} onClick={() => criar(t)}><Icone size={21} strokeWidth={1.6} aria-hidden />{n}</Botao>; })}
              <Botao className="tile" role="menuitem" onClick={soTrilha}><Route size={21} strokeWidth={1.6} aria-hidden />{tela.menu.rota ? "Só a trilha" : "Trilha"}</Botao>
            </div>
            {tela.menu.apaga && <div style={{ display: "flex", gap: 6, padding: "0 12px 12px" }}><Botao className="botao botao--vermelho botao--outline botao--m botao--largo" role="menuitem" onClick={() => apagarTrilha(tela.menu!.c)}><Trash2 size={15} strokeWidth={1.9} aria-hidden />Apagar trilha</Botao></div>}
          </div></div>
        </div>
      )}
      {tela.classe && (
        <div className="pop" role="menu" style={{ left: tela.classe.x, top: tela.classe.y, width: 300 }}><div className="jb"><div className="ji">
          {(Object.keys(CLASSES_TRAMA) as ClasseTramaV12[]).map((c) => (
            <Botao key={c} className="md" style={{ minHeight: 58, padding: "0 16px" }} role="menuitem" onClick={() => { onMudar((t) => (t.classe === c ? null : { classe: c, malha: trocarClasse(t.malha, t.classe, c) })); por({ classe: null }); }}>
              <IconeHex icone={ICONE_DA_CLASSE[c]} traco={1.7} /><span><b>{CLASSES_TRAMA[c].nome}</b><small>CD {CLASSES_TRAMA[c].cd}</small></span>
              <span className="q"><span>{Array.from({ length: CLASSES_TRAMA[c].limite }, (_, i) => <i key={i} />)}</span></span>
            </Botao>
          ))}
        </div></div></div>
      )}
      {tela.doc && (
        <div className="pop" role="menu" style={{ left: tela.doc.x, bottom: tela.doc.base, width: 292 }}><div className="jb"><div className="ji rolavel" style={{ maxHeight: 336 }}>
          {docs?.map((d) => (
            <Botao key={d.id} className="md" style={{ minHeight: 54, padding: "0 16px" }} role="menuitemcheckbox" aria-checked={el?.doc?.id === d.id} onClick={() => { mudaEl((e) => { e.doc = e.doc?.id === d.id ? null : d; }); por({ doc: null }); }}>
              <IconeHex icone={FileText} tamanho={17} traco={1.7} /><span><b>{d.n}</b></span>
            </Botao>
          ))}
          {docs && !docs.length && <div className="rotg" style={{ boxShadow: "none", padding: "18px 16px" }}>Nenhum documento</div>}
        </div></div></div>
      )}
    </>
  );
}
