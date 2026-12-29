"use client";

/**
 * A tela de quem está em Sessão: a malha no lugar do mapa, o cartão de cada
 * peça e a barra com RAM, Rastro e Protocolos. Portada de T2 a T5.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ChevronUp, LogOut, Map as IconeMapa, Menu, Undo2 } from "lucide-react";
import { CLASSES_TRAMA } from "@/lib/rulesetV12/trama";
import type { AcaoDoOperador, PedidoNaMesa, TramaDoJogador } from "../../acoes/tramaActions";
import { espacoDe, xy } from "../../dominio/trama";
import { avancar, cartaoDe, controleDe, opcao, perto, rotaAoEspaco, rotaPara, type Olhar, type OpcaoDaPeca } from "../../dominio/tramaDoOperador";
import { GRANDE } from "../../dominio/tramaDesenho";
import { emEspacos, type OrdemTrama } from "../../dominio/tramaSessao";
import { Caixa } from "../../combate/Cartao";
import { LinhaDaTrama } from "./CartaoDaTrama";
import { CartaoDaPeca } from "./CartaoDaPeca";
import { JanelaControle } from "./JanelaControle";
import { limitesDaMalha, MalhaVista, useAvatarAndando } from "./MalhaVista";
import type { OrdemPossivel } from "./ordens";
import { Botao, Custo, Deteccao, ICONE_DA_ACAO, useAreaLivre, type Rosto } from "./pecas";
import { useCameraDaMalha, type CameraDaMalha } from "./useCameraDaMalha";

const D = GRANDE.d, LARGURA_DO_CARTAO = 372;
/** A barra fica no meio, desvia do relógio da campanha e perde os rótulos quando o painel aperta a tela. */
function useLugarDaBarra(meio: number, dir: number, x0: number) {
  const ref = useRef<HTMLDivElement>(null), larga = useRef(0), [em, setEm] = useState({ x: meio + 22, curta: false });
  const medir = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, relogio = document.querySelector(".rv-tempo-chip:not(.rv-contexto-cena)")?.getBoundingClientRect();
    setEm((a) => {
      if (!a.curta) larga.current = w;
      const de = relogio && relogio.width ? relogio.right - x0 + 14 : 14, ate = dir - 14, curta = larga.current > ate - de, cabe = curta ? (a.curta ? w : 0) : larga.current;
      const x = Math.round(Math.max(de + cabe / 2, Math.min(ate - cabe / 2, meio + 22)));
      return a.x === x && a.curta === curta ? a : { x, curta };
    });
  }, [meio, dir, x0]);
  useLayoutEffect(() => {
    medir();
    const obs = new ResizeObserver(medir), relogio = document.querySelector(".rv-tempo-chip:not(.rv-contexto-cena)");
    if (ref.current) obs.observe(ref.current);
    if (relogio) obs.observe(relogio);
    return () => obs.disconnect();
  }, [medir]);
  return { ref, ...em };
}
type Hov = { e: string } | { c: string } | null;
const SAIDAS = [["desligar", "Mantém o progresso e os Comandos ativos"], ["desplugar", "Aciona a Detecção, encerra os Comandos, 1d8 psíquico"]] as const;

