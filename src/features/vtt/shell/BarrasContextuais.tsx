"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { ChevronDown, Ellipsis, Eraser, Eye, EyeOff, Pencil, Settings2, ShieldBan, Trash2, Type, X } from "lucide-react";
import { CORES_ANOTACAO, corAnotacaoValida, hexDaAnotacao, type CorPredefinida } from "../dominio/anotacoes";
import type { TipoTerreno } from "../dominio/movimento";
import { SINAIS_MARCA, type SinalDeMarca } from "../dominio/sinaisDeMarca";
import { useDicaPortal } from "../painel/ui/DicaPortal";
import { CORES_MARCA, DURACOES_MARCA, type PropsPainelMarcar } from "./PainelMarcar";
import type { PropsPainelMedir } from "./PainelMedir";
import { formatarMetros } from "../dominio/paredes";
import { custaMais } from "../dominio/semGrade";
import type { PropsPainelAnotacoes } from "./PainelAnotacoes";

function CascaBarra({ nome, acento, children, config, onAbrirConfig, ancora }: {
  nome: string;
  acento: string;
  children: ReactNode;
  config?: ReactNode;
  onAbrirConfig?: () => void;
  ancora?: RefObject<HTMLButtonElement | null>;
}) {
  const [aberta, setAberta] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const faixa = raiz.current;
    const palco = faixa?.offsetParent;
    const botao = ancora?.current;
    const trilho = botao?.closest(".rv-ferramentas");
    if (!faixa || !(palco instanceof HTMLElement) || !botao || !trilho) return;

    const posicionar = () => {
      const base = palco.getBoundingClientRect();
      const alvo = botao.getBoundingClientRect();
      const barra = trilho.getBoundingClientRect();
      const horizontal = barra.width > barra.height * 2;
      const largura = faixa.offsetWidth;
      const altura = faixa.offsetHeight;
      const painel = Number.parseFloat(getComputedStyle(faixa).getPropertyValue("--rv-painel-aberto-ocupa")) || 0;
      const centroX = Math.max(barra.left, Math.min(barra.right, alvo.left + alvo.width / 2));
      const centroY = Math.max(barra.top, Math.min(barra.bottom, alvo.top + alvo.height / 2));
      const x = horizontal ? centroX - largura / 2 : barra.right + 12;
      const y = horizontal ? Math.min(alvo.top, barra.top + 6) - altura - 12 : centroY - altura / 2;
      faixa.style.left = `${Math.max(6, Math.min(x - base.left - palco.clientLeft, palco.clientWidth - painel - largura - 6))}px`;
      faixa.style.top = `${Math.max(6, Math.min(y - base.top - palco.clientTop, palco.clientHeight - altura - 6))}px`;
    };

    posicionar();
    const observer = new ResizeObserver(posicionar);
    for (const elemento of [faixa, palco, trilho, botao]) observer.observe(elemento);
    const mesa = palco.closest(".rv-mesa");
    const layout = new MutationObserver(posicionar);
    if (mesa) layout.observe(mesa, { attributes: true, attributeFilter: ["style"] });
    trilho.addEventListener("scroll", posicionar);
    window.addEventListener("resize", posicionar);
    return () => {
      observer.disconnect();
      layout.disconnect();
      trilho.removeEventListener("scroll", posicionar);
      window.removeEventListener("resize", posicionar);
    };
  }, [ancora]);

  useEffect(() => {
    if (!aberta) return;
    const fechar = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberta(false); };
    document.addEventListener("pointerdown", fechar);
    return () => document.removeEventListener("pointerdown", fechar);
  }, [aberta]);
  return <section ref={raiz} className="rv-barra-contextual" data-ancorada={ancora ? "" : undefined} style={{ ["--rv-contextual-acento" as string]: acento }} aria-label={`Ferramenta ${nome}`}
    onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => {
      if (e.key === "Escape" && aberta) { e.preventDefault(); e.stopPropagation(); setAberta(false); }
    }}>
    {aberta && config && <div className="rv-barra-contextual__config" role="group" aria-label={`Configurações de ${nome}`}>
      <header><strong>CONFIGURAÇÕES · {nome.toUpperCase()}</strong><button type="button" className="jf-mini" aria-label="Fechar configurações" onClick={() => setAberta(false)}><X size={15} /></button></header>
      {config}
    </div>}
    <div className="rv-barra-contextual__faixa"><div className="rv-barra-contextual__conteudo">{children}</div>
      {config && <><span className="rv-barra-contextual__sep" aria-hidden="true" /><button type="button" className="rv-barra-contextual__config-botao" aria-label={`Configurações de ${nome}`} aria-expanded={aberta} onClick={() => { if (!aberta) onAbrirConfig?.(); setAberta(!aberta); }}><Settings2 size={19} /></button></>}
    </div>
  </section>;
}

