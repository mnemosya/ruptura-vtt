"use client";

import { estiloCategoria } from "@/styles/itemCategoryColors";
import { AcaoPrincipalMenuItemHud, CabecalhoMenuItemHud } from "@/features/ficha/console/panels/hud/MenuContextoHud";
import { FichaItemModal, IconeDoEncaixe, type EncaixeHud, type PecaHud } from "@/features/ficha/console/panels/hud/EquipamentoHud";
import { ResourceValueCard } from "@/features/ficha/console/panels/ResourceValueCard";
import { IconeLinhaLista, LinhaLista } from "@/features/ficha/console/panels/LinhaLista";
import { Select } from "@/features/vtt/dados3d/ResultadoRolagem";
import { ArrowRight, ArrowRightLeft, Backpack, Check, ChevronUp, GripVertical, Eye, ListChecks, RotateCcw, Search, Shirt, Tag, Trash2, Warehouse, X } from "lucide-react";
import { createPortal } from "react-dom";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";

/**
 * INVENTÁRIO — a versão HUD, adaptada do protótipo do Figma Make
 * (`inventario/src/Inventory.tsx`, na raiz do repo).
 *
 * Só apresentação. Tudo que é regra chega pronto em `ItemHud` e
 * `capacidade`/`ocupados`; tudo que muda o personagem sai por callback.
 * É isso que deixa este componente viver na galeria (`/dev/estilos`,
 * aba "Inventário (HUD)") com dados de exemplo e, depois de aprovado,
 * entrar no lugar do `InventarioPanel` com um adaptador por cima do
 * `ConsoleApi` — sem reescrever nada daqui.
 *
 * Do protótipo ficou: a régua de espaços da mochila em segmentos
 * inclinados (a cor do item só acende no hover), a lista em colunas,
 * as abas numeradas, a busca com `/`, a carteira e o cartão
 * flutuante preso à linha. Ficaram de fora o boneco de papel e as
 * prateleiras do abrigo: Equipado e Abrigo usam a mesma lista, e o
 * corpo continua sendo da aba de Equipamentos.
 *
 * A cor de cada item segue a paleta compartilhada das categorias do mercado.
 */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { oxanium } from "@/styles/oxanium";
import { useEdicaoSaldo } from "./useEdicaoSaldo";
import "./inventario-hud.css";

export type LocalHud = "mochila" | "equipado" | "abrigo";
type VistaHud = LocalHud | "todos";

export interface ItemHud {
  /** Nome do modelo preservado mesmo quando a instância é renomeada. */
  weaponName?: string;
  temaCategoria?: string;
  id: string;
  nome: string;
  /** Slug da categoria (`arma`, `farmacia`…) — escolhe o glifo. */
  categoria: string;
  regioes?: string[];
  categoriaRotulo: string;
  /** Vertente da categoria — escolhe a cor. */
  vertente: string;
  raridade?: string | null;
  quantidade: number;
  local: LocalHud;
  /** Rótulo fino do local (“Empunhado”, “Acesso rápido”) quando difere do local. */
  localRotulo?: string;
  /**
   * Tipo do item, mostrado como etiqueta ao lado do nome ("Flecha" numa
   * munição chamada "Explosiva"). Ausente = o que estiver entre parênteses
   * no nome ("AS-10 Overdrive (Pistola pesada)").
   */
  tipo?: string | null;
  espacosPorItem: number;
  /** Espaços que o item ocupa NA MOCHILA (já com a regra de pilha aplicada). */
  ocupa: number;
  /** Preço por unidade (o editado, se houver). */
  preco: number | null;
  /** Preço do catálogo, para onde a edição volta. */
  precoDoLivro?: number | null;
  precoEditado?: boolean;
  /** Texto ou nó (o painel real passa o texto com glossário). */
  descricao?: ReactNode;
  destaque?: { rotulo: string; valor: string; sufixo?: string | null } | null;
  pa?: number | null;
  cargas?: [number, number] | null;
  municao?: [number, number] | null;
  linhas?: { rotulo: string; valor: string }[];
  propriedades?: string[];
  usavel: boolean;
  /** Objeto de handout: o botão principal vira "Examinar" e abre o documento. */
  examinar?: boolean;
}

export interface DestinoHud {
  id: string; rotulo: string; motivo: string | null;
  /** Texto e ícone prontos, para quem usa o rodapé fora do Console (o Bando). */
  acao?: string; icone?: ReactNode;
  /** Vira o botão grande do menu e do rodapé, no lugar de "Usar"/"Ver item". */
  principal?: boolean;
}

export interface PropsInventarioHud {
  itens: ItemHud[];
  capacidade: number;
  nomeMochilaEquipada?: string;
  mochilas?: { id: string; nome: string }[];
  mochilaEquipadaId?: string;
  onSelecionarMochila?: (id: string) => void;
  aretz: number | null;
  /**
   * Edita o saldo a partir do que foi digitado (valor, `+250`, `3000-555`).
   * Devolve a mensagem de erro, ou `null` se aceitou. Ausente = só leitura.
   */
  onDefinirAretz?: (texto: string) => string | null;
  somenteLeitura?: boolean;
  destinosDe: (item: ItemHud) => DestinoHud[];
  onUsar: (id: string) => void;
  onAjustar: (id: string, delta: number) => void;
  onMover: (id: string, destinoId: string) => void;
  /** Edita o preço por unidade; `null` desfaz a edição. Ausente = sem a opção. */
  onDefinirPreco?: (id: string, preco: number | null) => void;
  onDescartar: (id: string) => void;
  onReordenar?: (id: string, targetId: string, side: "antes" | "depois") => void;
  /** Ficha completa do item para o modal (o mesmo da aba Equipamentos). Ausente = cartão antigo. */
  fichaDe?: (id: string) => PecaHud | null;
  onGerenciarSuporte?: (id: string) => void;
  /** Abre o Mercado (botão ao lado da carteira e tecla M). Ausente = sem botão. */
  onAbrirMercado?: () => void;
  /** Slot no rodapé da lista — o mercado provisório entra aqui. */
  rodape?: ReactNode;
}


const IC = {
  fechar: "M6 6l12 12M18 6 6 18",
  mover: "M5 12h14m-4-4 4 4-4 4",
  lixo: "M5 7h14M9 7V4h6v3m-8 0 1 14h8l1-14",
};

