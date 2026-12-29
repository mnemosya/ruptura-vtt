"use client";

import { useEdicaoSaldo } from "@/features/inventario/useEdicaoSaldo";
import { estiloCategoria as estiloGrupo } from "@/styles/itemCategoryColors";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";
import { PropriedadeDoItem } from "./EquipamentoHud";

/**
 * MERCADO — a opção "Catálogo" do protótipo
 * (`inventario equip magia/src/Market.tsx`), na linguagem da Forja.
 * Categorias à esquerda, cartões no meio, ficha do produto à direita.
 *
 * Só apresentação: recebe os produtos já resolvidos (`ProdutoHud`) e a
 * compra sai por `onComprar`. Quem lê o catálogo publicado e chama
 * `comprarItem` é o `InventarioPanel`; a galeria alimenta com dados de
 * exemplo. A compra comum vai para a mochila; a ARS usa a região escolhida.
 *
 * Cor de categoria: paleta compartilhada com Inventário e Equipamentos.
 */

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ARS_CONTENT_ID, ARS_REGIOES, type ArsRegiao } from "@/lib/character/escalpos";
import { useDicaPortal } from "@/features/vtt/painel/ui/DicaPortal";
import { RARIDADE_ITEM_LABELS } from "@/lib/contentSchema/itemLabels";
import { oxanium } from "@/styles/oxanium";
import "./hud-base.css";
import "./mercado-layout.css";

const AMB = "#ff8a1f", CASCO = "#081925", PERIGO = "#ff5f74", OK = "#22d3aa";
const RAR: Record<string, string> = { muito_comum: "#7f95b3", comum: "#7f95b3", incomum: OK, raro: "#8b5cf6", muito_raro: "#8b5cf6" };
const chaveRaridade = (valor?: string | null) => valor?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[\s-]+/g, "_") ?? "";
const corRaridade = (r?: string | null) => RAR[chaveRaridade(r)] ?? "#7f95b3";
const fmt = (n: number) => n.toLocaleString("pt-BR");

import { X, Search, PanelLeftClose, PanelLeftOpen, ChevronDown, ChevronRight, ChevronLeft, SlidersHorizontal, Heart, Star, ArrowDownUp, Check } from "lucide-react";

export interface ProdutoHud {
  /** Complementos aparecem na ficha de seus escalpos base. */
  parentSlugs?: string[];
  slug: string;
  nome: string;
  categoria: string;
  regioes?: string[];
  categoriaRotulo: string;
  /** Vertente da categoria — escolhe a cor (`--rv-vertente-cor`). */
  vertente: string;
  preco: number;
  espacos: number;
  espacosTexto?: string | null;
  raridade?: string | null;
  descricao?: ReactNode;
  destaque?: { rotulo: string; valor: string; sufixo?: string | null } | null;
  propriedades?: string[];
  descricoesPropriedades?: Record<string, string | null>;
  linhas?: { rotulo: string; valor: string }[];
  pa?: number | null;
  municao?: number | null;
  cargas?: number | null;
  /** Traço próprio do ícone; ausente = o da categoria. */
  glifo?: string;
  /**
   * Grupo de topo da lista lateral (ex.: "Armaduras e escudos", que junta
   * duas categorias). Ausente = a própria categoria.
   */
  grupo?: { id: string; nome: string; glifo?: string };
  /** Subcategoria dentro do grupo (ex.: "Armas de fogo"). Null = nenhuma. */
  sub?: string | null;
  /** Posição da subcategoria na lista lateral; sem ela, a ordem de chegada. */
  subOrdem?: number;
  /**
   * Etiqueta de tipo no cartão e subtítulo na ficha (ex.: "Flecha" numa
   * munição chamada só "Explosiva"). Ausente = o que estiver entre
   * parênteses no nome.
   */
  tipo?: string | null;
}

export interface PropsMercadoHud {
  produtos: ProdutoHud[];
  produtoInicial?: string;
  saldo: number | null;
  /** Edita o saldo no cabeçalho, como na carteira do inventário. Ausente = só leitura. */
  onDefinirSaldo?: (texto: string) => string | null;
  /** Espaços ocupados agora e capacidade — avisa antes de estourar a mochila. */
  usados: number;
  capacidade: number;
  onComprar: (slug: string, quantidade: number, precoUnitario: number, regiaoArs?: ArsRegiao) => void | Promise<boolean>;
  comprador?: { id: string; opcoes: { id: string; nome: string }[]; onChange: (id: string) => void };
  erroCompra?: string | null;
  arsRegioesInstaladas?: ArsRegiao[];
  onFechar?: () => void;
  wishlist?: string[];
  onAlternarWishlist?: (slug: string) => void;
  /** Escolha de Projeto (Artífice): no lugar da compra, adiciona o Projeto do item. */
  projeto?: ModoProjeto;
}

export interface ModoProjeto {
  /** Linha sobre o título (ex.: "projeto inicial · 2 de 2"). */
  tag: string;
  /** No lugar de mochila e aretz. */
  contagem: { rotulo: string; valor: string };
  ja: (slug: string) => boolean;
  /** Linhas extras na ficha do item (CD, Progresso). */
  linhas: (p: ProdutoHud) => { rotulo: string; valor: string }[];
  materiais: (p: ProdutoHud) => number;
  apos: (p: ProdutoHud) => string;
  onAdicionar: (slug: string) => void;
}

const Tag = ({ children, style, className = "" }: { children: ReactNode; style?: React.CSSProperties; className?: string }) =>
  <span className={`hx-tag ${className}`} style={style}>{children}</span>;
const Aretz = () => <span className="hx-amb">Ⱥ</span>;