function Visibilidade({ privada, onPrivada, disabled = false }: { privada: boolean; onPrivada: (v: boolean) => void; disabled?: boolean }) {
  return <div className="jf-grupo"><span className="jf-rot">Quem vê</span><div className="jf-tiles" role="group" aria-label="Quem vê">
    <button type="button" className="jf-tile" aria-pressed={privada} disabled={disabled} onClick={() => onPrivada(true)}><EyeOff size={15} /> Só você</button>
    <button type="button" className="jf-tile" aria-pressed={!privada} disabled={disabled} onClick={() => onPrivada(false)}><Eye size={15} /> Pra mesa</button>
  </div></div>;
}

const OPCOES_TERRENO = [
  { valor: "dificil", nome: "Difícil", dica: "Cada passo custa ×2", cor: "#f5a200", Icone: Ellipsis },
  { valor: "bloqueado", nome: "Bloqueado", dica: "Impede a passagem", cor: "#e0455f", Icone: ShieldBan },
  { valor: null, nome: "Apagar", dica: "Remove o terreno pintado", cor: "#7f95b3", Icone: Eraser },
] as const;

export function BarraTerreno({ modo, onModo, ancora }: {
  modo: TipoTerreno | null;
  onModo: (modo: TipoTerreno | null) => void;
  ancora: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <CascaBarra nome="Terreno" acento="#f5a200" ancora={ancora}>
      <div className="rv-barra-contextual__opcoes" role="group" aria-label="Tipo de terreno">
        {OPCOES_TERRENO.map(({ valor, nome, dica, cor, Icone }) => (
          <button
            key={nome}
            type="button"
            className="rv-barra-contextual__opcao"
            data-tipo={valor ?? "apagar"}
            style={{ ["--rv-contextual-acento" as string]: cor }}
            aria-pressed={modo === valor}
            title={dica}
            onClick={() => onModo(valor)}
          >
            <Icone size={19} aria-hidden="true" />
            {nome}
          </button>
        ))}
      </div>
    </CascaBarra>
  );
}

