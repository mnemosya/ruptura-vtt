"use client";

/**
 * A janela de leitura: o mouse parado numa linha da lista, ou o botão
 * direito na lista, nos atalhos e nas opções do cartão de ação. Daqui também se escolhe o atalho e se
 * manda a descrição para o chat.
 */

import { type PointerEvent as ToqueNaLinha, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, MessageSquare, X } from "lucide-react";
import { type Catalogos, type Opcao, VAGAS } from "./arsenal";
import { descricaoDe } from "./descricao";
import { IconeDaOpcao } from "./icones";
import { pagaReacao } from "./magias";
import { Custo } from "./pecas";

/** O que a barra precisa para mostrar uma descrição. */
export interface Leitura { catalogos: Catalogos; onAtalho: (o: Opcao, vaga: number) => void; onChat: (o: Opcao) => Promise<boolean> }
export interface Lida { o: Opcao; /** Aberta de propósito: fica até alguém fechar. */ fixa: boolean }

const PRIMEIRA = 400, VIZINHA = 90, INDO = 300, FOLGA = 300;

/** Quando a janela abre e fecha com o mouse na lista. */
export function useLerNaLista(temTexto: (o: Opcao) => boolean) {
  const [lida, setLida] = useState<Lida | null>(null), agora = useRef(lida);
  agora.current = lida;
  const abre = useRef<ReturnType<typeof setTimeout>>(undefined), fecha = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sobre = useRef<Opcao | null>(null), rastro = useRef<{ x: number; y: number; t: number }[]>([]), dentro = useRef(false);
  const parar = () => { clearTimeout(abre.current); clearTimeout(fecha.current); };
  useEffect(() => parar, []);
  const marcar = (o: Opcao, ms: number) => {
    clearTimeout(abre.current);
    abre.current = setTimeout(() => { if (!agora.current?.fixa && sobre.current?.chave === o.chave) setLida(temTexto(o) ? { o, fixa: false } : null); }, ms);
  };
  const fechar = useCallback(() => { parar(); sobre.current = null; rastro.current = []; dentro.current = false; setLida(null); }, []);
  const sair = () => {
    sobre.current = null; rastro.current = [];
    parar();
    fecha.current = setTimeout(() => { if (!agora.current?.fixa && !dentro.current) setLida(null); }, FOLGA);
  };
  /** A reta do movimento chega na janela? Então a linha de baixo não rouba o lugar. */
  const vaiPara = (a: { x: number; y: number }, b: { x: number; y: number }, linha: HTMLElement) => {
    const j = linha.closest(".lsw")?.querySelector(".lei")?.getBoundingClientRect(), dx = b.x - a.x;
    if (!j || !dx) return false;
    const borda = j.left > b.x ? j.left : j.right;
    if (Math.sign(borda - b.x) !== Math.sign(dx)) return false;
    const y = b.y + ((b.y - a.y) / dx) * (borda - b.x);
    return y > j.top - 12 && y < j.bottom + 12;
  };
  return {
    lida, fechar, sair,
    fixar: (o: Opcao) => { parar(); setLida((l) => (l?.fixa && l.o.chave === o.chave ? null : { o, fixa: true })); },
    naLinha: (o: Opcao) => ({
      onPointerEnter: (e: ToqueNaLinha) => { if (e.pointerType === "touch") return; sobre.current = o; clearTimeout(fecha.current); if (!agora.current?.fixa) marcar(o, agora.current ? VIZINHA : PRIMEIRA); },
      onPointerMove: (e: ToqueNaLinha) => {
        if (e.pointerType === "touch") return;
        const b = { x: e.clientX, y: e.clientY, t: e.timeStamp };
        rastro.current = [...rastro.current.filter((q) => b.t - q.t < 90), b];
        const a = rastro.current[0], l = agora.current;
        if (l?.fixa || a === b || Math.hypot(b.x - a.x, b.y - a.y) < 2) return;
        if (l?.o.chave === o.chave) { clearTimeout(abre.current); return; }
        marcar(o, !l ? PRIMEIRA : vaiPara(a, b, e.currentTarget as HTMLElement) ? INDO : VIZINHA);
      },
      onFocus: (e: React.FocusEvent) => { if (!(e.target as HTMLElement).matches(":focus-visible") || !temTexto(o)) return; parar(); sobre.current = o; setLida({ o, fixa: false }); },
    }),
    naJanela: { onPointerEnter: () => { dentro.current = true; parar(); }, onPointerLeave: () => { dentro.current = false; sair(); } },
  };
}