function SaldoDoMercado({ valor, onDefinir }: { valor: number | null; onDefinir?: (texto: string) => string | null }) {
  const { editavel, abrir, campo, aviso } = useEdicaoSaldo(valor, onDefinir);
  return (
    <div className="hm-saldo" data-editavel={editavel || undefined} onClick={abrir}>
      <Tag style={{ color: AMB, opacity: .7 }}>aretz</Tag>
      <div className="hx-display" style={{ fontSize: 22, fontWeight: 900 }}>
        <Aretz />{" "}
        {campo ? <input className="hm-saldo-campo" {...campo} />
          : editavel ? <button type="button" className="hm-saldo-valor" aria-label={`Saldo: ${fmt(valor!)} aretz. Editar`}>{fmt(valor!)}</button>
          : valor === null ? "—" : fmt(valor)}
      </div>
      {aviso && <span className="hm-saldo-aviso" role="alert">{aviso}</span>}
    </div>
  );
}
const Espacos = ({ n, carga = false }: { n: number; carga?: boolean }) => {
  const rotulo = carga ? "Carga: levada à mão ou à parte" : `Ocupa ${n} espaço${n === 1 ? "" : "s"} no inventário`;
  const { alvo, dica } = useDicaPortal(rotulo, { lado: "abaixo" });
  return <>
    <span {...alvo} role="img" aria-label={rotulo} style={{ display: "flex", gap: 2 }}>
      {carga ? <span className="hm-card-carga" aria-hidden="true">Carga</span> : Array.from({ length: Math.max(n, 0) }, (_, i) => <span key={i} aria-hidden="true" style={{ width: 10, height: 8, background: "var(--k)" }} />)}
    </span>
    {dica}
  </>;
};
const Stat = ({ k, v }: { k: string; v: ReactNode }) => (
  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid rgba(0,212,255,.08)" }}>
    <Tag className="hx-dim">{k}</Tag><span style={{ fontSize: 15, fontWeight: 600, textAlign: "right" }}>{v}</span>
  </div>
);
/** "AS-10 Overdrive (Pistola pesada)" → título e tipo. Sem parênteses, o tipo é null. */
const separarTipo = (nome: string): { titulo: string; tipo: string | null } => {
  if (/^RPI Forjado\s*\(Nível\s+\d+\)\s*$/i.test(nome)) return { titulo: nome, tipo: null };
  const m = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(nome);
  return m ? { titulo: m[1], tipo: m[2] } : { titulo: nome, tipo: null };
};
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function SeletorMercado({ rotulo, valor, opcoes, onChange, selecionados, onAlternar, className = "", desabilitado = false, icone, ativo = false }: {
  rotulo: string;
  valor: string;
  opcoes: { id: string; rotulo: string }[];
  onChange?: (valor: string) => void;
  selecionados?: string[];
  onAlternar?: (valor: string) => void;
  className?: string;
  desabilitado?: boolean;
  icone?: ReactNode;
  ativo?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const atual = selecionados?.length
    ? opcoes.filter(opcao => selecionados.includes(opcao.id)).map(opcao => opcao.rotulo).join(", ")
    : opcoes.find(opcao => opcao.id === valor)?.rotulo ?? opcoes[0]?.rotulo ?? "Escolher";
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("pointerdown", fora);
    const foco = requestAnimationFrame(() => menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true }));
    return () => { document.removeEventListener("pointerdown", fora); cancelAnimationFrame(foco); };
  }, [aberto]);
  const aoTeclar = (e: React.KeyboardEvent) => {
    if (!aberto) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setAberto(false); gatilho.current?.focus({ preventScroll: true }); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const botoes = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    if (!botoes.length) return;
    const indice = botoes.indexOf(document.activeElement as HTMLButtonElement);
    const proximo = e.key === "Home" ? 0 : e.key === "End" ? botoes.length - 1 : e.key === "ArrowDown" ? (indice + 1) % botoes.length : (indice - 1 + botoes.length) % botoes.length;
    botoes[proximo]?.focus({ preventScroll: true });
  };
  return <div ref={raiz} className={`hm-seletor ${icone ? "hm-seletor--icone" : ""} ${className}`} data-mercado-menu-aberto={aberto || undefined} onKeyDown={aoTeclar} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setAberto(false); }}>
    {!icone && <span className="hm-seletor-rotulo">{rotulo}</span>}
    <button ref={gatilho} type="button" className="hm-seletor-gatilho" data-ativo={ativo || undefined} aria-label={`${rotulo}: ${atual}`} title={`${rotulo}: ${atual}`} aria-haspopup="menu" aria-controls={menuId} aria-expanded={aberto} disabled={desabilitado} onClick={() => setAberto(v => !v)}>{icone ?? <><span>{atual}</span><ChevronDown size={15} aria-hidden="true" /></>}</button>
    {aberto && <div ref={menu} id={menuId} className="rv-menu-contextual hm-seletor-menu" role="menu" aria-label={rotulo}>
      {opcoes.map(opcao => {
        const marcado = selecionados ? (opcao.id === "" ? selecionados.length === 0 : selecionados.includes(opcao.id)) : opcao.id === valor;
        return <button key={opcao.id} type="button" className="rv-menu-item" role={selecionados ? "menuitemcheckbox" : "menuitemradio"} aria-checked={marcado} onClick={() => {
          if (selecionados) onAlternar?.(opcao.id);
          else { onChange?.(opcao.id); setAberto(false); gatilho.current?.focus({ preventScroll: true }); }
        }}><span>{opcao.rotulo}</span>{selecionados && marcado && <Check size={14} aria-hidden="true" />}</button>;
      })}
    </div>}
  </div>;
}