function SeletorMedidaAnotacao({ desenho, valor, disabled, onValor }: {
  desenho: boolean; valor: number; disabled: boolean; onValor: (v: number) => void;
}) {
  const valores = desenho ? [1, 2, 3, 4, 5, 6] : [12, 16, 20, 24, 28, 32];
  const titulo = desenho ? "Espessura do traço" : "Tamanho do texto";
  const [aberto, setAberto] = useState(false);
  const [posicao, setPosicao] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const indiceAtual = Math.max(0, valores.indexOf(valor));

  const alternar = () => {
    if (aberto) { setAberto(false); return; }
    const r = botaoRef.current?.getBoundingClientRect();
    if (!r) return;
    const largura = 208;
    const alturaEstimada = 150;
    setPosicao({
      left: Math.max(8, Math.min(window.innerWidth - largura - 8, r.right - largura)),
      ...(r.top >= alturaEstimada + 12
        ? { bottom: window.innerHeight - r.top + 4 }
        : { top: r.bottom + 4 }),
    });
    setAberto(true);
  };

  useEffect(() => {
    if (!aberto) return;
    const aoClicar = (e: PointerEvent) => {
      if (!botaoRef.current?.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node)) setAberto(false);
    };
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setAberto(false); botaoRef.current?.focus(); } };
    const aoMover = () => setAberto(false);
    document.addEventListener("pointerdown", aoClicar);
    document.addEventListener("keydown", aoTeclar, true);
    window.addEventListener("resize", aoMover);
    window.addEventListener("scroll", aoMover, true);
    return () => {
      document.removeEventListener("pointerdown", aoClicar);
      document.removeEventListener("keydown", aoTeclar, true);
      window.removeEventListener("resize", aoMover);
      window.removeEventListener("scroll", aoMover, true);
    };
  }, [aberto]);

  return <>
    <button ref={botaoRef} type="button" className="rv-barra-contextual__medida" aria-label={`${titulo}: ${valor} px`}
      title={titulo} aria-haspopup="true" aria-expanded={aberto} aria-controls="rv-anotar-medida-opcoes"
      disabled={disabled} onClick={alternar} onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const proximo = Math.max(0, Math.min(valores.length - 1, indiceAtual + (e.key === "ArrowDown" ? 1 : -1)));
          onValor(valores[proximo]);
        }
      }}>
      <span className="rv-barra-contextual__medida-preview" aria-hidden="true">
        {desenho ? <i style={{ height: valor }} /> : <em style={{ fontSize: 10 + indiceAtual * 2 }}>A</em>}
      </span>
      <strong>{valor}<small>px</small></strong><ChevronDown size={13} aria-hidden="true" />
    </button>
    {aberto && createPortal(<div ref={menuRef} id="rv-anotar-medida-opcoes" className="rv-barra-contextual__medida-menu"
      style={{ left: posicao.left, top: posicao.top, bottom: posicao.bottom }} role="group" aria-label={titulo}>
      <span className="rv-barra-contextual__medida-titulo">{titulo}</span>
      <div className="rv-barra-contextual__medida-grade">
        {valores.map((v, i) => <button key={v} type="button" className="rv-anot-passo rv-barra-contextual__medida-opcao"
          aria-label={`${v} pixels`} aria-pressed={valor === v} onClick={() => { onValor(v); setAberto(false); botaoRef.current?.focus(); }}>
          {desenho ? <i style={{ height: v }} /> : <em style={{ fontSize: 10 + i * 2 }}>A</em>}
          <small>{v} px</small>
        </button>)}
      </div>
    </div>, document.body)}
  </>;
}