export function JanelaDaDescricao({ o, atalhos, leitura, solta, aoLado, onFechar, ...toque }: {
  o: Opcao; atalhos: readonly Opcao[]; leitura: Leitura; /** Acima do atalho, sem a lista. */ solta?: boolean; /** Ao lado do cartão de ação. */ aoLado?: boolean; onFechar: () => void;
  onPointerEnter?: () => void; onPointerLeave?: () => void;
}) {
  const d = descricaoDe(o, leitura.catalogos), caixa = useRef<HTMLDivElement>(null);
  const [enviada, setEnviada] = useState<string | null>(null), [enviando, setEnviando] = useState(false);
  useEffect(() => { if (!enviada) return; const t = setTimeout(() => setEnviada(null), 1100); return () => clearTimeout(t); }, [enviada]);
  // Solta, ela se centra no atalho e recua quando bateria na borda da mesa.
  const [desvio, setDesvio] = useState(0);
  useLayoutEffect(() => {
    const el = caixa.current, mesa = el?.closest(".cbt-mesa")?.getBoundingClientRect(), pai = el?.parentElement?.getBoundingClientRect();
    if (!solta || !el || !mesa || !pai) return;
    const x = pai.left + pai.width / 2 - el.offsetWidth / 2;
    setDesvio(Math.max(mesa.left + 12, Math.min(mesa.right - 12 - el.offsetWidth, x)) - x);
  }, [solta, o.chave]);
  // Ao lado do cartão: do lado oposto ao que foi clicado, se couber, e sempre dentro da tela.
  const [lugar, setLugar] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = caixa.current, cartao = el?.parentElement, palco = cartao?.offsetParent as HTMLElement | null | undefined;
    if (!aoLado || !el || !cartao || !palco) return;
    const por = () => {
      const m = 8, w = el.offsetWidth, x0 = cartao.offsetLeft, dir = x0 + cartao.offsetWidth + m, esq = x0 - m - w;
      const cabeDir = dir + w <= palco.clientWidth - m, cabeEsq = esq >= m, prefereEsq = cartao.classList.contains("e");
      const x = (prefereEsq ? cabeEsq || !cabeDir : cabeEsq && !cabeDir) ? esq : dir;
      const y = Math.max(m, Math.min(cartao.offsetTop, palco.clientHeight - 90 - el.offsetHeight));
      const left = Math.max(m, Math.min(palco.clientWidth - m - w, x)) - x0 - cartao.clientLeft, top = y - cartao.offsetTop - cartao.clientTop;
      setLugar((l) => (l?.left === left && l.top === top ? l : { left, top }));
    };
    por();
    // O cartão se ajeita quando muda de altura; a janela acompanha.
    const olho = new ResizeObserver(por), muda = new MutationObserver(por);
    olho.observe(el); olho.observe(palco); muda.observe(cartao, { attributes: true, attributeFilter: ["style", "class"] });
    return () => { olho.disconnect(); muda.disconnect(); };
  }, [aoLado, o.chave]);
  if (!d) return null;
  const vaga = atalhos.findIndex((x) => x.chave === o.chave), ok = enviada === o.chave;
  return (
    <div className={`men lei${solta ? " lsolta" : aoLado ? " llado" : ""}`} ref={caixa} style={solta ? { left: `calc(50% - 180px + ${desvio}px)` } : aoLado ? lugar ?? { visibility: "hidden" } : undefined} role="dialog" aria-label={o.nome} data-testid="combate-descricao" {...toque}>
      <div>
        <div className="lh">
          <span className="li0"><IconeDaOpcao o={o} tam={22} traco={1.7} /></span>
          <span className="lt"><b>{o.nome}</b><small>{d.tipo}</small></span>
          <span className="lq"><Custo pa={o.pa} mana={o.mana} reacao={!!o.magia && pagaReacao(o.magia)} /></span>
          <button type="button" className="u jf-mini" aria-label="Fechar" onClick={onFechar}><X size={15} strokeWidth={2} /></button>
        </div>
        <div className="lr" key={o.chave}>
          {d.fichas.length > 0 && <dl>{d.fichas.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {d.blocos.map((b, i) => ("cabeca" in b ? (
            <table key={i} className="ltb"><thead><tr>{b.cabeca.map((c, j) => <th key={j} scope="col">{c}</th>)}</tr></thead><tbody>{b.linhas.map((l, j) => <tr key={j}>{l.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody></table>
          ) : <p key={i} className={b.c}>{b.b && <b>{b.b}</b>}{b.t && <span>{b.t}</span>}</p>))}
        </div>
        <div className="lp">
          <span className="lpa">Atalho</span>
          <div className="nms" role="group" aria-label="Atalho">
            {Array.from({ length: VAGAS }, (_, i) => (
              <button key={i} type="button" className="u" aria-pressed={i === vaga} aria-label={i === vaga ? `Está no atalho ${i + 1}` : atalhos[i] ? `Trocar com ${atalhos[i].nome}` : `Pôr no atalho ${i + 1}`} onClick={() => { if (i !== vaga) leitura.onAtalho(o, i); }}>{i + 1}</button>
            ))}
          </div>
          <button type="button" className="u mi" disabled={enviando} onClick={() => { setEnviando(true); void leitura.onChat(o).then((foi) => { if (foi) setEnviada(o.chave); }).finally(() => setEnviando(false)); }} data-testid="combate-descricao-chat">
            {ok ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <MessageSquare size={16} strokeWidth={1.8} aria-hidden="true" />}<span>{ok ? "Está no chat" : "Enviar ao chat"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