export function MercadoHud({ produtos, produtoInicial, saldo, onDefinirSaldo, usados, capacidade, onComprar, comprador, erroCompra, arsRegioesInstaladas = [], onFechar, wishlist = [], onAlternarWishlist, projeto }: PropsMercadoHud) {
  const [wishlistAberta, setWishlistAberta] = useState(false);
  const dicaWishlist = useDicaPortal(wishlistAberta ? "Voltar ao mercado" : "Wishlist", { lado: "abaixo" });
  const dicaEsconderCategorias = useDicaPortal("Esconder categorias", { lado: "abaixo" });
  const dicaMostrarCategorias = useDicaPortal("Mostrar categorias", { lado: "abaixo" });
  const [wishlistLocal, setWishlistLocal] = useState<string[]>([]);
  const desejos = onAlternarWishlist ? wishlist : wishlistLocal;
  const alternarDesejo = (slug: string) => {
    if (onAlternarWishlist) onAlternarWishlist(slug);
    else setWishlistLocal(lista => lista.includes(slug) ? lista.filter(s => s !== slug) : [...lista, slug]);
  };
  const coracao = (slug: string, classe: string) => projeto ? null : <button type="button" className={`hm-coracao ${classe}`} aria-label={`${desejos.includes(slug) ? "Remover da" : "Adicionar à"} wishlist: ${produtos.find(p => p.slug === slug)?.nome ?? slug}`} aria-pressed={desejos.includes(slug)} data-tooltip={desejos.includes(slug) ? "Remover da wishlist" : "Adicionar à wishlist"} onClick={() => alternarDesejo(slug)}><Heart size={18} fill={desejos.includes(slug) ? "currentColor" : "none"} aria-hidden="true" /></button>;
  const raiz = useRef<HTMLDivElement>(null);
  const botaoCategorias = useRef<HTMLButtonElement>(null);
  const tituloDetalhe = useRef<HTMLHeadingElement>(null);
  const ultimoCartao = useRef<HTMLButtonElement | null>(null);
  const navId = useId();
  const [layout, setLayout] = useState<"amplo" | "medio" | "compacto">("amplo");
  const [categoriasAbertas, setCategoriasAbertas] = useState(false);
  const [categoriasOcultas, setCategoriasOcultas] = useState(false);
  const categoriasVisiveis = layout === "amplo" ? !categoriasOcultas : categoriasAbertas;
  const [detalheAberto, setDetalheAberto] = useState(!!produtoInicial);
  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const largura = entry.contentRect.width;
      setLayout(largura < 720 ? "compacto" : largura < 1120 ? "medio" : "amplo");
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (layout === "compacto" && detalheAberto) tituloDetalhe.current?.focus();
  }, [layout, detalheAberto]);
  useEffect(() => {
    if (categoriasAbertas && layout !== "amplo") raiz.current?.querySelector<HTMLButtonElement>(".hm-categorias button")?.focus();
  }, [categoriasAbertas, layout]);
  const fecharCategorias = () => {
    if (layout === "amplo") setCategoriasOcultas(true);
    else setCategoriasAbertas(false);
    requestAnimationFrame(() => botaoCategorias.current?.focus());
  };
  const voltarCatalogo = () => {
    setDetalheAberto(false);
    requestAnimationFrame(() => ultimoCartao.current?.focus());
  };
  const grupoDe = (p: ProdutoHud) => p.grupo?.id ?? p.categoria;
  const bases = useMemo(() => produtos.filter(p => !p.parentSlugs?.length), [produtos]);
  const categorias = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; vertente: string; n: number; subs: Map<string, number> }>();
    const ordem = new Map<string, number>();
    for (const p of bases) {
      const id = grupoDe(p);
      const c = m.get(id) ?? {
        id, nome: p.grupo?.nome ?? p.categoriaRotulo, vertente: p.vertente, n: 0,
        subs: new Map<string, number>(),
      };
      c.n++;
      if (p.sub) {
        c.subs.set(p.sub, (c.subs.get(p.sub) ?? 0) + 1);
        if (p.subOrdem != null) ordem.set(p.sub, p.subOrdem);
      }
      m.set(id, c);
    }
    for (const c of m.values()) {
      c.subs = new Map([...c.subs.entries()].sort(([a], [b]) => (ordem.get(a) ?? 50) - (ordem.get(b) ?? 50)));
    }
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [bases]);
  const [catAberta, setCat] = useState<string | null>(null);
  const [subAberta, setSub] = useState<string | null>(null);
  const [q, setQ] = useState("");
  /* A busca vale para o mercado inteiro: enquanto há texto, a categoria aberta
     não filtra. Limpar o campo volta para ela. */
  const termo = sem(q.trim());
  const cat = termo ? null : catAberta;
  const sub = termo ? null : subAberta;
  const buscaId = useId();
  const campoBusca = useRef<HTMLInputElement>(null);
  const [raridadesSelecionadas, setRaridadesSelecionadas] = useState<string[]>([]);
  const [ordenacao, setOrdenacao] = useState<"categorias" | "menor_preco" | "maior_preco" | "nome">("categorias");
  const [selSlug, setSel] = useState<string | null>(produtoInicial ?? null);
  const [complementoSlug, setComplemento] = useState<string | null>(null);
  const [n, setN] = useState(1);
  const [regiaoArs, setRegiaoArs] = useState<ArsRegiao | "">("");
  const [feito, setFeito] = useState(false);
  const [comprando, setComprando] = useState(false);
  const [negociacao, setNegociacao] = useState(false);
  const [modoPreco, setModoPreco] = useState<"preco" | "desconto">("preco");
  const [rascunhoPreco, setRascunhoPreco] = useState("");
  const [precoCombinado, setPrecoCombinado] = useState<{ slug: string; valor: number } | null>(null);
  const ajusteRef = useRef<HTMLButtonElement>(null);
  const campoPrecoRef = useRef<HTMLInputElement>(null);
  const raridades = Object.entries(RARIDADE_ITEM_LABELS);
  const lista = useMemo(
    () => (wishlistAberta ? produtos.filter(p => desejos.includes(p.slug)) : bases).filter((p) =>
      (!cat || grupoDe(p) === cat) && (!sub || p.sub === sub) &&
      (raridadesSelecionadas.length === 0 || raridadesSelecionadas.includes(chaveRaridade(p.raridade))) &&
      (sem(p.nome).includes(termo) || produtos.some(c => c.parentSlugs?.includes(p.slug) && sem(c.nome).includes(termo)))),
    [bases, produtos, cat, sub, termo, raridadesSelecionadas, wishlistAberta, desejos],
  );
  const porNome = (a: ProdutoHud, b: ProdutoHud) => a.nome.localeCompare(b.nome, "pt-BR");
  const ordenarProdutos = (xs: ProdutoHud[]) => xs.sort((a, b) =>
    ordenacao === "menor_preco" ? a.preco - b.preco || porNome(a, b) :
    ordenacao === "maior_preco" ? b.preco - a.preco || porNome(a, b) : porNome(a, b));
  const selecionado = lista.find((p) => p.slug === selSlug);
  const primeiroProduto = ordenacao === "categorias" ? lista[0] : ordenarProdutos([...lista])[0];
  const sel = selecionado ?? (produtoInicial && selSlug === produtoInicial ? null : primeiroProduto ?? null);
  const complementos = produtos.filter(p => sel && p.parentSlugs?.includes(sel.slug));
  const alvo = complementos.find(p => p.slug === complementoSlug) ?? sel;
  const compraArs = alvo?.slug === ARS_CONTENT_ID;
  const familiaEscalpo = sel?.grupo?.id === "escalpos" && sel.categoria !== "modulo_escalpo" && sel.categoria !== "veneno";
  const escolherComplemento = (slug: string | null) => { setComplemento(slug); setN(1); setFeito(false); };
  /* Com um grupo aberto que tem subcategorias, as seções são as
     subcategorias (na ordem da lista lateral); senão, uma por grupo. */
  const aberto = categorias.find((c) => c.id === cat);
  const grupos = ordenacao !== "categorias"
    ? [{ c: { id: "resultados", nome: wishlistAberta ? "Wishlist" : "Resultados", vertente: "", n: lista.length, subs: new Map<string, number>() }, xs: ordenarProdutos([...lista]) }].filter(g => g.xs.length)
    : !wishlistAberta && aberto && aberto.subs.size > 0
    ? [...aberto.subs.keys()].filter((s) => !sub || s === sub)
        .map((s) => ({ c: { ...aberto, id: `${aberto.id}/${s}`, nome: s }, xs: ordenarProdutos(lista.filter((p) => p.sub === s)) }))
        .concat([{ c: { ...aberto, id: `${aberto.id}/-`, nome: `Outros ${aberto.nome.toLocaleLowerCase("pt-BR")}` }, xs: sub ? [] : ordenarProdutos(lista.filter((p) => !p.sub)) }])
        .filter((g) => g.xs.length)
    : (wishlistAberta ? [{ id: "wishlist", nome: "Wishlist", vertente: "", n: lista.length, subs: new Map<string, number>() }] : categorias.filter((c) => !cat || c.id === cat))
        .map((c) => ({ c, xs: ordenarProdutos(lista.filter((p) => wishlistAberta || grupoDe(p) === c.id)) }))
        .filter((g) => g.xs.length);
  const abrirGrupo = (id: string | null) => { setQ(""); setCat(id); setSub(null); setSel(null); setComplemento(null); setFeito(false); setN(1); };

  const precoUnitario = alvo ? (precoCombinado?.slug === alvo.slug ? precoCombinado.valor : alvo.preco) : 0;
  const valorRascunho = Number(rascunhoPreco.replace(",", "."));
  const rascunhoValido = rascunhoPreco.trim() !== "" && Number.isFinite(valorRascunho) && valorRascunho >= 0 && (modoPreco !== "desconto" || valorRascunho <= 100);
  const precoPrevisto = rascunhoValido ? Math.round(modoPreco === "desconto" ? (alvo?.preco ?? 0) * (1 - valorRascunho / 100) : valorRascunho) : null;
  useEffect(() => { setNegociacao(false); setPrecoCombinado(null); }, [alvo?.slug]);
  useEffect(() => { setRegiaoArs(""); setN(1); }, [alvo?.slug]);
  useEffect(() => { if (negociacao) campoPrecoRef.current?.focus(); }, [negociacao, modoPreco]);
  const fecharNegociacao = () => { setNegociacao(false); requestAnimationFrame(() => ajusteRef.current?.focus()); };
  const custo = precoUnitario * n;
  const cabe = !!alvo && usados + alvo.espacos * n <= capacidade;
  const comprar = async () => {
    if (!alvo || saldo === null || comprando) return;
    if (compraArs && (n !== 1 || !regiaoArs || arsRegioesInstaladas.includes(regiaoArs))) return;
    if (custo > saldo) return;
    setComprando(true);
    let resultado: void | boolean;
    try { resultado = await onComprar(alvo.slug, n, precoUnitario, compraArs ? regiaoArs as ArsRegiao : undefined); }
    finally { setComprando(false); }
    if (resultado === false) return;
    setPrecoCombinado(null);
    setFeito(true); setTimeout(() => setFeito(false), 1200); setN(1);
  };

  return (
    <div ref={raiz} className={`hx hm-mercado ${oxanium.variable}`} data-detalhe={detalheAberto || undefined} data-categorias={categoriasAbertas || undefined} data-categorias-ocultas={categoriasOcultas || undefined} style={{ position: "relative", display: "flex", flexDirection: "column", height: "100%", overflow: "hidden", border: "1px solid rgba(255,138,31,.4)", boxShadow: "0 0 0 6px var(--hx-abismo), 0 0 0 7px rgba(255,138,31,.13), 0 60px 120px #000" }}
      onKeyDown={(e) => { if (e.key === "Escape" && onFechar) { e.stopPropagation(); onFechar(); } }}>
      <span style={{ position: "absolute", left: 0, right: 0, top: 0, height: 2, background: AMB, boxShadow: `0 0 14px ${AMB}` }} />
      <header className="hm-cabecalho">
        <div className="hm-identidade">
          <Tag style={{ color: AMB, opacity: .8 }}>// {projeto?.tag ?? "lista de mercadorias"}</Tag>
          <h2 className="hx-display hm-titulo">Mercado noturno<span className="hx-amb">.</span></h2>
        </div>
        <div className="hm-carteira">{projeto ? <div style={{ textAlign: "right" }}><Tag className="hx-dim">{projeto.contagem.rotulo}</Tag><div className="hx-display" style={{ fontSize: 18, fontWeight: 700 }}>{projeto.contagem.valor}</div></div> : <>
          <div style={{ textAlign: "right" }}><Tag className="hx-dim">mochila</Tag><div className="hx-display" style={{ fontSize: 18, fontWeight: 700 }}>{saldo === null ? "—" : usados}<span className="hx-dim">/{saldo === null ? "—" : capacidade}</span></div></div>
          <SaldoDoMercado valor={saldo} onDefinir={onDefinirSaldo} />
        </>}</div>
        <div className="hm-cab-acoes">{!projeto && <><button {...dicaWishlist.alvo} type="button" className="hx-fechar-quad hm-wishlist-acesso" aria-label={wishlistAberta ? "Voltar ao mercado" : `Abrir wishlist (${desejos.length})`} aria-pressed={wishlistAberta} onClick={() => { setWishlistAberta(!wishlistAberta); abrirGrupo(null); setDetalheAberto(false); }}><Heart size={18} fill={wishlistAberta ? "currentColor" : "none"} aria-hidden="true" /></button>{dicaWishlist.dica}</>}
        {onFechar && <button type="button" aria-label="Fechar mercado" className="hx-fechar-quad hm-fechar" onClick={onFechar}><X size={16} aria-hidden="true" /></button>}
        </div>
      </header>

      <div className="hm-corpo">
        {layout !== "amplo" && categoriasAbertas && <button type="button" className="hm-filtro-fundo" aria-label="Fechar categorias" onClick={fecharCategorias} />}
        <nav id={navId} className="hm-categorias" aria-label={comprador ? "Comprador e categorias" : "Categorias"} inert={!categoriasVisiveis}>
          {comprador && <SeletorMercado className="hm-comprador" rotulo="Comprador" valor={comprador.id} opcoes={[{ id: "", rotulo: "Escolher personagem" }, ...comprador.opcoes.map(p => ({ id: p.id, rotulo: p.nome }))]} onChange={comprador.onChange} desabilitado={comprando} />}
          <div className="hm-categorias-cab"><Tag className="hx-amb">Categorias</Tag><button {...dicaEsconderCategorias.alvo} type="button" className="hm-recolher" aria-label="Esconder painel de categorias" onClick={fecharCategorias}><PanelLeftClose size={18} aria-hidden="true" /></button>{dicaEsconderCategorias.dica}</div>
          <button type="button" onClick={() => { abrirGrupo(null); if (layout !== "amplo") fecharCategorias(); }} className="hx-cat-linha" data-ativo={!cat || undefined} style={{ marginBottom: 8 }}>
            <span className="hx-display" style={{ flex: 1, fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".14em" }}>Tudo</span><Tag className="hx-dim">{bases.length}</Tag>
          </button>
          {categorias.map((c) => {
            const on = cat === c.id;
            const temSubs = c.subs.size > 0;
            return (
              <div key={c.id}>
                <button type="button" onClick={() => { abrirGrupo(on ? null : c.id); if (!temSubs && layout !== "amplo") fecharCategorias(); }} className="hx-cat-linha"
                  data-ativo={on || undefined} data-vertente={c.vertente} style={estiloGrupo(c.nome, c.vertente)} aria-expanded={temSubs ? on : undefined}>
                  <span className="hx-cat-fio" />
                  <span className="hx-cat-ico"><ItemCategoryIcon category={c.nome} size={18} /></span>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 600, lineHeight: 1.2, textTransform: "uppercase" }}>{c.nome}</span>
                  <Tag className="hx-dim" style={{ opacity: .7 }}>{c.n}</Tag>
                  {temSubs && (on ? <ChevronDown size={12} aria-hidden="true" style={{ opacity: .6 }} /> : <ChevronRight size={12} aria-hidden="true" style={{ opacity: .6 }} />)}
                </button>
                {on && temSubs && (
                  <div className="hx-subs" data-vertente={c.vertente} style={estiloGrupo(c.nome, c.vertente)}>
                    <button type="button" className="hx-sub-linha" data-ativo={!sub || undefined} onClick={() => { setSub(null); if (layout !== "amplo") fecharCategorias(); }}>Todos de {c.nome}</button>
                    {[...c.subs.entries()].map(([nome, qtd]) => (
                      <button key={nome} type="button" className="hx-sub-linha" data-ativo={sub === nome || undefined}
                        onClick={() => { setSub(sub === nome ? null : nome); setSel(null); escolherComplemento(null); if (layout !== "amplo") fecharCategorias(); }}>
                        <span className="hx-sub-ponto" />
                        <span style={{ flex: 1 }}>{nome}</span>
                        <Tag className="hx-dim" style={{ opacity: .6 }}>{qtd}</Tag>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="hm-catalogo" inert={(layout === "compacto" && detalheAberto) || (layout !== "amplo" && categoriasAbertas)}>
          <div className="hm-ferramentas">
            <button {...dicaMostrarCategorias.alvo} ref={botaoCategorias} type="button" className="hm-filtro" hidden={categoriasVisiveis} aria-label="Mostrar categorias" aria-expanded={categoriasVisiveis} aria-controls={navId} onClick={() => { if (layout === "amplo") setCategoriasOcultas(false); else setCategoriasAbertas(true); }}>
              {categoriasVisiveis ? <PanelLeftClose size={20} aria-hidden="true" /> : <PanelLeftOpen size={20} aria-hidden="true" />}
            </button>
            {dicaMostrarCategorias.dica}
            <div className="hx-busca">
              <label htmlFor={buscaId}><Search size={16} aria-hidden="true" /></label>
              <input id={buscaId} ref={campoBusca} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar mercadoria…" aria-label="Buscar mercadoria" />
              {q && <button type="button" className="hm-limpar-busca" aria-label="Limpar busca" onClick={() => { setQ(""); campoBusca.current?.focus(); }}><X size={16} aria-hidden="true" /></button>}
            </div>
            <SeletorMercado rotulo="Raridade" valor="" selecionados={raridadesSelecionadas} onAlternar={id => setRaridadesSelecionadas(atuais => id === "" ? [] : atuais.includes(id) ? atuais.filter(r => r !== id) : [...atuais, id])} icone={<Star size={18} aria-hidden="true" />} ativo={raridadesSelecionadas.length > 0} opcoes={[{ id: "", rotulo: "Todas as raridades" }, ...raridades.map(([id, rotulo]) => ({ id, rotulo }))]} />
            <SeletorMercado rotulo="Ordenar por" valor={ordenacao} icone={<ArrowDownUp size={18} aria-hidden="true" />} ativo={ordenacao !== "categorias"} opcoes={[{ id: "categorias", rotulo: "Categorias" }, { id: "menor_preco", rotulo: "Mais barato" }, { id: "maior_preco", rotulo: "Mais caro" }, { id: "nome", rotulo: "Ordem alfabética" }]} onChange={valor => setOrdenacao(valor as typeof ordenacao)} />
          </div>
          <div className="hm-lista">
            {grupos.map(({ c, xs }) => (
              <section key={c.id} data-vertente={c.vertente} style={wishlistAberta || ordenacao !== "categorias" ? { ["--k" as string]: AMB } : estiloGrupo(xs[0].grupo?.nome ?? xs[0].categoriaRotulo, c.vertente)}>
                <div className="hm-secao-titulo" style={{ color: "var(--k)" }}>
                  {wishlistAberta ? <Heart size={16} aria-hidden="true" /> : ordenacao !== "categorias" ? <SlidersHorizontal size={16} aria-hidden="true" /> : <ItemCategoryIcon category={["Flechas e virotes", "Células de energia"].includes(c.nome) ? c.nome : xs[0].grupo?.nome ?? xs[0].categoriaRotulo} itemType={c.nome} size={16} />}
                  <span className="hx-display" style={{ fontSize: 14, fontWeight: 900, textTransform: "uppercase", letterSpacing: ".18em" }}>{c.nome}</span>
                  <Tag className="hx-dim" style={{ opacity: .6 }}>{xs.length}</Tag>
                  <span style={{ height: 1, flex: 1, background: "linear-gradient(90deg, color-mix(in srgb, var(--k) 27%, transparent), transparent)" }} />
                </div>
                <div className="hm-grade">
                  {xs.map((p) => {
                    const on = p.slug === sel?.slug, pobre = !projeto && saldo !== null && p.preco > saldo, ja = !!projeto?.ja(p.slug);
                    const filhos = produtos.filter(c => c.parentSlugs?.includes(p.slug));
                    const rotulo = filhos.every(c => c.categoria === "veneno") ? "veneno" : "módulo";
                    return (
                      <div key={p.slug} className="hm-cartao" data-vertente={wishlistAberta || ordenacao !== "categorias" ? p.vertente : undefined} style={wishlistAberta || ordenacao !== "categorias" ? estiloGrupo(p.grupo?.nome ?? p.categoriaRotulo, p.vertente) : undefined} data-complementos={filhos.length > 0 || undefined}><button type="button" onClick={(e) => { ultimoCartao.current = e.currentTarget; setSel(p.slug); escolherComplemento(null); setDetalheAberto(true); }} className="hx-produto" data-ativo={on || undefined} aria-pressed={on}>
                        <span className="hx-produto-arte">
                          <span className="hx-produto-trama" />
                          <span className="hm-card-espacos-arte"><Espacos n={p.espacos} carga={p.espacosTexto?.trim().toLowerCase() === "carga"} /></span>
                          <ItemCategoryIcon category={p.categoria} group={p.grupo?.nome} weaponName={p.nome} itemType={p.tipo} armorRegions={p.regioes} size={52} color="var(--k)" strokeWidth={1.1} style={{ opacity: .85, filter: "drop-shadow(0 0 10px color-mix(in srgb, var(--k) 50%, transparent))" }} />
                          <span style={{ position: "absolute", right: 0, top: 0, width: 0, height: 0, borderLeft: "14px solid transparent", borderTop: `14px solid ${corRaridade(p.raridade)}` }} />
                          {/* O tipo vai no pé da arte, logo acima do nome: no rodapé ele quebrava o cartão. */}
                          {(p.tipo ?? separarTipo(p.nome).tipo) && (
                            <Tag className="hx-dim" style={{ position: "absolute", left: 12, right: 12, bottom: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", opacity: .8 }}>{p.tipo ?? separarTipo(p.nome).tipo}</Tag>
                          )}
                        </span>
                        <span className="hx-produto-fio" />
                        <span className="hm-card-info">
                          <span className="hx-display hm-card-nome">{separarTipo(p.nome).titulo}</span>
                          {ja ? <span className="hm-card-preco"><Tag className="hx-dim">já é projeto</Tag></span> : <span className="hm-card-preco hx-display" style={{ color: pobre ? "var(--hx-dim)" : undefined, }}><Aretz /> <span style={{ textDecoration: pobre ? "line-through" : undefined }}>{fmt(p.preco)}</span></span>}
                          {filhos.length > 0 && <span className="hm-card-espacos"><span className="hm-card-complementos">{filhos.length} {rotulo}{filhos.length !== 1 ? "s" : ""}</span></span>}
                        </span>
                      </button>{coracao(p.slug, "hm-coracao-card")}</div>
                    );
                  })}
                </div>
              </section>
            ))}
            {!lista.length && <div style={{ padding: "80px 0", textAlign: "center" }}><Tag className="hx-dim">{wishlistAberta ? "Wishlist vazia" : "nenhuma mercadoria encontrada"}</Tag></div>}
          </div>
        </div>

        {sel ? (
          <aside className="hm-detalhe" data-escalpo={familiaEscalpo || undefined} data-vertente={sel.vertente} style={estiloGrupo(sel.grupo?.nome ?? sel.categoriaRotulo, sel.vertente)} inert={(layout === "compacto" && !detalheAberto) || (layout !== "amplo" && categoriasAbertas)} aria-label="Detalhes do produto">
            <button type="button" className="hm-voltar" onClick={voltarCatalogo}><ChevronLeft size={16} aria-hidden="true" />Voltar ao catálogo</button>
            <div key={sel.slug} className="hm-leitura">
              {/* Cabeçalho no fluxo: cresce com o título em vez de subir por
                  cima da categoria. O título vai até perto do ícone, e o tipo
                  entre parênteses ("AS-10 Overdrive (Pistola pesada)") vira
                  subtítulo. */}
              <div className="hm-produto-cab" style={{ background: `radial-gradient(ellipse at 70% 50%, color-mix(in srgb, var(--k) 35%, ${CASCO}) 0%, ${CASCO} 70%)` }}>
                <span style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(135deg, color-mix(in srgb, var(--k) 12%, transparent) 0 1px, transparent 1px 7px)" }} />
                <span className="hm-produto-glifo"><ItemCategoryIcon category={sel.categoria} group={sel.grupo?.nome} weaponName={sel.nome} itemType={sel.tipo} armorRegions={sel.regioes} size={140} color="var(--k)" strokeWidth={.9} style={{ filter: "drop-shadow(0 0 24px var(--k))" }} /></span>
                {coracao(sel.slug, "hm-coracao-detalhe")}
                <div className="hm-produto-tags">
                  <Tag style={{ color: "var(--k)" }}>{sel.categoriaRotulo}</Tag>
                  {sel.raridade && <><span style={{ width: 4, height: 4, transform: "rotate(45deg)", background: corRaridade(sel.raridade) }} /><Tag style={{ color: corRaridade(sel.raridade) }}>{sel.raridade}</Tag></>}
                </div>
                {(() => {
                  const separado = separarTipo(sel.nome);
                  const titulo = separado.titulo, tipo = sel.tipo ?? separado.tipo;
                  return (
                    <div className="hm-produto-identidade">
                      <h3 ref={tituloDetalhe} tabIndex={-1} className="hx-display hm-produto-nome">{titulo}</h3>
                      {tipo && <Tag style={{ display: "block", marginTop: 6, color: "var(--hx-ice)", opacity: .7 }}>{tipo}</Tag>}
                    </div>
                  );
                })()}
              </div>
              <div className="hm-descricao">
                {sel.descricao && <div style={{ fontSize: 15, lineHeight: 1.35, color: "var(--hx-texto)" }}>{sel.descricao}</div>}
                {sel.destaque && (
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
                    <span className="hx-display" style={{ fontSize: 40, fontWeight: 900, lineHeight: .85, color: "var(--k)" }}>{sel.destaque.valor}</span>
                    <div style={{ paddingBottom: 2, lineHeight: 1.2 }}><Tag className="hx-dim">{sel.destaque.rotulo}</Tag><div style={{ fontSize: 14, color: "var(--hx-texto)" }}>{sel.destaque.sufixo}</div></div>
                  </div>
                )}
                <div>
                  <Stat k="Espaços / item" v={sel.espacosTexto || sel.espacos} />
                  {sel.pa != null && <Stat k="Custo" v={`${sel.pa} PA`} />}
                  {sel.municao != null && !sel.linhas?.some(l => l.rotulo === "Munição") && <Stat k="Munição" v={sel.municao} />}
                  {sel.cargas != null && <Stat k="Cargas" v={sel.cargas} />}
                  {sel.linhas?.map((l) => <Stat key={l.rotulo} k={l.rotulo} v={l.valor} />)}
                  {projeto?.linhas(sel).map((l) => <Stat key={l.rotulo} k={l.rotulo} v={l.valor} />)}
                </div>
                {sel.propriedades && sel.propriedades.length > 0 && (
                  <div className="hx-props" style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16, padding: "8px 0", borderBottom: "1px solid rgba(0,212,255,.08)" }}>
                    <Tag className="hx-dim" style={{ fontSize: 10, flex: "none" }}>propriedades</Tag>
                    <div className="hx-props-lista" style={{ justifyContent: "flex-end", textAlign: "right" }}>
                      {sel.propriedades.map(nome => <PropriedadeDoItem key={nome} nome={nome} descricao={sel.descricoesPropriedades?.[nome] ?? null} cor="var(--k)" />)}
                    </div>
                  </div>
                )}
                {familiaEscalpo && complementos.length > 0 && <button type="button" className="hm-escalpo-base" aria-pressed={alvo === sel} onClick={() => escolherComplemento(null)}>
                  <span className="hm-base-identidade"><strong>{sel.sub === "Identidade" ? "Item de identidade" : "Escalpo base"}</strong><span>{alvo === sel ? "Selecionado para compra" : "Selecionar para compra"}</span></span>
                  <strong className="hm-base-preco">Ⱥ {fmt(sel.preco)}</strong>
                </button>}
              </div>
              {complementos.length > 0 && <section className="hm-complementos" aria-label="Complementos do escalpo">
                <div className="hm-complementos-cab"><Tag className="hx-dim">{complementos.every(p => p.categoria === "veneno") ? "Venenos compatíveis" : "Módulos compatíveis"}</Tag><Tag>{complementos.length}</Tag></div>
                <div className="hm-complementos-lista">{complementos.map(p => <button key={p.slug} type="button" className="hm-complemento" aria-pressed={alvo?.slug === p.slug} onClick={() => escolherComplemento(p.slug)}>
                  <ItemCategoryIcon category={p.categoria} group={p.grupo?.nome} weaponName={p.nome} itemType={p.tipo} armorRegions={p.regioes} size={16} />
                  <span className="hm-complemento-texto"><strong>{p.nome}</strong>{alvo?.slug === p.slug && <span className="hm-complemento-descricao">{p.descricao}<span>{p.espacos} espaço{p.espacos !== 1 ? "s" : ""} / item</span></span>}</span><span className="hm-complemento-preco">Ⱥ {fmt(p.preco)}</span>
                </button>)}</div>
              </section>}
            </div>
            {projeto ? <div className="hm-compra">
              <div style={{ marginBottom: 12, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
                <Tag className="hx-dim">materiais ao iniciar</Tag>
                <div style={{ textAlign: "right" }}><Tag className="hx-dim">50% do preço</Tag><div className="hx-display" style={{ fontSize: 22, fontWeight: 900 }}><Aretz /> {fmt(projeto.materiais(sel))}</div></div>
              </div>
              <button type="button" disabled={projeto.ja(sel.slug)} onClick={() => projeto.onAdicionar(sel.slug)} className="hm-botao" style={{ width: "100%" }}>{projeto.ja(sel.slug) ? "Já é projeto" : "Adicionar projeto"}</button>
              <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between" }}><Tag className="hx-dim" style={{ opacity: .7 }}>{projeto.contagem.rotulo} após</Tag><Tag className="hx-dim">{projeto.apos(sel)}</Tag></div>
            </div> : <div className="hm-compra">
              {negociacao && alvo && <section className="hm-negociacao" aria-label="Negociar preço" onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); fecharNegociacao(); } }}>
                <div className="hm-negociacao-cab"><span className="hx-display">Ajustar preço</span><button type="button" aria-label="Fechar ajuste de preço" onClick={fecharNegociacao}><X size={16} /></button></div>
                <div className="hm-negociacao-modos">{(["preco", "desconto"] as const).map(modo => <button key={modo} type="button" aria-pressed={modoPreco === modo} onClick={() => { setModoPreco(modo); setRascunhoPreco(modo === "preco" ? String(precoUnitario) : String(Math.max(0, Math.round((1 - precoUnitario / alvo.preco) * 10000) / 100))); }}>{modo === "preco" ? "Definir preço" : "Desconto em %"}</button>)}</div>
                <label className="hm-negociacao-campo"><Tag className="hx-dim">{modoPreco === "preco" ? "Preço por unidade (Ⱥ)" : "Desconto (%)"}</Tag><input ref={campoPrecoRef} type="number" min="0" max={modoPreco === "desconto" ? 100 : undefined} step="any" value={rascunhoPreco} onChange={e => setRascunhoPreco(e.target.value)} /></label>
                {!rascunhoValido && <span role="alert" className="hm-negociacao-erro">{modoPreco === "desconto" ? "Informe um desconto de 0 a 100%." : "Informe um preço igual ou maior que zero."}</span>}
                <div className="hm-negociacao-resumo" aria-live="polite"><Stat k="Preço original" v={`Ⱥ ${fmt(alvo.preco)}`} /><Stat k="Preço combinado" v={precoPrevisto === null ? "—" : `Ⱥ ${fmt(precoPrevisto)}`} /><Stat k={`Total · ${n} unidade${n === 1 ? "" : "s"}`} v={precoPrevisto === null ? "—" : `Ⱥ ${fmt(precoPrevisto * n)}`} /></div>
                <div className="hm-negociacao-acoes"><button type="button" onClick={fecharNegociacao}>Cancelar</button><button className="hm-botao" type="button" disabled={precoPrevisto === null} onClick={() => { if (precoPrevisto !== null) setPrecoCombinado({ slug: alvo.slug, valor: precoPrevisto }); fecharNegociacao(); }}>Aplicar à compra</button></div>
              </section>}
              {familiaEscalpo && complementos.length > 0 && alvo && <div className="hm-compra-alvo"><Tag className="hx-dim">{alvo === sel ? (sel.sub === "Identidade" ? "Identidade" : "Escalpo base") : alvo.categoria === "veneno" ? "Dose de veneno" : "Módulo"}</Tag><strong>{alvo.nome}</strong></div>}
              {compraArs && <label className="hm-ars-region">Região da ARS<select aria-label="Região da ARS" value={regiaoArs} onChange={e => setRegiaoArs(e.target.value as ArsRegiao | "")}><option value="">Selecione uma região</option>{ARS_REGIOES.map(r => <option key={r.id} value={r.id} disabled={arsRegioesInstaladas.includes(r.id)}>{r.nome} · {r.mit} MIT{arsRegioesInstaladas.includes(r.id) ? " · instalada" : ""}</option>)}</select></label>}
              <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 12 }}>
                <div className="hx-passo">
                  <button type="button" disabled={n <= 1} onClick={() => setN(n - 1)} aria-label="Menos">−</button>
                  <span className="hx-display" aria-live="polite">{n}</span>
                  <button type="button" disabled={compraArs} onClick={() => setN(n + 1)} aria-label="Mais">+</button>
                </div>
                <div style={{ marginLeft: "auto", textAlign: "right" }}>
                  <Tag className="hx-dim">total</Tag>
                  <div className="hx-display" style={{ fontSize: 22, fontWeight: 900, color: saldo !== null && custo > saldo ? PERIGO : undefined }}><Aretz /> {fmt(custo)}</div>
                </div>
              </div>
              <div className="hm-compra-botoes">{feito ? (
                <div className="hx-display" role="status" style={{ display: "grid", placeItems: "center", height: 44, border: `1px solid ${OK}80`, background: `${OK}1a`, color: OK, fontSize: 13, fontWeight: 900, textTransform: "uppercase", letterSpacing: ".2em" }}>✓ Comprado</div>
              ) : (
                <button type="button" disabled={saldo === null || comprando || custo > saldo || (compraArs && (!regiaoArs || arsRegioesInstaladas.includes(regiaoArs)))} onClick={comprar} className="hm-botao" style={{ width: "100%" }}>
                  {comprando ? "Comprando…" : saldo === null ? "Escolha o comprador" : custo > saldo ? "Saldo insuficiente" : compraArs ? "Comprar e registrar ARS" : familiaEscalpo ? `Comprar ${alvo === sel ? (sel.sub === "Identidade" ? "item" : "escalpo") : alvo?.categoria === "veneno" ? "veneno" : "módulo"}` : "Comprar"}
                </button>
              )}<button ref={ajusteRef} type="button" className="hm-ajustar-preco" aria-label="Ajustar preço" data-tooltip="Ajustar preço" aria-expanded={negociacao} disabled={feito} onClick={() => { if (negociacao) fecharNegociacao(); else { setModoPreco("preco"); setRascunhoPreco(String(precoUnitario)); setNegociacao(true); } }}><SlidersHorizontal size={18} aria-hidden="true" /></button></div>
              {alvo && precoUnitario !== alvo.preco && <div className="hm-preco-aplicado"><Tag className="hx-amb">Preço ajustado</Tag><button type="button" onClick={() => setPrecoCombinado(null)}>Restaurar</button></div>}
              {/* Sem espaço NÃO bloqueia: a compra vai para a mochila e a régua
                  mostra o excesso — é para isso que o estado de excesso existe. */}
              {!cabe && !feito && saldo !== null && custo <= saldo && (
                <div role="note" style={{ marginTop: 8, display: "flex", justifyContent: "space-between" }}><Tag style={{ color: AMB }}>vai exceder a mochila</Tag><Tag style={{ color: AMB }}>{usados + (alvo?.espacos ?? 0) * n}/{capacidade}</Tag></div>
              )}
              {erroCompra && <div role="alert" style={{ marginTop: 8, color: PERIGO, fontSize: 12 }}>{erroCompra}</div>}
              <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between" }}><Tag className="hx-dim" style={{ opacity: .7 }}>saldo após</Tag><Tag className="hx-dim">{saldo === null ? "—" : `Ⱥ ${fmt(Math.max(0, saldo - custo))}`}</Tag></div>
            </div>}
          </aside>
        ) : <aside className="hm-detalhe" />}
      </div>
    </div>
  );
}