export function TelaDaTrama({ trama: v, olhar: o, rosto, pedido, ocupado, controle, ordens, monitor, mirando, onOrdem, onControle, agir, onMapa, onMenu }: {
  trama: TramaDoJogador; olhar: Olhar; rosto: Rosto; pedido: PedidoNaMesa | null; ocupado: boolean;
  /** Nó com a janela de controle aberta. */
  controle: string | null; ordens: readonly OrdemPossivel[]; monitor?: ReactNode; mirando?: string | null; onOrdem: (titulo: string, ordem: OrdemTrama) => void; onControle: (no: string | null) => void;
  agir: (a: Omit<AcaoDoOperador, "titulo"> & { titulo: string }) => void;
  onMapa: () => void; onMenu: (botao: HTMLElement) => void;
}) {
  const { s } = o, area = useAreaLivre(), quadro = useRef<HTMLDivElement>(null), parado = ocupado || !!pedido;
  const [sel, setSel] = useState<string | null>(null), [hov, setHov] = useState<Hov>(null), [sair, setSair] = useState(false), [mexendo, setMexendo] = useState(false);
  const [tam, setTam] = useState({ x: 0, y: 0, w: 1440, h: 900 });
  useLayoutEffect(() => {
    const el = quadro.current;
    if (!el) return;
    const medir = () => { const r = el.parentElement!.getBoundingClientRect(); setTam((t) => (t.x === r.left && t.y === r.top && t.w === r.width && t.h === r.height ? t : { x: r.left, y: r.top, w: r.width, h: r.height })); };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el.parentElement!);
    return () => obs.disconnect();
  }, []);
  /** Bordas da área livre, dentro da tela da Trama. */
  const esq = Math.max(0, area.esquerda - tam.x), dir = Math.min(tam.w, area.direita - tam.x), meio = (esq + dir) / 2;
  const aberto = controle ? controleDe(o, controle) : null, barra = useLugarDaBarra(meio, dir, tam.x);
  useEffect(() => { if (controle && !aberto) onControle(null); }, [controle, aberto, onControle]);

  // ── câmera ────────────────────────────────────────────────────────
  const camera = useCameraDaMalha(quadro, { x: 720, y: 450, z: 1 }), { solta, setSolta } = camera;
  useEffect(() => { setSolta(false); }, [s.pos, setSolta]);
  const avatar = useAvatarAndando(o.g, s.pos);
  const lim = useMemo(() => limitesDaMalha(o, D), [o]);
  const [ax, ay] = xy(espacoDe(s.pos), D);
  const enquadre = (): CameraDaMalha => {
    const e = esq + 88, d = aberto ? dir - 564 : dir - 88, cx = (e + d) / 2, cy = tam.h / 2 + 2;
    // Cabe inteira: fica no meio. Não cabe: acompanha o avatar.
    const eixo = (a: number, b: number, cabe: number, av: number) => (b - a <= cabe ? (a + b) / 2 : Math.max(a + cabe / 2, Math.min(b - cabe / 2, av)));
    return { x: Math.round(cx - eixo(lim.x0, lim.x1, d - e - 190, ax)), y: Math.round(cy - eixo(lim.y0, lim.y1, tam.h - 330, ay)), z: 1 };
  };
  const base = solta ? camera.cam : enquadre();
  const el = sel ? s.els[sel] : undefined, [ex, ey] = el ? xy(el.c, D) : [0, 0];
  /** O cartão abre do lado em que o avatar não está, e a malha dá espaço para ele. */
  const fuga = el && ax > ex && ax - ex < 420 && Math.abs(ay - ey) < 260 ? "direita" as const : "esquerda" as const;
  const cam = !el ? base : { ...base, x: fuga === "esquerda" ? Math.min(base.x, dir - 88 - LARGURA_DO_CARTAO - (ex + 48) * base.z) : Math.max(base.x, esq + 88 + LARGURA_DO_CARTAO - (ex - 48) * base.z) };
  // O gesto começa do quadro que está na tela.
  useLayoutEffect(() => { camera.camRef.current = cam; });
  const camAntes = useRef(camera.cam);
  useEffect(() => { if (camAntes.current !== camera.cam) { camAntes.current = camera.cam; setSel(null); setHov(null); } }, [camera.cam]);

  // ── ações ─────────────────────────────────────────────────────────
  useEffect(() => { if (sel && !s.els[sel]) setSel(null); }, [sel, s.els]);
  const pedidoId = pedido?.id;
  useEffect(() => { if (pedidoId) { setSel(null); setSair(false); setHov(null); } }, [pedidoId]);
  const escolher = (x: OpcaoDaPeca, texto?: string) => {
    if (x.acao === "controle") { setSel(null); onControle(x.alvo ?? null); return; }
    if (parado || x.falta) return;
    setSel(null);
    agir({ acao: x.acao, titulo: x.titulo, alvo: x.alvo, rota: x.rota, texto });
  };
  const andar = useCallback((k: string) => {
    const r = rotaAoEspaco(o, k);
    if (r && r.length > 1 && !parado) agir({ acao: "avancar", titulo: avancar(r).titulo, rota: avancar(r).rota });
  }, [agir, o, parado]);
  const abrir = (id: string) => { setSel(sel === id ? null : id); setHov(null); setSair(false); onControle(null); };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest?.("input,textarea,select,[contenteditable=true]") || document.querySelector('[aria-modal="true"]')) return;
      if (e.key === "Escape") { if (sel || sair) { e.preventDefault(); e.stopPropagation(); setSel(null); setSair(false); } return; }
      // Com o mapa coberto, os atalhos das ferramentas dele não valem.
      if (!e.metaKey && !e.ctrlKey && !["Tab", "Enter", " "].includes(e.key) && (alvo === document.body || !!alvo?.closest?.(".tm"))) e.stopPropagation();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [sel, sair]);

  // ── mão ───────────────────────────────────────────────────────────
  const apertar = (e: ReactPointerEvent<HTMLDivElement>) => { if (camera.apertar(e)) { e.currentTarget.setPointerCapture(e.pointerId); setMexendo(true); setHov(null); } };
  const mover = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (camera.mover(e)) return;
    const a = e.target as HTMLElement, id = a.closest<HTMLElement>("[data-peca]")?.dataset.peca, c = a.closest<HTMLElement>("[data-espaco]")?.dataset.espaco;
    setHov((h) => (id ? (h && "e" in h && h.e === id ? h : { e: id }) : c ? (h && "c" in h && h.c === c ? h : { c }) : null));
  };
  const largar = () => { camera.soltar(); setMexendo(false); };
  const clicar = (e: React.MouseEvent) => {
    const a = e.target as HTMLElement, id = a.closest<HTMLElement>("[data-peca]")?.dataset.peca, c = a.closest<HTMLElement>("[data-espaco]")?.dataset.espaco;
    if (id) abrir(id); else if (c) andar(c); else { setSel(null); setSair(false); }
  };

  // ── caminho e dica ────────────────────────────────────────────────
  let rota: string[] | null = pedido?.rota ?? null, dica: { x: number; y: number; t: string; pa: number } | null = null;
  const naTela = (x: number, y: number) => ({ x: x * cam.z + cam.x, y: y * cam.z + cam.y });
  if (!rota && hov && "c" in hov && hov.c !== s.pos) {
    rota = rotaAoEspaco(o, hov.c);
    if (rota) { const [x, y] = xy(espacoDe(hov.c), D), p = naTela(x, y); dica = { x: p.x, y: p.y - 22 * cam.z, t: emEspacos(rota.length - 1), pa: Math.ceil((rota.length - 1) / 10) }; }
  } else if (!rota && hov && "e" in hov && s.els[hov.e] && hov.e !== sel) {
    if (!perto(o, hov.e)) rota = rotaPara(o, hov.e);
    if (!s.els[hov.e].t) { const [x, y] = xy(s.els[hov.e].c, D), p = naTela(x, y); dica = { x: p.x, y: p.y - 44 * cam.z, t: "Não identificado", pa: 0 }; }
  }
  if (!rota && sel && s.els[sel] && !perto(o, sel)) rota = rotaPara(o, sel);
  if (rota && rota.length < 2) rota = null;

  const cartao = sel ? cartaoDe(o, sel) : null, limite = CLASSES_TRAMA[v.classe].limite;
  const doMapa = (acao: "sondar" | "criar_ruido") => { const x = opcao(o, acao), Icone = ICONE_DA_ACAO[acao]; return (
    <Botao key={acao} className="ba" aria-label={x.titulo} disabled={parado || x.falta} data-acao={acao} onClick={() => escolher(x)}><Icone size={20} strokeWidth={1.7} aria-hidden /><span className="x"><span>{x.titulo}</span><Custo custo={x.custo!} falta={x.falta} /></span></Botao>
  ); };
  const p = el ? naTela(ex, ey) : null;
  return (
    <>
      <div className="tm-tela" data-testid="trama-tela" data-parado={parado || undefined}>
        <div ref={quadro} data-junto-do-cartao="malha" className={`trf en${aberto ? " jn" : ""}`} style={{ ["--a" as string]: `${esq}px`, ["--b" as string]: `${tam.w - dir}px` }} onPointerDown={apertar} onPointerMove={mover} onPointerUp={largar} onPointerCancel={largar}
          onPointerLeave={() => setHov(null)} onContextMenu={(e) => e.preventDefault()} onClick={clicar}>
          <MalhaVista o={o} medidas={GRANDE} cam={cam} parada={mexendo || solta} avatar={avatar} rosto={rosto} rota={rota} sel={sel} tituloMin={(104 - cam.y) / cam.z} />
        </div>
        {v.alerta && <div className="vin" />}
        <span className={`cx-m ${v.alerta ? "ale" : "ses"}`}>◆ EM SESSÃO{v.alerta && " · ALERTA"}</span>
        <div className={`cx-l${dir - esq < 1200 ? " em2" : ""}`} style={{ maxWidth: meio - 175 }}><span className="cx-n">{v.nome}</span><Deteccao det={v.det} limite={limite} alerta={v.alerta} /></div>
        {dica && <div className="dica" style={{ left: dica.x, top: dica.y, transform: "translate(-50%, -100%)" }}>{dica.t}{dica.pa > 0 && <Custo custo={{ pa: dica.pa, ram: 0 }} />}</div>}
        <div ref={barra.ref} className={`bs${barra.curta ? " curta" : ""}`} style={{ left: barra.x }}>
          <Botao className="fb" aria-label="Menu da mesa" onClick={(e) => onMenu(e.currentTarget)}><Menu size={24} strokeWidth={2} aria-hidden /></Botao>
          <span className="fs" />
          <div className="rec" role="img" aria-label={`RAM ${s.ram} de ${s.ramMax}`}><b>{s.ram}<small>/{s.ramMax}</small></b><span>RAM<span className="sg">{Array.from({ length: s.ramMax }, (_, i) => <i key={i} className={i < s.ram ? "c" : ""} />)}</span></span></div>
          <div className="rec" style={{ padding: "0 6px 0 10px" }} role="img" aria-label={`Rastro ${s.rastro}`}><b>{s.rastro}</b><span>Rastro</span></div>
          <span className="fs" />
          {doMapa("sondar")}{v.det > 0 && !v.alerta && doMapa("criar_ruido")}
          <span className="fs" />
          {v.desfaz && <div className="cd"><Botao className="fb" aria-label="Desfazer" disabled={ocupado} onClick={() => agir({ acao: "desfazer", titulo: "Desfazer" })}><Undo2 size={21} strokeWidth={1.9} aria-hidden /></Botao><span className="di2 ac">Desfazer</span></div>}
          <Botao className="ba" aria-label="Mapa" onClick={onMapa} data-testid="trama-mapa"><IconeMapa size={20} strokeWidth={1.7} aria-hidden /><span className="nb">Mapa</span></Botao>
          <div style={{ position: "relative" }}>
            <Botao className="ba" aria-label="Sair" aria-haspopup="menu" aria-expanded={sair} onClick={() => { setSair(!sair); setSel(null); }} data-testid="trama-sair"><LogOut size={20} strokeWidth={1.7} aria-hidden /><span className="nb">Sair</span><ChevronUp size={13} strokeWidth={2.6} aria-hidden /></Botao>
            {sair && (
              <div className="cbt"><Caixa className="mnu tm-sair" role="menu"><div className="ls">
                {SAIDAS.map(([acao, t]) => { const x = opcao(o, acao, undefined, t); return (
                  <LinhaDaTrama key={acao} role="menuitem" icone={ICONE_DA_ACAO[acao]} nome={x.titulo} sub={t} custo={x.custo} acao={acao} desligada={acao === "desligar" ? parado : ocupado}
                    onClick={() => { setSair(false); agir({ acao, titulo: x.titulo }); }} />
                ); })}
              </div></Caixa></div>
            )}
          </div>
        </div>
      </div>
      {cartao && p && <CartaoDaPeca key={sel} dados={cartao} ponto={{ x: p.x + tam.x, y: p.y + tam.y }} folga={48 * cam.z - 9} aEsquerda={fuga === "direita"} junto="malha" parado={parado} onEscolher={escolher} onFechar={() => setSel(null)} />}
      {aberto && !cartao && <JanelaControle controle={aberto} ordens={ordens} rodada={o.rodada} parado={parado} monitor={monitor} mirando={mirando} onOrdem={onOrdem} onFechar={() => onControle(null)} />}
    </>
  );
}