function Glifo({ d, tam = 16, traco = 1.6 }: { d: string; tam?: number; traco?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" strokeWidth={traco}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

const fmt = (n: number) => n.toLocaleString("pt-BR");
const VISTAS: { id: VistaHud; rotulo: string }[] = [
  { id: "mochila", rotulo: "Mochila" },
  { id: "equipado", rotulo: "Equipado" },
  { id: "abrigo", rotulo: "Abrigo" },
  { id: "todos", rotulo: "Todos" },
];

interface Ancora { id: string; x: number; y: number; w: number; h: number }

/** "AS-10 Overdrive (Pistola pesada)" → título e tipo. Sem parênteses, o tipo é null. */
function separarTipo(nome: string): { titulo: string; tipo: string | null } {
  const m = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(nome);
  return m ? { titulo: m[1], tipo: m[2] } : { titulo: nome, tipo: null };
}

export function InventarioHud(props: PropsInventarioHud) {
  const { itens, capacidade } = props;
  const [vista, setVista] = useState<VistaHud>("mochila");
  const [busca, setBusca] = useState("");
  const [emSelecao, setEmSelecao] = useState(false);
  const [menuLote, setMenuLote] = useState(false);
  const [descarteLote, setDescarteLote] = useState<string[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  useEffect(() => { setDescarteLote(null); }, [marcados, busca, vista, emSelecao]);
  const visiveis = itens.filter(i => (vista === "todos" || i.local === vista) && (!busca.trim() || `${i.nome} ${i.categoriaRotulo}`.toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR"))));
  const escolhidos = visiveis.filter(i => marcados.has(i.id));
  const [saidas, setSaidas] = useState<Record<string, { item: ItemHud; indice: number; tipo: "mover" | "descartar"; altura: number }>>({});
  const timersSaida = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => () => { timersSaida.current.forEach(clearTimeout); }, []);
  const animarAcao = (id: string, tipo: "mover" | "descartar", acao: () => void) => {
    if (props.somenteLeitura || timersSaida.current.has(id)) return;
    const indice = itens.findIndex(item => item.id === id);
    if (indice >= 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const item = itens[indice];
      const linha = palco.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      const altura = linha?.getBoundingClientRect().height ?? 56;
      setSaidas(prev => ({ ...prev, [id]: { item, indice, tipo, altura } }));
      timersSaida.current.set(id, setTimeout(() => {
        timersSaida.current.delete(id);
        setSaidas(prev => { const next = { ...prev }; delete next[id]; return next; });
      }, 240));
    }
    // A alteração é imediata; só a linha visual permanece durante a saída.
    acao();
  };
  const moverItem = (id: string, destino: string) => {
    // Instalar leva uma unidade só: com pilha, a linha fica.
    if (destino.startsWith("instalar") && (itens.find(i => i.id === id)?.quantidade ?? 1) > 1) return props.onMover(id, destino);
    animarAcao(id, "mover", () => props.onMover(id, destino));
  };
  const descartarItem = (id: string) => animarAcao(id, "descartar", () => props.onDescartar(id));
  const itensAnimados = itens.filter(item => !saidas[item.id]);
  Object.values(saidas).sort((a, b) => a.indice - b.indice).forEach(saida => itensAnimados.splice(Math.min(saida.indice, itensAnimados.length), 0, saida.item));

  const alternar = (id: string) => setMarcados(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const moverSelecionados = (destino: "mochila" | "abrigo") => {
    escolhidos.filter(i => i.local !== destino).forEach(i => moverItem(i.id, destino));
    setMarcados(new Set()); setEmSelecao(false); setMenuLote(false);
  };
  const descartarSelecionados = () => {
    if (props.somenteLeitura || !descarteLote) return;
    descarteLote.forEach(descartarItem);
    setDescarteLote(null); setMarcados(new Set()); setEmSelecao(false); setMenuLote(false);
  };
  const [quente, setQuente] = useState<string | null>(null);
  const [ancora, setAncora] = useState<Ancora | null>(null);
  const [menuDe, setMenuDe] = useState<{ id: string; x: number; y: number } | null>(null);
  const palco = useRef<HTMLDivElement>(null);
  const buscaRef = useRef<HTMLInputElement>(null);

  const mochila = itens.filter((i) => i.local === "mochila");
  /* A régua mede a MOCHILA: só o que está nela ocupa espaço
     (`ESTADOS_QUE_OCUPAM`, lib/character/carga.ts). Equipado e abrigo
     não entram. */
  const carregados = mochila;
  const ocupados = carregados.reduce((a, i) => a + i.ocupa, 0);
  let cursor = 0;
  const inicio = new Map(carregados.map((it) => { const s = cursor; cursor += it.ocupa; return [it.id, s] as const; }));
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const casa = (i: ItemHud) => !termo
    || i.nome.toLocaleLowerCase("pt-BR").includes(termo)
    || i.categoriaRotulo.toLocaleLowerCase("pt-BR").includes(termo);
  const contagem: Record<VistaHud, number> = {
    mochila: mochila.length,
    equipado: itens.filter((i) => i.local === "equipado").length,
    abrigo: itens.filter((i) => i.local === "abrigo").length,
    todos: itens.length,
  };
  const selecionado = itens.find((i) => i.id === ancora?.id) ?? null;

  const abrir = (id: string, el: HTMLElement) => {
    if (ancora?.id === id) { setAncora(null); return; }
    const s = palco.current!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    setAncora({ id, x: r.left - s.left, y: r.top - s.top + palco.current!.scrollTop, w: r.width, h: r.height });
  };
  const irPara = (v: VistaHud) => { setVista(v); setAncora(null); setMarcados(new Set()); };

  /* Atalhos das vistas só com o foco dentro do inventário. */
  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      if (descarteLote) { setDescarteLote(null); e.stopPropagation(); return; }
      if (menuLote) { setMenuLote(false); e.stopPropagation(); return; }
      if (emSelecao) { setEmSelecao(false); setMarcados(new Set()); e.stopPropagation(); return; }
      if (ancora) setAncora(null);
      else { setBusca(""); buscaRef.current?.blur(); }
      return;
    }
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    const v = VISTAS[Number(e.key) - 1];
    if (v) irPara(v.id);
  }

  const livre = capacidade - ocupados;

  return (
    <div className={`ih rc-fundo-modulo ${oxanium.variable}`} data-selecao={emSelecao || undefined} onKeyDown={aoTeclar}>
      <div className="ih-topo">
        {/* Faixa 1: onde o item está + saldo. Faixa 2: ferramentas. */}
        <div className="ih-topo-linha">
        <nav className="ih-abas" role="tablist" aria-label="Onde o item está">
          {VISTAS.map((v) => (
            v.id === "mochila" && (props.mochilas?.length ?? 0) > 1 ? (
              <div key={v.id} className="ih-aba" data-ativo={vista === v.id || undefined}>
                <div>
                  {vista === "mochila" ? (
                  <Select label="Mochila equipada" labelOculto className="ih-mochila-select"
                    value={props.mochilaEquipadaId ?? ""} disabled={props.somenteLeitura || !props.onSelecionarMochila}
                    options={[
                      ...(!props.mochilaEquipadaId ? [{ id: "", rotulo: "Sem mochila" }] : []),
                      ...(props.mochilas ?? []).map(mochila => ({ id: mochila.id, rotulo: mochila.nome })),
                    ]}
                    onChange={(id) => { irPara("mochila"); if (id) props.onSelecionarMochila?.(id); }} />
                  ) : (
                    <button type="button" role="tab" aria-selected={false} className="ih-aba-rot ih-mochila-abrir"
                      onClick={() => irPara("mochila")}>{props.nomeMochilaEquipada ?? "Mochila"}</button>
                  )}
                </div>
                <button type="button" role="tab" aria-selected={vista === v.id} aria-label="Ver mochila"
                  className="ih-aba-qtd ih-mochila-abrir" onClick={() => irPara("mochila")}>{contagem[v.id]}</button>
              </div>
            ) : (
            <button key={v.id} type="button" role="tab" aria-selected={vista === v.id}
              className="ih-aba" data-ativo={vista === v.id || undefined} onClick={() => irPara(v.id)}>
              <span className="ih-aba-rot">{v.id === "mochila" ? props.nomeMochilaEquipada ?? v.rotulo : v.rotulo}</span>
              <span className="ih-aba-qtd">{contagem[v.id]}</span>
            </button>
            )
          ))}
        </nav>
          <Carteira valor={props.aretz} onDefinir={props.somenteLeitura ? undefined : props.onDefinirAretz} />
        </div>
        <div className="ih-ferramentas">
          <label className="ih-busca">
            <Search size={15} strokeWidth={1.6} aria-hidden="true" />
            <input ref={buscaRef} value={busca} onChange={(e) => { setBusca(e.target.value); setMarcados(new Set()); }}
              placeholder="Rastrear item…" aria-label="Buscar item no inventário" />
            {busca
              ? <button type="button" className="ih-busca-tecla" onClick={() => setBusca("")}>esc</button>
              : null}
          </label>
          {!props.somenteLeitura && <button type="button" className="ih-selecao-botao" aria-pressed={emSelecao}
            aria-label={emSelecao ? "Encerrar seleção" : "Selecionar vários itens"}
            title={emSelecao ? "Encerrar seleção" : "Selecionar vários itens"}
            onClick={() => {
              setAncora(null); setMenuDe(null); setMenuLote(false);
              setEmSelecao(!emSelecao); setMarcados(new Set());
            }}><ListChecks size={18} strokeWidth={1.6} aria-hidden="true" /></button>}
          {props.onAbrirMercado && !props.somenteLeitura && (
            <button type="button" className="ih-mercado" onClick={() => { setAncora(null); props.onAbrirMercado!(); }}>
              <Glifo d="M3 4h2l2 11h11l2-8H6m3 13a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01" tam={18} />
              <span className="ih-mercado-rot">Mercado</span>
            </button>
          )}
        </div>
      </div>

      <div className="ih-lista-area">
      <div ref={palco} className="ih-palco" onClick={(e) => { if (e.target === e.currentTarget) setAncora(null); }}>
        <div key={vista} className="ih-boot">
          <Lista
            itens={vista === "todos" ? itensAnimados : itensAnimados.filter((i) => i.local === vista)}
            saidas={saidas}
            onReordenar={props.somenteLeitura || emSelecao || Object.keys(saidas).length ? undefined : props.onReordenar}
            vista={vista} capacidade={capacidade} casa={casa} termo={busca} inicio={inicio}
            livre={vista === "mochila" && !termo ? livre : 0}
            quente={quente} setQuente={setQuente} sel={ancora?.id} abrir={abrir}
            marcados={emSelecao && !props.somenteLeitura ? marcados : undefined} onMarcar={alternar}
            onMenu={emSelecao || props.somenteLeitura ? undefined : (id, x, y) => setMenuDe({ id, x, y })}
          />
        </div>

        {menuDe && (() => {
          const it = itens.find((i) => i.id === menuDe.id);
          if (!it) return null;
          return (
            <MenuDoItemInventario item={it} x={menuDe.x} y={menuDe.y} destinos={props.destinosDe(it)}
              onFechar={() => setMenuDe(null)}
              onVer={(el) => abrir(it.id, el)}
              onUsar={() => props.onUsar(it.id)}
              onMover={(d) => moverItem(it.id, d)}
              onDefinirPreco={props.onDefinirPreco && ((preco) => props.onDefinirPreco?.(it.id, preco))}
              onDescartar={() => descartarItem(it.id)} />
          );
        })()}
        {selecionado && ancora && (
          <CartaoItem key={selecionado.id} item={selecionado} ancora={ancora} palco={palco}
            podeCrescer={selecionado.local !== "mochila" || ocupados + selecionado.espacosPorItem <= capacidade}
            somenteLeitura={!!props.somenteLeitura}
            ficha={props.fichaDe?.(selecionado.id) ?? null}
            onGerenciarSuporte={props.onGerenciarSuporte ? () => { props.onGerenciarSuporte?.(selecionado.id); setAncora(null); } : undefined}
            destinos={props.destinosDe(selecionado)}
            onFechar={() => setAncora(null)}
            onUsar={() => { props.onUsar(selecionado.id); if (selecionado.examinar) setAncora(null); }}
            onAjustar={(d) => props.onAjustar(selecionado.id, d)}
            onMover={(d) => { moverItem(selecionado.id, d); setAncora(null); }}
            onDefinirPreco={props.onDefinirPreco && ((preco) => props.onDefinirPreco?.(selecionado.id, preco))}
            onDescartar={() => { descartarItem(selecionado.id); setAncora(null); }} />
        )}
      </div>

      {emSelecao && !props.somenteLeitura && <div className="ih-lote-ancora">
        <div className="ih-lote" role="toolbar" aria-label="Ações dos itens selecionados"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenuLote(false); }}>
          {!descarteLote && <>
          <span className="ih-lote-contagem" aria-live="polite"><strong>{escolhidos.length}</strong><span>{escolhidos.length === 1 ? "selecionado" : "selecionados"}</span></span>
          <button type="button" className="ih-lote-todos" disabled={!visiveis.length}
            aria-pressed={visiveis.length > 0 && escolhidos.length === visiveis.length}
            title={escolhidos.length === visiveis.length ? "Limpar seleção" : "Selecionar todos os itens visíveis"}
            onClick={() => { setMenuLote(false); setMarcados(escolhidos.length === visiveis.length ? new Set() : new Set(visiveis.map(i => i.id))); }}>
            <span>{visiveis.length > 0 && escolhidos.length === visiveis.length ? "Limpar" : "Selecionar todos"}</span>
          </button>
          <span className="ih-lote-separador" aria-hidden="true" />
          <div className="ih-lote-destinos">
            <button type="button" className="ih-lote-mover" aria-expanded={menuLote} aria-controls="ih-lote-destinos"
              disabled={!escolhidos.length} onClick={() => setMenuLote(!menuLote)}>
              <ArrowRightLeft size={16} strokeWidth={1.7} /><span>Mover itens</span><ChevronUp size={14} data-aberto={menuLote || undefined} />
            </button>
            {menuLote && <div id="ih-lote-destinos" className="ih-lote-menu" aria-label="Destino dos itens">
              <span className="ih-tag">Mover para</span>
              <button type="button" disabled={!escolhidos.some(i => i.local !== "mochila")} onClick={() => moverSelecionados("mochila")}><Backpack size={17} strokeWidth={1.6} />Mochila<ArrowRight size={14} /></button>
              <button type="button" disabled={!escolhidos.some(i => i.local !== "abrigo")} onClick={() => moverSelecionados("abrigo")}><Warehouse size={17} strokeWidth={1.6} />Abrigo<ArrowRight size={14} /></button>
            </div>}
          </div>
          </>}
          {descarteLote ? (
            <div className="ih-lote-confirmacao" role="group" aria-label="Confirmar descarte dos itens selecionados">
              <span>Descartar {descarteLote.length} {descarteLote.length === 1 ? "item" : "itens"}?</span>
              <button type="button" className="ih-lote-descartar" onClick={descartarSelecionados}>Confirmar</button>
              <button type="button" onClick={() => setDescarteLote(null)}>Cancelar</button>
            </div>
          ) : (
            <button type="button" className="ih-lote-descartar" disabled={!escolhidos.length}
              onClick={() => { setMenuLote(false); setDescarteLote(escolhidos.map(i => i.id)); }}>
              <Trash2 size={16} strokeWidth={1.7} /><span>Descartar</span>
            </button>
          )}
          {!descarteLote && <button type="button" className="ih-lote-fechar" title="Encerrar seleção" aria-label="Encerrar seleção" onClick={() => { setEmSelecao(false); setMarcados(new Set()); setMenuLote(false); }}><X size={16} strokeWidth={1.7} /></button>}
        </div>
      </div>}
      </div>
      {/* A régua fica fora do palco rolável, ancorada embaixo. */}
      {vista === "mochila" && (
        <div className="ih-regua-base">
          <Regua itens={carregados} capacidade={capacidade} ocupados={ocupados} livre={livre}
            casa={casa} filtrando={!!termo} quente={quente} setQuente={setQuente} sel={ancora?.id} abrir={abrir} />
        </div>
      )}

      {props.rodape && <div className="ih-rodape">{props.rodape}</div>}
    </div>
  );
}

function Carteira({ valor, onDefinir }: { valor: number | null; onDefinir?: (texto: string) => string | null }) {
  const { editavel, abrir, campo, aviso } = useEdicaoSaldo(valor, onDefinir);
  return (
    /* O bloco INTEIRO abre o editor — o hexágono e o rótulo também, não
       só o número. O botão do valor continua lá para teclado e leitor
       de tela; o clique dele sobe até aqui e abre o mesmo editor. */
    <div className="ih-carteira" data-testid="console-carteira" data-editavel={editavel || undefined}
      onClick={abrir} title={editavel && !campo ? "Editar saldo — aceita contas: +250, -150, 3000-555" : undefined}>
      <span className="ih-carteira-txt">
        <span className="ih-carteira-simbolo" aria-hidden="true">Ⱥ</span>
        <span className="ih-tag">Aretz</span>
        {campo ? (
          <input className="ih-carteira-val ih-carteira-campo" {...campo} />
        ) : onDefinir && valor != null ? (
          <button type="button" className="ih-carteira-val" data-testid="console-carteira-aretz">{fmt(valor)}</button>
        ) : (
          <span className="ih-carteira-val" data-testid="console-carteira-aretz">{valor == null ? "—" : fmt(valor)}</span>
        )}
      </span>
      {aviso && <span className="ih-carteira-aviso" role="alert">{aviso}</span>}
    </div>
  );
}

/* ── régua de espaços da mochila ── */
function Regua({ itens, capacidade, ocupados, livre, casa, filtrando, quente, setQuente, sel, abrir }: {
  itens: ItemHud[]; capacidade: number; ocupados: number; livre: number;
  casa: (i: ItemHud) => boolean; filtrando: boolean;
  quente: string | null; setQuente: (s: string | null) => void; sel?: string;
  abrir: (id: string, el: HTMLElement) => void;
}) {
  let cursor = 0;
  const trechos = itens.map((it) => { const s = cursor; cursor += it.ocupa; return { it, s, n: it.ocupa }; });
  const estado = livre < 0 ? `${-livre} excedente${-livre > 1 ? "s" : ""}` : livre === 0 ? "mochila cheia" : `${livre} ${livre > 1 ? "livres" : "livre"}`;
  return (
    <div className="ih-regua">
      <div className="ih-regua-cab">
        <span className="ih-regua-num" data-excedido={livre < 0 || undefined}>
          {ocupados}<span className="ih-regua-cap">/{capacidade}</span>
        </span>
        <span className="ih-tag">espaços</span>
        <span className="ih-tag ih-regua-estado" data-alerta={livre <= 1 || undefined}>{estado}</span>
      </div>
      <div className="ih-regua-trilho" role="meter" aria-valuenow={ocupados} aria-valuemin={0} aria-valuemax={capacidade}
        aria-label={`${ocupados} de ${capacidade} espaços ocupados`}>
        {trechos.map((t) => {
          const aceso = quente === t.it.id || sel === t.it.id;
          return (
            <button key={t.it.id} type="button" className="ih-trecho" data-vertente={t.it.vertente}
              data-aceso={aceso || undefined} data-apagado={(filtrando && !casa(t.it)) || undefined}
              // Da metade da régua em diante o nome abre para a ESQUERDA — à direita ele saía da janela.
              data-lado={t.s + t.n / 2 > Math.max(ocupados, capacidade) / 2 ? "fim" : undefined}
              style={{ ...estiloCategoria(t.it.temaCategoria ?? t.it.categoria, t.it.vertente), flexGrow: t.n }} title={`${t.it.nome} · ${t.n} esp.`}
              onMouseEnter={() => setQuente(t.it.id)} onMouseLeave={() => setQuente(null)}
              onClick={(e) => abrir(t.it.id, e.currentTarget)}>
              {Array.from({ length: t.n }, (_, i) => (
                <span key={i} className="ih-seg" data-excedente={t.s + i >= capacidade || undefined} />
              ))}
              <span className="ih-trecho-nome">{t.it.nome}</span>
            </button>
          );
        })}
        {livre > 0 && (
          <span className="ih-trecho ih-trecho--livre" style={{ flexGrow: livre }}>
            {Array.from({ length: livre }, (_, i) => <span key={i} className="ih-seg" data-vazio />)}
          </span>
        )}
      </div>
    </div>
  );
}

/* ── lista ── */
function Lista({ itens, vista, capacidade, casa, termo, livre, inicio, quente, setQuente, sel, abrir, onMenu, marcados, onMarcar, saidas, onReordenar }: {
  itens: ItemHud[]; vista: VistaHud; capacidade: number; casa: (i: ItemHud) => boolean; termo: string; livre: number;
  inicio: Map<string, number>;
  quente: string | null; setQuente: (s: string | null) => void; sel?: string;
  abrir: (id: string, el: HTMLElement) => void;
  onMenu?: (id: string, x: number, y: number) => void;
  marcados?: Set<string>; onMarcar?: (id: string) => void;
  saidas: Record<string, { tipo: "mover" | "descartar"; altura: number }>;
  onReordenar?: (id: string, targetId: string, side: "antes" | "depois") => void;
}) {
  const [arrastado, setArrastado] = useState<string | null>(null);
  const [alvoDrag, setAlvoDrag] = useState<{ id: string; lado: "antes" | "depois" } | null>(null);
  const [avisoOrdem, setAvisoOrdem] = useState("");
  const encerrarDrag = () => { setArrastado(null); setAlvoDrag(null); };
  const naMochila = vista === "mochila";
  const linhas = itens.filter(casa);
  const total = itens.reduce((a, i) => a + (i.preco ?? 0) * i.quantidade, 0);

  return (
    <div className="ih-lista" data-vista={vista} data-arrastando={!!arrastado || undefined}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAlvoDrag(null); }}>
      <span className="rv-sr-only" aria-live="polite">{avisoOrdem}</span>
      <div className="ih-lin ih-lin--cab">
        <span />
        <span className="ih-tag">item</span>
        <span className="ih-tag">categoria</span>
        <span className="ih-tag">{naMochila ? "ocupa" : vista === "todos" ? "local" : "espaço"}</span>
        <span className="ih-tag ih-dir">valor</span>
      </div>
      {linhas.map((it, ix) => {
        const s = inicio.get(it.id) ?? 0;
        return (
          <LinhaLista key={it.id} type="button" className="ih-lin" data-id={it.id} data-saida={saidas[it.id]?.tipo} data-vertente={it.vertente}
            draggable={!!onReordenar}
            aria-keyshortcuts={onReordenar ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
            title={onReordenar ? "Arrastar para reordenar · Alt + ↑/↓" : undefined}
            data-arrastado={arrastado === it.id || undefined}
            data-insercao={alvoDrag?.id === it.id ? alvoDrag.lado : undefined}
            onDragStart={e => {
              if (!onReordenar) { e.preventDefault(); return; }
              setArrastado(it.id); setAlvoDrag(null);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("application/x-ruptura-inventory", it.id);
              e.dataTransfer.setDragImage(e.currentTarget, 24, 20);
            }}
            onDragOver={e => {
              if (!onReordenar || !arrastado) return;
              if (arrastado === it.id) { setAlvoDrag(null); return; }
              e.preventDefault(); e.dataTransfer.dropEffect = "move";
              const rect = e.currentTarget.getBoundingClientRect();
              const lado = e.clientY < rect.top + rect.height / 2 ? "antes" : "depois";
              setAlvoDrag(prev => prev?.id === it.id && prev.lado === lado ? prev : { id: it.id, lado });
            }}
            onDrop={e => {
              if (!onReordenar || !arrastado || arrastado === it.id) return;
              e.preventDefault();
              if (e.dataTransfer.getData("application/x-ruptura-inventory") !== arrastado) { encerrarDrag(); return; }
              const rect = e.currentTarget.getBoundingClientRect();
              const lado = e.clientY < rect.top + rect.height / 2 ? "antes" : "depois";
              onReordenar(arrastado, it.id, lado);
              setAvisoOrdem(`Item reposicionado ${lado} de ${it.nome}.`);
              encerrarDrag();
            }}
            onDragEnd={encerrarDrag}
            onKeyDown={e => {
              if (!onReordenar || !e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault(); e.stopPropagation();
              const alvo = linhas[ix + (e.key === "ArrowUp" ? -1 : 1)];
              if (!alvo) return;
              onReordenar(it.id, alvo.id, e.key === "ArrowUp" ? "antes" : "depois");
              setAvisoOrdem(`${it.nome} reposicionado.`);
            }}
            data-quente={quente === it.id || undefined} data-sel={(marcados?.has(it.id) || sel === it.id) || undefined}
            aria-pressed={marcados ? marcados.has(it.id) : undefined}
            style={{ ...estiloCategoria(it.temaCategoria ?? it.categoria, it.vertente), animationDelay: saidas[it.id] ? "0ms" : `${ix * 25}ms`, "--ih-saida-altura": `${saidas[it.id]?.altura ?? 56}px` } as CSSProperties}
            onMouseEnter={() => setQuente(it.id)} onMouseLeave={() => setQuente(null)}
            onClick={(e) => { if (saidas[it.id]) return; marcados ? onMarcar?.(it.id) : abrir(it.id, e.currentTarget); }}
            onContextMenu={onMenu ? (e) => { e.preventDefault(); if (!saidas[it.id]) onMenu(it.id, e.clientX, e.clientY); } : undefined}>
            {onReordenar && <span className="ih-drag-alca" aria-hidden="true" title="Arrastar para reordenar · Alt + ↑/↓"><GripVertical size={12} /></span>}
            <IconeLinhaLista className="ih-lin-icone" data-selecao={marcados ? true : undefined}>{marcados ? <span className="ih-marca" data-marcado={marcados.has(it.id) || undefined}><Check size={18} strokeWidth={1.8} /></span> : <ItemCategoryIcon category={it.categoria} weaponName={it.weaponName ?? it.nome} itemType={it.tipo} armorRegions={it.regioes} size={20} strokeWidth={1.6} />}</IconeLinhaLista>
            <span className="ih-lin-nome">
              <span className="ih-nome linha-lista-titulo">{separarTipo(it.nome).titulo}</span>
              {/* Arma de família ("SW-80 Parallax (Rifle de precisão)") não repete o tipo
                  aqui; célula de energia já diz o que é no rótulo das cargas. */}
              {it.categoria !== "arma" && it.tipo !== "Célula" && (it.tipo ?? separarTipo(it.nome).tipo) && <span className="ih-tag ih-fraco">{it.tipo ?? separarTipo(it.nome).tipo}</span>}
              {it.quantidade > 1 && <span className="ih-mono ih-fraco">×{it.quantidade}</span>}
              {(it.cargas || it.municao) && (
                <span className="ih-tag ih-fraco">{it.cargas ? (it.tipo === "Célula" ? "células" : "cargas") : "munição"} {(it.cargas ?? it.municao)!.join("/")}</span>
              )}
            </span>
            <span className="ih-tag ih-cor">{it.categoriaRotulo}</span>
            {naMochila ? (
              <span className="ih-ocupa">
                <span className="ih-blocos">
                  {Array.from({ length: it.ocupa }, (_, i) => (
                    <span key={i} className="ih-bloco" data-excedente={s + i >= capacidade || undefined} />
                  ))}
                </span>
                <span className="ih-mono ih-fraco ih-pequeno">{it.ocupa} {it.ocupa === 1 ? "espaço" : "espaços"}</span>
              </span>
            ) : vista === "todos" ? (
              <span className="ih-tag ih-local" data-local={it.local}>{it.localRotulo ?? it.local}</span>
            ) : (
              <span className="ih-blocos">
                {Array.from({ length: Math.max(it.espacosPorItem, 1) }, (_, i) => <span key={i} className="ih-bloco" />)}
              </span>
            )}
            <span className="ih-valor ih-dir">
              {it.preco == null ? "—" : <><span className="ih-aretz">Ⱥ</span> {fmt(it.preco * it.quantidade)}</>}
            </span>
          </LinhaLista>
        );
      })}
      {linhas.length === 0 && (
        <div className="ih-quieto">
          <span className="ih-quieto-tit">{termo ? `Nada com “${termo}”` : vista === "abrigo" ? "Abrigo vazio" : "Nada aqui"}</span>
          <span className="ih-tag">{termo ? "tente a aba todos" : vista === "abrigo" ? "o que você guardar aqui não ocupa a mochila" : "nenhum item neste lugar"}</span>
        </div>
      )}
      {livre > 0 && (
        <div className="ih-lin ih-lin--livre">
          <span className="linha-lista-icone ih-lin-icone ih-lin-icone--vazio" />
          <span className="ih-tag ih-fraco">espaço disponível</span>
          <span />
          <span className="ih-blocos">{Array.from({ length: livre }, (_, i) => <span key={i} className="ih-bloco" data-vazio />)}</span>
          <span />
        </div>
      )}
      {vista === "todos" && itens.length > 0 && (
        <div className="ih-lista-pe">
          <span className="ih-tag ih-fraco">{linhas.length} de {itens.length}</span>
          <span className="ih-tag ih-fraco">patrimônio em itens · <span className="ih-aretz">Ⱥ {fmt(total)}</span></span>
        </div>
      )}
    </div>
  );
}

/* ── cartão flutuante ── */
function CartaoItem({ item: it, ancora, palco, podeCrescer, somenteLeitura, destinos, onFechar, onUsar, onAjustar, onMover, onDescartar, onDefinirPreco, ficha, onGerenciarSuporte }: {
  onDefinirPreco?: (preco: number | null) => void;
  onGerenciarSuporte?: () => void;
  item: ItemHud; ancora: Ancora; palco: React.RefObject<HTMLDivElement | null>; ficha?: PecaHud | null;
  podeCrescer: boolean; somenteLeitura: boolean; destinos: DestinoHud[];
  onFechar: () => void; onUsar: () => void; onAjustar: (d: number) => void;
  onMover: (destino: string) => void; onDescartar: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; lado: "e" | "d" } | null>(null);
  const [movendo, setMovendo] = useState(false);
  const L = 360;

  useEffect(() => {
    if (ficha) return;
    const p = palco.current!;
    const largura = p.clientWidth;
    const altura = p.scrollHeight;
    const h = ref.current!.offsetHeight;
    const direita = ancora.x + ancora.w + 16 + L < largura;
    /* Linha de lista ocupa a largura toda: aí o cartão encosta na
       direita do palco em vez de cair para fora. */
    const x = direita ? ancora.x + ancora.w + 16 : Math.max(0, Math.min(largura - L, ancora.x + ancora.w - L - 8));
    const y = Math.max(0, Math.min(altura - h, ancora.y + ancora.h / 2 - h / 2));
    setPos({ x, y, lado: direita ? "e" : "d" });
  }, [ancora, it, palco, movendo]);

  useEffect(() => {
    if (ficha) return;
    const h = (e: MouseEvent) => {
      const alvo = e.target as HTMLElement;
      if (ref.current && !ref.current.contains(alvo) && !alvo.closest(".ih-lin, .ih-trecho")) onFechar();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onFechar]);

  const stats: { rotulo: string; valor: ReactNode }[] = useMemo(() => [
    { rotulo: "Espaços / item", valor: it.espacosPorItem },
    ...(it.preco != null ? [{ rotulo: "Preço base", valor: <><span className="ih-aretz">Ⱥ</span> {fmt(it.preco)}</> }] : []),
    ...(it.linhas ?? []).map((l) => ({ rotulo: l.rotulo, valor: l.valor })),
  ], [it]);

  const acoes = (
    <div className="ih-cartao-acoes">
              {movendo && (
                <div className="ih-mover ih-boot">
                  {destinos.map((d) => (
                    <button key={d.id} type="button" className="ih-mover-op" disabled={d.motivo != null}
                      title={d.motivo ?? undefined} onClick={() => onMover(d.id)}>
                      <span className="ih-tag">{d.rotulo}</span>
                      <span className="ih-mono ih-fraco ih-pequeno">{d.motivo ? "indisponível" : "→"}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="ih-acoes-linha">
                <div className="ih-passo">
                  <button type="button" disabled={it.quantidade <= 1} onClick={() => onAjustar(-1)} aria-label="Diminuir quantidade">−</button>
                  <span aria-live="polite">{it.quantidade}</span>
                  <button type="button" disabled={!podeCrescer} onClick={() => onAjustar(+1)} aria-label="Aumentar quantidade">+</button>
                </div>
                <button type="button" className="ih-usar" disabled={!it.usavel} onClick={onUsar}
                  title={it.usavel ? undefined : "Este item não declara uso automatizável."}>
                  {it.examinar ? "Examinar" : it.usavel ? "Usar" : "Passivo"}
                </button>
                <button type="button" className="ih-quad" data-ativo={movendo || undefined} aria-expanded={movendo}
                  onClick={() => setMovendo((m) => !m)} title="Mover"><Glifo d={IC.mover} tam={16} /></button>
                <Descartar onFeito={onDescartar} />
              </div>
            </div>
  );

  if (ficha) {
    return <FichaItemModal p={ficha} fixo onFechar={onFechar} rodape={somenteLeitura ? undefined : (
      <RodapeItem onGerenciarSuporte={ficha.suporteMunicao ? onGerenciarSuporte : undefined} item={it} podeCrescer={podeCrescer} destinos={destinos} onUsar={onUsar} onAjustar={onAjustar} onMover={onMover} onDescartar={onDescartar} onDefinirPreco={onDefinirPreco} />
    )} />;
  }

  return (
    <div ref={ref} className="ih-cartao" data-vertente={it.vertente} data-lado={pos?.lado}
      data-pronto={pos ? true : undefined} role="dialog" aria-label={it.nome}
      style={{ ...estiloCategoria(it.temaCategoria ?? it.categoria, it.vertente), left: pos?.x ?? -9999, top: pos?.y ?? 0, width: L }}>
      <div className="ih-cartao-caixa">
        <div className="ih-cartao-arte">
          <span className="ih-cartao-arte-glifo"><ItemCategoryIcon category={it.categoria} weaponName={it.weaponName ?? it.nome} itemType={it.tipo} armorRegions={it.regioes} size={150} strokeWidth={0.9} /></span>
          <div className="ih-cartao-sobre">
            <span className="ih-tag ih-cor">{it.categoriaRotulo}</span>
            {it.raridade && <><span className="ih-losango" /><span className="ih-tag ih-fraco">{it.raridade}</span></>}
          </div>
          <button type="button" className="ih-cartao-fechar" onClick={onFechar} aria-label="Fechar"><Glifo d={IC.fechar} tam={14} /></button>
          <h2 className="ih-cartao-nome">{it.nome}</h2>
        </div>

        <div className="ih-cartao-corpo">
          {it.descricao && <div className="ih-cartao-desc">{it.descricao}</div>}
          {it.destaque && (
            <div className="ih-destaque">
              <span className="ih-destaque-val">{it.destaque.valor}</span>
              <span className="ih-destaque-txt">
                <span className="ih-tag ih-fraco">{it.destaque.rotulo}</span>
                {it.destaque.sufixo && <span style={{ whiteSpace: "pre-line" }}>{it.destaque.sufixo}</span>}
              </span>
            </div>
          )}
          {(it.pa != null || it.municao || it.cargas) && (
            <div className="ih-chips">
              {it.pa != null && (
                <div className="ih-chip"><span className="ih-tag ih-fraco">PA</span>
                  <span className="ih-chip-v">{Array.from({ length: it.pa }, (_, i) => <span key={i} className="ih-pa" />)}</span></div>
              )}
              {it.municao && (
                <div className="ih-chip"><span className="ih-tag ih-fraco">Munição</span>
                  <span className="ih-chip-v ih-chip-num">{it.municao[0]}<span className="ih-fraco">/{it.municao[1]}</span></span></div>
              )}
              {it.cargas && (
                <div className="ih-chip"><span className="ih-tag ih-fraco">Cargas</span>
                  <span className="ih-chip-v">{Array.from({ length: it.cargas[1] }, (_, i) => <span key={i} className="ih-carga" data-cheia={i < it.cargas![0] || undefined} />)}</span></div>
              )}
            </div>
          )}
          <dl className="ih-stats">
            {stats.map((s) => <div key={s.rotulo}><dt className="ih-tag ih-fraco">{s.rotulo}</dt><dd>{s.valor}</dd></div>)}
          </dl>
          {it.propriedades && it.propriedades.length > 0 && (
            <div className="ih-props">{it.propriedades.map((p) => <span key={p} className="ih-prop">{p}</span>)}</div>
          )}
        </div>

        {!somenteLeitura && acoes}
      </div>
    </div>
  );
}

/** Confirmação explícita para excluir a instância inteira do inventário. */
function Descartar({ onFeito }: { onFeito: () => void }) {
  const [confirmando, setConfirmando] = useState(false);
  if (confirmando) return (
    <div className="ih-descartar-confirmacao" role="group" aria-label="Excluir item?"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setConfirmando(false); } }}>
      <span className="ih-tag">Excluir item?</span>
      <button type="button" className="ih-descartar-confirmar" autoFocus onClick={onFeito}>Excluir</button>
      <button type="button" onClick={() => setConfirmando(false)}>Cancelar</button>
    </div>
  );
  return (
    <button type="button" className="ih-quad ih-descartar" onClick={() => setConfirmando(true)}
      title="Excluir item" aria-label="Excluir item">
      <Glifo d={IC.lixo} tam={16} />
    </button>
  );
}

/**
 * Rodapé do modal de item: quantidade (− valor +, o valor editável como
 * nos recursos: "5", "+1", "-2"), a ação principal (Usar, ou "Passivo")
 * e "⋯" com o resto — cada destino com nome e, isolado, Descartar com
 * confirmação.
 */
export function RodapeItem({ item: it, podeCrescer, destinos, onUsar, onAjustar, onMover, onDescartar, onDefinirPreco, onGerenciarSuporte, acao, travarQuantidade }: {
  onDefinirPreco?: (preco: number | null) => void;
  onGerenciarSuporte?: () => void;
  /** Botão principal no lugar de "Usar" (o Bando põe Pegar/Devolver). */
  acao?: { rotulo: string; agir: () => void };
  /** Quantidade só para ler (item com outra pessoa). */
  travarQuantidade?: boolean;
  item: ItemHud; podeCrescer: boolean; destinos: DestinoHud[];
  onUsar: () => void; onAjustar: (d: number) => void; onMover: (destino: string) => void; onDescartar: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [editandoPreco, setEditandoPreco] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) { setConfirmando(false); setEditandoPreco(false); return; }
    const fora = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); if (editandoPreco) setEditandoPreco(false); else setMenu(false); } };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [menu, editandoPreco]);
  const principal = destinos.find((d) => d.principal && d.motivo == null);
  const outros = destinos.filter((d) => d.motivo == null && d !== principal);
  return (
    <div className="ih-modal-acoes" ref={ref}>
      <span className="ih-modal-acoes-qtd">
        <button type="button" disabled={travarQuantidade || it.quantidade <= 1} onClick={() => onAjustar(-1)} aria-label="Diminuir quantidade">−</button>
        <ResourceValueCard atual={it.quantidade} max={podeCrescer && !travarQuantidade ? 9999 : it.quantidade} min={travarQuantidade ? it.quantidade : 1} rotulo="Quantidade" mostrarMax={false}
          className="ih-modal-acoes-valor" inputClassName="ih-modal-acoes-input" testIdPrefix="console-inv"
          onGravar={(v) => { if (v !== it.quantidade) onAjustar(v - it.quantidade); }} />
        <button type="button" disabled={travarQuantidade || !podeCrescer} onClick={() => onAjustar(+1)} aria-label="Aumentar quantidade">+</button>
        <small>unid.</small>
      </span>
      <span style={{ flex: 1 }} />
      {onGerenciarSuporte && <button type="button" className="ih-modal-acoes-usar" onClick={onGerenciarSuporte}>Munição</button>}
      {acao ? <button type="button" className="ih-modal-acoes-usar" onClick={acao.agir}>{acao.rotulo}</button>
        : principal ? <button type="button" className="ih-modal-acoes-usar" onClick={() => onMover(principal.id)}>{rotuloDestino(principal)}</button>
        : it.usavel && <button type="button" className="ih-modal-acoes-usar" onClick={onUsar}>{it.examinar ? "Examinar" : "Usar"}</button>}
      <button type="button" className="ih-modal-acoes-mais" data-on={menu || undefined} aria-expanded={menu} aria-haspopup="menu"
        aria-label="Mais ações" onClick={() => setMenu((m) => !m)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
      </button>
      {menu && (
        <div className="ih-modal-acoes-menu" role="menu">
          {/* Só os destinos possíveis — os indisponíveis só poluíam a lista. */}
          {outros.map((d) => (
            <button key={d.id} type="button" role="menuitem" className="ih-modal-acoes-item" onClick={() => { setMenu(false); onMover(d.id); }}>
              {iconeDestino(d)}{rotuloDestino(d)}
            </button>
          ))}
          {onDefinirPreco && (editandoPreco
            ? <EditorDePreco item={it} onDefinir={onDefinirPreco} onFechar={() => setMenu(false)} />
            : <button type="button" role="menuitem" className="ih-modal-acoes-item" onClick={() => { setConfirmando(false); setEditandoPreco(true); }}><Tag aria-hidden="true" />Editar preço</button>)}
          {(outros.length > 0 || onDefinirPreco) && <span className="ih-modal-acoes-sep" />}
          <button type="button" role="menuitem" className="ih-modal-acoes-item" data-perigo data-confirmando={confirmando || undefined}
            onClick={() => { if (confirmando) { setMenu(false); onDescartar(); } else setConfirmando(true); }}>
            <Trash2 aria-hidden="true" />{confirmando ? "Clique de novo para descartar" : "Descartar"}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Campo de preço dentro do menu do item, no lugar da linha "Editar preço".
 * Enter ou ✓ grava; ↺ aparece só no preço já editado e volta ao anterior.
 */
function EditorDePreco({ item: it, onDefinir, onFechar }: { item: ItemHud; onDefinir: (preco: number | null) => void; onFechar: () => void }) {
  const [texto, setTexto] = useState(it.preco == null ? "" : String(it.preco));
  const gravar = (preco: number | null) => { onDefinir(preco); onFechar(); };
  const confirmar = () => {
    if (!texto) return;
    const preco = Number(texto);
    gravar(preco === it.precoDoLivro ? null : preco);
  };
  const desfazer = it.precoDoLivro != null ? `Voltar para Ⱥ ${fmt(it.precoDoLivro)}` : "Tirar o preço";
  return (
    <form className="ih-preco" data-testid="console-inv-preco" onSubmit={(e) => { e.preventDefault(); confirmar(); }}>
      <label className="ih-preco-rotulo" htmlFor={`ih-preco-${it.id}`}>{it.quantidade > 1 ? "Preço por unidade" : "Preço"}</label>
      <span className="ih-preco-linha">
        <span className="ih-preco-campo">
          <span aria-hidden="true">Ⱥ</span>
          <input id={`ih-preco-${it.id}`} autoFocus inputMode="numeric" autoComplete="off" value={texto} placeholder="0"
            onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}
            onChange={(e) => setTexto(e.target.value.replace(/\D/g, "").slice(0, 9))} />
        </span>
        {it.precoEditado && <button type="button" className="ih-preco-btn" title={desfazer} aria-label={desfazer} onClick={() => gravar(null)}><RotateCcw aria-hidden="true" /></button>}
        <button type="submit" className="ih-preco-btn" data-principal disabled={!texto} title="Salvar preço" aria-label="Salvar preço"><Check aria-hidden="true" /></button>
      </span>
    </form>
  );
}

/** Texto da ação de cada destino: guardar, mover ou equipar — com o lugar por extenso. */
function rotuloDestino(d: DestinoHud): string {
  if (d.acao) return d.acao;
  const lugar = d.rotulo.toLowerCase();
  if (d.id === "bando") return "Mandar para o bando";
  if (d.id === "abrigo") return "Guardar no abrigo";
  if (d.id === "mochila") return "Guardar na mochila";
  if (d.id.startsWith("suporte:")) return `Colocar em ${d.rotulo}`;
  if (d.id.startsWith("acesso_rapido")) return `Mover para ${lugar}`;
  if (d.id.startsWith("arma_") || d.id === "escudo") return `Equipar: ${lugar}`;
  if (d.id === "equipado") return "Equipar";
  if (d.id === "suporte_municao") return `Equipar: ${lugar}`;
  return `Equipar: ${lugar}`;
}

/** Ícone da aba Bando (`public/vtt/trilha-compacta/aba-bando.svg`), inline para herdar cor e hover do menu. */
function IconeBando() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <g transform="translate(1.826 1.826) scale(0.39130)">
        <path d="M48,47h-2V18H8H6v29H4c-0.5,0-1,0.5-1,1c0,0.6,0.5,1,1,1h44c0.5,0,1-0.4,1-1C49,47.5,48.5,47,48,47z M32,47H20V33c0-3.3,2.7-6,6-6s6,2.7,6,6V47z" />
        <polygon points="44.2,3 7.8,3 7,6 45,6" /><polygon points="45.6,8 6.4,8 5.6,11 46.4,11" /><polygon points="46.9,13 5.1,13 4.3,16 47.7,16" />
      </g>
    </svg>
  );
}

/** Ícone de cada destino no menu "⋯" — o mesmo do lugar: o encaixe da aba Equipamentos, a aba Bando. */
const ENCAIXES_ICONE = new Set(["arma_primaria", "arma_secundaria", "acesso_rapido_1", "acesso_rapido_2", "traje", "suporte_municao", "acessorio_1", "acessorio_2", "estrutura_dorsal", "locomocao", "mochila_equipada", "cabeca", "tronco", "membro_superior", "membro_inferior"]);
function iconeDestino(d: DestinoHud) {
  if (d.icone) return d.icone;
  if (d.id === "bando") return <IconeBando />;
  if (d.id === "abrigo") return <Warehouse aria-hidden="true" />;
  if (d.id === "mochila") return <IconeDoEncaixe encaixe="mochila_equipada" size={16} />;
  if (d.id.startsWith("suporte:")) return <IconeDoEncaixe encaixe="suporte_municao" size={16} />;
  if (d.id === "escudo") return <IconeDoEncaixe encaixe="arma_secundaria" size={16} />;
  if (ENCAIXES_ICONE.has(d.id)) return <IconeDoEncaixe encaixe={d.id as EncaixeHud} size={16} />;
  return <Shirt aria-hidden="true" />;
}

/**
 * Menu do botão direito numa linha do inventário — o mesmo desenho do
 * menu da aba Equipamentos (`.hx-menu`): cabeçalho com o item, a ação
 * principal em barra (a do item, como Instalar; senão Usar, quando há
 * uso; senão Ver item), o resto em lista e Descartar isolado, com
 * confirmação.
 */
function MenuDoItemInventario({ item: it, x, y, destinos, onFechar, onVer, onUsar, onMover, onDescartar, onDefinirPreco }: {
  onDefinirPreco?: (preco: number | null) => void;
  item: ItemHud; x: number; y: number; destinos: DestinoHud[];
  onFechar: () => void; onVer: (el: HTMLElement) => void; onUsar: () => void; onMover: (d: string) => void; onDescartar: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [confirmando, setConfirmando] = useState(false);
  const [editandoPreco, setEditandoPreco] = useState(false);
  const editando = useRef(false);
  editando.current = editandoPreco;
  // O campo é mais alto que a linha: o menu sobe se passar da borda da tela.
  useEffect(() => {
    const el = ref.current;
    if (el && editandoPreco) setPos((p) => ({ ...p, top: Math.min(p.top, window.innerHeight - el.offsetHeight - 8) }));
  }, [editandoPreco]);
  useEffect(() => {
    const el = ref.current;
    if (el) setPos({ left: Math.min(x, window.innerWidth - el.offsetWidth - 8), top: Math.min(y, window.innerHeight - el.offsetHeight - 8) });
    el?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    const fora = (ev: PointerEvent) => { if (!ref.current?.contains(ev.target as Node)) onFechar(); };
    const tecla = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.stopPropagation(); if (editando.current) setEditandoPreco(false); else onFechar(); } };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [x, y, onFechar]);
  const fazer = (f: () => void) => () => { f(); onFechar(); };
  const verItem = () => { const linha = document.querySelector<HTMLElement>(`.ih-lin[data-id="${it.id}"]`); if (linha) onVer(linha); };
  const principal = destinos.find((d) => d.principal && d.motivo == null);
  const possiveis = destinos.filter((d) => d.motivo == null && d !== principal);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={ref} className="hx-menu" role="menu" aria-label={`Ações de ${it.nome}`}
      style={{ ...estiloCategoria(it.temaCategoria ?? it.categoria, it.vertente), left: pos.left, top: pos.top }}
      onContextMenu={(ev) => ev.preventDefault()}>
      <CabecalhoMenuItemHud titulo={separarTipo(it.nome).titulo}
        icone={<ItemCategoryIcon category={it.categoria} weaponName={it.weaponName ?? it.nome} itemType={it.tipo} armorRegions={it.regioes} size={18} strokeWidth={1.6} />}
        detalhes={<><span>{it.categoriaRotulo}</span>{it.quantidade > 1 && <span>×{it.quantidade}</span>}</>}
      />
      <AcaoPrincipalMenuItemHud rotulo={principal ? rotuloDestino(principal) : it.examinar ? "Examinar" : it.usavel ? "Usar" : "Ver item"}
        agir={fazer(principal ? () => onMover(principal.id) : it.usavel ? onUsar : verItem)} />
      <div className="hx-menu-secao">
        {(principal || it.usavel) && <button type="button" role="menuitem" className="hx-menu-item" onClick={fazer(verItem)}><Eye aria-hidden="true" />Ver item</button>}
        {possiveis.map((d) => (
          <button key={d.id} type="button" role="menuitem" className="hx-menu-item" onClick={fazer(() => onMover(d.id))}>{iconeDestino(d)}{rotuloDestino(d)}</button>
        ))}
        {onDefinirPreco && (editandoPreco
          ? <EditorDePreco item={it} onDefinir={onDefinirPreco} onFechar={onFechar} />
          : <button type="button" role="menuitem" className="hx-menu-item" onClick={() => { setConfirmando(false); setEditandoPreco(true); }}><Tag aria-hidden="true" />Editar preço</button>)}
      </div>
      <div className="hx-menu-secao">
        <button type="button" role="menuitem" className="hx-menu-item" data-perigo data-confirmando={confirmando || undefined}
          onClick={() => { if (confirmando) { onDescartar(); onFechar(); } else setConfirmando(true); }}>
          <Trash2 aria-hidden="true" />{confirmando ? "Clique de novo para descartar" : "Descartar"}
        </button>
      </div>
    </div>,
    document.body,
  );
}