export function BarraAnotar(p: PropsPainelAnotacoes & { onModo: (modo: "desenhar" | "texto") => void }) {
  const desenho = p.modo === "desenhar";
  const travada = p.bloqueada || p.oculta;
  const medidaTravada = p.bloqueada || !p.podeEditarSelecao;
  const nomeCor: Record<CorPredefinida, string> = { vermelho: "Cinética", laranja: "Energética", ambar: "Material", verde: "Biótica", ciano: "Sináptica", roxo: "Cognitiva", branco: "Branco" };
  return <CascaBarra nome="Anotar" acento="#00d4ff" onAbrirConfig={() => p.onCorRascunho(hexDaAnotacao(p.cor))} config={<>
    <Visibilidade privada={p.privada} onPrivada={p.onPrivada} disabled={travada || !p.podeMudarPrivacidade} />
    <div className="jf-grupo"><span className="jf-rot">Cor personalizada</span><HexColorPicker color={p.corRascunho} onChange={p.onCorRascunho} />
      <div className="rv-barra-contextual__cor-custom"><HexColorInput color={p.corRascunho} onChange={p.onCorRascunho} prefixed aria-label="Cor hexadecimal" />
        <button type="button" className="botao botao--solid botao--p" disabled={travada || !corAnotacaoValida(p.corRascunho)} onClick={p.onAplicarCorRascunho}>Aplicar</button></div>
    </div>
    {p.erro && <p role="alert" className="rv-barra-contextual__erro">{p.erro}</p>}
  </>}>
    <div className="rv-barra-contextual__opcoes" role="group" aria-label="Modo de anotação">
      <button type="button" className="rv-barra-contextual__opcao rv-barra-contextual__opcao--icone" aria-pressed={desenho} aria-label="Desenho" title="Desenho · F" onClick={() => p.onModo("desenhar")}><Pencil size={19} aria-hidden="true" /></button>
      <button type="button" className="rv-barra-contextual__opcao rv-barra-contextual__opcao--icone" aria-pressed={!desenho} aria-label="Texto" title="Texto · X" onClick={() => p.onModo("texto")}><Type size={19} aria-hidden="true" /></button>
    </div>
    <span className="rv-barra-contextual__sep" aria-hidden="true" />
    <div className="jf-cores rv-barra-contextual__cores" role="group" aria-label="Cor da anotação">
      {(Object.keys(CORES_ANOTACAO) as CorPredefinida[]).map(c => <button key={c} type="button" className="jf-cor" style={{ ["--jf-k" as string]: CORES_ANOTACAO[c] }} aria-pressed={p.cor === c} aria-label={nomeCor[c]} title={nomeCor[c]} disabled={travada} onClick={() => p.onEscolherCor(c)}><span /></button>)}
    </div>
    <SeletorMedidaAnotacao desenho={desenho} valor={p.medida} disabled={medidaTravada} onValor={p.onMedida} />
    {p.temSelecao && <button type="button" className="rv-barra-contextual__icon" title="Remover anotação selecionada" aria-label="Remover anotação selecionada" disabled={p.bloqueada || !p.podeEditarSelecao} onClick={p.onRemover}><Trash2 size={17} /></button>}
  </CascaBarra>;
}

export function BarraMedir(p: PropsPainelMedir) {
  return <CascaBarra nome="Medir" acento="#00d4ff" config={<>
    <div className="jf-grupo"><span className="jf-rot">Duração</span><div className="jf-tiles" role="group" aria-label="Duração da medição">
      <button type="button" className="jf-tile" aria-pressed={p.modo.duracao === "instantanea"} onClick={() => p.onModo({ ...p.modo, duracao: "instantanea" })}>Instantânea</button>
      <button type="button" className="jf-tile" aria-pressed={p.modo.duracao === "permanente"} onClick={() => p.onModo({ ...p.modo, duracao: "permanente" })}>Permanente</button>
    </div></div>
    <div className="jf-grupo"><span className="jf-rot">Quem vê</span><div className="jf-tiles" role="group" aria-label="Quem vê">
      <button type="button" className="jf-tile" aria-pressed={p.modo.visibilidade === "privada"} onClick={() => p.onModo({ ...p.modo, visibilidade: "privada" })}><EyeOff size={15} /> Só você</button>
      <button type="button" className="jf-tile" aria-pressed={p.modo.visibilidade === "mesa"} onClick={() => p.onModo({ ...p.modo, visibilidade: "mesa" })}><Eye size={15} /> Pra mesa</button>
    </div></div>
    {p.permanentesNaCena > 0 && <div className="rv-barra-contextual__limpar"><span>{p.permanentesNaCena} {p.permanentesNaCena === 1 ? "medição" : "medições"} na cena</span><button type="button" className="botao botao--neutro botao--ghost botao--p" disabled={p.limpando || p.permanentesQuePodeLimpar === 0} onClick={p.onLimpar}><Eraser size={14} /> Limpar {p.permanentesQuePodeLimpar === p.permanentesNaCena ? "medições" : `as minhas (${p.permanentesQuePodeLimpar})`}</button></div>}
    {p.resumo && <div className="rv-barra-contextual__trechos"><span className="jf-rot">Trechos</span>{p.resumo.trechos.map((metros, i) => <span key={i}>{i + 1}. {formatarMetros(metros)}</span>)}{p.resumo.custo > p.resumo.metros && custaMais(p.resumo.metros, p.resumo.custo) && <strong>Terreno difícil · +{formatarMetros(p.resumo.custo - p.resumo.metros)} de custo</strong>}{p.resumo.atravessaBloqueio && <strong>O percurso atravessa terreno bloqueado</strong>}</div>}
    <p className="jf-desc">Arraste para medir · Q dobra · Backspace desfaz · Enter conclui</p>
  </>}>
    <div className="rv-barra-contextual__resultado" role="status" aria-live="polite">{p.resumo ? <><strong>{formatarMetros(p.resumo.metros).replace(" m", "")}<small> m</small></strong><span>{custaMais(p.resumo.metros, p.resumo.custo) ? `Custa ${formatarMetros(p.resumo.custo)} · ` : ""}{p.resumo.trechos.length} trecho(s){p.dobras > 0 ? ` · ${p.dobras} dobra(s)` : ""}{p.resumo.atravessaBloqueio ? " · bloqueado" : ""}</span></> : <span>Arraste no mapa para medir</span>}</div>
  </CascaBarra>;
}

function BotaoSinal({ sinal, ativo, onEscolher }: { sinal: SinalDeMarca; ativo: boolean; onEscolher: () => void }) {
  const { alvo, dica } = useDicaPortal(sinal.rotulo);
  return <>
    <button type="button" className="rv-barra-contextual__opcao rv-barra-contextual__opcao--icone" aria-pressed={ativo} aria-label={sinal.rotulo} onClick={onEscolher} {...alvo}><sinal.Icone size={19} aria-hidden="true" /></button>
    {dica}
  </>;
}

export function BarraMarcar(p: PropsPainelMarcar) {
  return <CascaBarra nome="Marcar" acento="#c25a8c" config={<>
    <div className="jf-grupo"><span className="jf-rot">Rótulo</span><input className="jf-campo" value={p.texto} maxLength={80} placeholder="Rótulo (opcional)" aria-label="Rótulo" onChange={e => p.onTexto(e.target.value)} /></div>
    <div className="jf-grupo"><span className="jf-rot">Duração</span><div className="jf-tiles rv-barra-contextual__duracoes" role="group" aria-label="Duração da marcação">{DURACOES_MARCA.map(d => <button key={d.valor} type="button" className="jf-tile" aria-pressed={p.duracao === d.valor} disabled={d.valor === "rodada" && !p.emCombate} onClick={() => p.onDuracao(d.valor)}>{d.rotulo}</button>)}</div></div>
    <Visibilidade privada={p.privada} onPrivada={p.onPrivada} />
    {p.naCena > 0 && <div className="rv-barra-contextual__limpar"><span>{p.naCena} {p.naCena === 1 ? "marcação" : "marcações"} na cena</span><button type="button" className="botao botao--neutro botao--ghost botao--p" disabled={p.limpando || p.quePodeLimpar === 0} onClick={p.onLimpar}><Eraser size={14} /> Limpar {p.quePodeLimpar === p.naCena ? "marcações" : `as minhas (${p.quePodeLimpar})`}</button></div>}
    <p className="jf-desc">Clique no mapa para marcar; clique na marca para apagar.</p>
  </>}>
    <div className="rv-barra-contextual__opcoes" role="group" aria-label="Sinal da marcação">{SINAIS_MARCA.map(s => <BotaoSinal key={s.valor} sinal={s} ativo={p.sinal === s.valor} onEscolher={() => p.onSinal(s.valor)} />)}</div>
    <span className="rv-barra-contextual__sep" aria-hidden="true" />
    <div className="jf-cores rv-barra-contextual__cores" role="group" aria-label="Cor da marcação">{CORES_MARCA.map(c => <button key={c.valor} type="button" className="jf-cor" style={{ ["--jf-k" as string]: c.hex }} aria-pressed={p.cor === c.valor} aria-label={c.rotulo} title={c.rotulo} onClick={() => p.onCor(c.valor)}><span /></button>)}</div>
    {p.texto.trim() && <span className="rv-barra-contextual__rotulo">“{p.texto.trim()}”</span>}
  </CascaBarra>;
}
