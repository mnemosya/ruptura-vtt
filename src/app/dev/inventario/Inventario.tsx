"use client";

/**
 * Página do inventário de UI. Cinco visões sobre a mesma fonte
 * (`docs/inventario-ui/inventario.json`):
 *   Variantes · Famílias · Por tela · Tokens · Código (+ Mudanças)
 * Os filtros valem para as três primeiras.
 */

import { useMemo, useState, type ReactNode } from "react";
import {
  Boxes, Code2, ExternalLink, Eye, FileCode2, Filter, GitCompare, Layers, LayoutGrid, MonitorSmartphone,
  MousePointer2, Palette, Search, Sparkles, SquareDashedMousePointer, TriangleAlert, X,
} from "lucide-react";

/* ── tipos ───────────────────────────────────────────────────────── */

export interface Onde { arquivo: string; linha: number; papel: string }
export interface CapturaResultado {
  ok: boolean; erro?: string; arquivo?: string; cenario?: string; url?: string; em?: string;
  estilos?: Record<string, string>; caixa?: { x: number; y: number; w: number; h: number };
  a11y?: { tag: string; role: string | null; nomeAcessivel: string; interativo: boolean; focavel: boolean; alvoPequeno: boolean; semNome: boolean; divClicavel: boolean; contraste: number | null; fundoComImagem: boolean; fonteMiuda: boolean };
  hoverMuda?: string[]; focoMuda?: string[]; temHtml?: boolean; errosDaPagina?: string[];
}
export interface Entrada {
  id: string; camada: string; categoria: string; familia: string; nomeCanonico: string; nomesAtuais: string[];
  classes: string[]; componentes: string[]; onde: Onde[]; telas: string[]; usos: number; implementacao: string; copiadoDe?: string;
  estadosCobertos: string[]; estadosFaltando: string[]; papel: string; irmaoMaisProximo: string; diferencas: string;
  veredito: string; justificativa: string; origem: string; origemRef: string; a11y: string; notas: string; area?: string;
  captura: { papel: string; url: string; passos: unknown[]; seletor: string; indice?: number; estado?: string };
  capturaResultado?: CapturaResultado;
  medido?: { usos: number; arquivosQueUsam: number; naoEncontrados: string[]; ondeInvalido: string[] };
}
interface Familia { resumo?: string; diferencasChave?: string; recomendacao?: string; canonica?: string; prioridade?: number }
interface ValorToken { valor: string; usos: number; literais?: number; arquivos?: number; exemplos: string[] }
export interface DadosInventario {
  raiz: string; geradoEm: string | null;
  resumo: Record<string, unknown> | null;
  entradas: Entrada[];
  familias: Record<string, Familia>;
  telas: { tela: string; rota: string; papel: string; comoAbrir: string }[];
  tokens: {
    cores: { distintas: number; usos: number; familias: number; familiasComQuaseIguais: number; top: { chave: string; hex: string; alfa: number; usos: number; arquivos: number; exemplos: string[]; escritas: Record<string, number> }[]; quaseIguais: { base: string; hex: string; membros: string[]; usos: number }[] };
    grupos: Record<string, { valoresDistintos: number; usos: number; literais: number; viaVariavel: number; valores: ValorToken[]; quaseIguais: { a: string; b: string; usosA: number; usosB: number }[] }>;
    motion: { duracoes: ValorToken[]; curvas: ValorToken[]; keyframes: { total: number; duplicados: { nome: string; definicoes: string[] }[] } };
    zindex: { distintos: number; lista: { valor: string; onde: string; seletor: string; contexto: string }[] };
    variaveis: { total: number; definidasNaoUsadas: number; multiplasDefinicoes: number; top: { nome: string; definicoes: number; usos: number; onde: string[]; valores: string[] }[] };
  } | null;
  codigo: {
    classes: { total: number; mortas: number; redefinidasEmVariosArquivos: number; listaMortas: { nome: string; onde: string }[]; listaRedefinidas: { nome: string; arquivos: string[] }[]; prefixos: Record<string, { classes: number; arquivos: string[] }> };
    componentes: { total: number; mortos: number; listaMortos: { nome: string; onde: string; usos: number }[] };
    rotas: { producao: string[]; dev: { rota: string; estudo: boolean; arquivos: number }[] };
    icones: { lucide: { nome: string; arquivos: string[] }[]; svgAMao: { total: number; arquivos: { arquivo: string; svgs: number }[] }; emoji: { emoji: string; usos: number; onde: string[] }[] };
    microcopy: Record<string, { palavra: string; usos: number; onde: string[] }[]>;
    escopo: { css: number; tsx: number; linhasCss: number };
  } | null;
  observacoes: Record<string, string>;
  mudancas: Record<string, unknown> | null;
}

/* ── utilidades ──────────────────────────────────────────────────── */

const CAMADAS = ["primitivo", "composto", "container", "comportamento", "layout"];
const ROTULO_CAMADA: Record<string, string> = { primitivo: "Primitivos", composto: "Compostos", container: "Containers", comportamento: "Comportamento", layout: "Layout" };
const IMPL: Record<string, string> = { componente: "componente", "classe-compartilhada": "compartilhado", copiado: "copiado", inline: "inline" };
const conta = <T,>(xs: T[], f: (x: T) => string) => xs.reduce<Record<string, number>>((o, x) => ((o[f(x)] = (o[f(x)] ?? 0) + 1), o), {});
const ordenarPorConta = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]);

function sistemaDe(e: Entrada): string {
  const u = e.captura?.url ?? "";
  if (u.startsWith("/ficha")) return "ficha";
  if (/^\/(login|redefinir-senha|join)/.test(u)) return "auth";
  if (u.startsWith("/perfil")) return "perfil";
  if (u.startsWith("/admin")) return "admin";
  if (/^\/mesas\/(personagens|conta)?(\?|$)/.test(u) || u === "/mesas") return "conta";
  return "vtt";
}

function LinkArquivo({ raiz, o }: { raiz: string; o: { arquivo: string; linha: number } }) {
  return (
    <a className="inv-arq" href={`vscode://file/${raiz}/${o.arquivo}:${o.linha}`} title="Abrir no editor">
      <FileCode2 size={12} aria-hidden /> {o.arquivo.replace(/^src\/app\//, "")}:{o.linha}
    </a>
  );
}
function linkDeTexto(raiz: string, s: string) {
  const m = /^(.+?):(\d+)/.exec(s);
  return m ? <LinkArquivo raiz={raiz} o={{ arquivo: m[1], linha: +m[2] }} /> : <code>{s}</code>;
}

function Chip({ children, tom, titulo }: { children: ReactNode; tom?: string; titulo?: string }) {
  return <span className={`inv-chip${tom ? ` inv-chip--${tom}` : ""}`} title={titulo}>{children}</span>;
}

/* ── componente raiz ─────────────────────────────────────────────── */

type Visao = "variantes" | "familias" | "telas" | "tokens" | "codigo" | "mudancas";

export function Inventario({ dados }: { dados: DadosInventario }) {
  const [visao, setVisao] = useState<Visao>("variantes");
  const [f, setF] = useState({ camada: "", familia: "", tela: "", papel: "", impl: "", veredito: "", busca: "", a11y: false });
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  const E = dados.entradas;
  const filtradas = useMemo(() => E.filter((e) =>
    (!f.camada || e.camada === f.camada) && (!f.familia || e.familia === f.familia) && (!f.tela || e.telas.includes(f.tela)) &&
    (!f.papel || e.papel === f.papel) && (!f.impl || e.implementacao === f.impl) && (!f.veredito || e.veredito === f.veredito) &&
    (!f.a11y || temProblemaA11y(e)) &&
    (!f.busca || JSON.stringify([e.id, e.nomeCanonico, e.nomesAtuais, e.classes, e.componentes, e.onde.map((o) => o.arquivo)]).toLowerCase().includes(f.busca.toLowerCase()))), [E, f]);

  const opcoes = useMemo(() => ({
    familia: ordenarPorConta(conta(E, (e) => e.familia)),
    tela: ordenarPorConta(E.flatMap((e) => e.telas).reduce<Record<string, number>>((o, t) => ((o[t] = (o[t] ?? 0) + 1), o), {})),
    papel: ordenarPorConta(conta(E, (e) => e.papel)),
  }), [E]);

  const capturadas = E.filter((e) => e.capturaResultado?.ok).length;
  const copiadas = E.filter((e) => e.implementacao === "copiado").length;
  const acidentais = E.filter((e) => e.veredito === "acidental").length;

  const ABAS: { id: Visao; rotulo: string; icone: ReactNode }[] = [
    { id: "variantes", rotulo: "Variantes", icone: <LayoutGrid size={15} aria-hidden /> },
    { id: "familias", rotulo: "Famílias", icone: <GitCompare size={15} aria-hidden /> },
    { id: "telas", rotulo: "Por tela", icone: <MonitorSmartphone size={15} aria-hidden /> },
    { id: "tokens", rotulo: "Tokens", icone: <Palette size={15} aria-hidden /> },
    { id: "codigo", rotulo: "Código", icone: <Code2 size={15} aria-hidden /> },
    { id: "mudancas", rotulo: "Mudanças", icone: <Sparkles size={15} aria-hidden /> },
  ];
  const usaFiltro = visao === "variantes" || visao === "familias" || visao === "telas";

  return (
    <main className="rv-mesa inv">
      <header className="inv-cab">
        <div>
          <p className="inv-sobre">Ruptura VTT · mapa de UI</p>
          <h1>Inventário de UI</h1>
          <p className="inv-lede">
            Toda variante de peça do VTT de produção, fotografada na tela onde vive. Fonte: <code>docs/inventario-ui/inventario.json</code>,
            regerada por <code>npx tsx scripts/dev/inventario-ui.mjs</code>. As galerias de recorte continuam em <a href="/dev/estilos">/dev/estilos</a>.
          </p>
        </div>
        <dl className="inv-numeros">
          <div><dt>variantes</dt><dd>{E.length}</dd></div>
          <div><dt>famílias</dt><dd>{opcoes.familia.length}</dd></div>
          <div><dt>copiadas</dt><dd className="inv-num--am">{copiadas}</dd></div>
          <div><dt>acidentais</dt><dd className="inv-num--dg">{acidentais}</dd></div>
          <div><dt>capturadas</dt><dd>{capturadas}/{E.length}</dd></div>
          {dados.tokens && <div><dt>cores distintas</dt><dd>{dados.tokens.cores.distintas}</dd></div>}
        </dl>
      </header>

      <nav className="inv-abas" role="tablist" aria-label="Visões do inventário">
        {ABAS.map((a) => (
          <button key={a.id} role="tab" aria-selected={visao === a.id} className="inv-aba" onClick={() => setVisao(a.id)}>
            {a.icone}{a.rotulo}
          </button>
        ))}
      </nav>

      {usaFiltro && (
        <section className="inv-filtros" aria-label="Filtros">
          <Filter size={14} aria-hidden className="inv-filtros-ico" />
          <Sel rotulo="Camada" valor={f.camada} on={(v) => set("camada", v)} ops={CAMADAS.map((c) => [c, conta(E, (e) => e.camada)[c] ?? 0])} nomes={ROTULO_CAMADA} />
          <Sel rotulo="Família" valor={f.familia} on={(v) => set("familia", v)} ops={opcoes.familia} />
          <Sel rotulo="Tela" valor={f.tela} on={(v) => set("tela", v)} ops={opcoes.tela} />
          <Sel rotulo="Papel" valor={f.papel} on={(v) => set("papel", v)} ops={opcoes.papel} />
          <Sel rotulo="Implementação" valor={f.impl} on={(v) => set("impl", v)} ops={ordenarPorConta(conta(E, (e) => e.implementacao))} nomes={IMPL} />
          <Sel rotulo="Diferença" valor={f.veredito} on={(v) => set("veredito", v)} ops={ordenarPorConta(conta(E, (e) => e.veredito))} />
          <label className="inv-check"><input type="checkbox" checked={f.a11y} onChange={(ev) => set("a11y", ev.target.checked)} /> só com problema de acessibilidade</label>
          <label className="inv-busca"><Search size={14} aria-hidden /><input placeholder="classe, componente, arquivo…" value={f.busca} onChange={(ev) => set("busca", ev.target.value)} /></label>
          {Object.values(f).some(Boolean) && <button className="inv-limpar" onClick={() => setF({ camada: "", familia: "", tela: "", papel: "", impl: "", veredito: "", busca: "", a11y: false })}><X size={13} aria-hidden /> limpar</button>}
          <span className="inv-contagem">{filtradas.length} de {E.length}</span>
        </section>
      )}

      {visao === "variantes" && <VisaoVariantes entradas={filtradas} raiz={dados.raiz} />}
      {visao === "familias" && <VisaoFamilias entradas={filtradas} familias={dados.familias} raiz={dados.raiz} />}
      {visao === "telas" && <VisaoTelas entradas={filtradas} irPara={(t) => { set("tela", t); setVisao("variantes"); }} />}
      {visao === "tokens" && <VisaoTokens dados={dados} />}
      {visao === "codigo" && <VisaoCodigo dados={dados} />}
      {visao === "mudancas" && <VisaoMudancas dados={dados} />}
    </main>
  );
}

function Sel({ rotulo, valor, on, ops, nomes }: { rotulo: string; valor: string; on: (v: string) => void; ops: [string, number][]; nomes?: Record<string, string> }) {
  return (
    <label className="inv-sel">
      <span>{rotulo}</span>
      <select value={valor} onChange={(e) => on(e.target.value)}>
        <option value="">todas</option>
        {ops.map(([v, n]) => <option key={v} value={v}>{nomes?.[v] ?? v} ({n})</option>)}
      </select>
    </label>
  );
}

function temProblemaA11y(e: Entrada) {
  const a = e.capturaResultado?.a11y;
  if (!a) return false;
  return a.alvoPequeno || a.semNome || a.divClicavel || (a.contraste !== null && a.contraste < 4.5) || (a.focavel && !(e.capturaResultado?.focoMuda?.length));
}

/* ── Variantes ───────────────────────────────────────────────────── */

function VisaoVariantes({ entradas, raiz }: { entradas: Entrada[]; raiz: string }) {
  const porCamada = CAMADAS.map((c) => [c, entradas.filter((e) => e.camada === c)] as const).filter(([, l]) => l.length);
  return (
    <>
      {porCamada.map(([c, lista]) => {
        const fams = Object.entries(lista.reduce<Record<string, Entrada[]>>((o, e) => ((o[e.familia] ??= []).push(e), o), {})).sort((a, b) => b[1].length - a[1].length);
        return (
          <section key={c} className="inv-secao">
            <h2><Layers size={15} aria-hidden /> {ROTULO_CAMADA[c]} <small>{lista.length} variantes · {fams.length} famílias</small></h2>
            {fams.map(([fam, es]) => (
              <div key={fam} className="inv-familia-bloco">
                <h3>{fam} <small>{es.length}</small></h3>
                <div className="inv-grade">{es.map((e) => <CartaoVariante key={e.id} e={e} raiz={raiz} />)}</div>
              </div>
            ))}
          </section>
        );
      })}
      {!entradas.length && <p className="inv-vazio">Nenhuma variante com esses filtros.</p>}
    </>
  );
}

function Imagem({ e, estado }: { e: Entrada; estado: "normal" | "hover" | "foco" }) {
  const r = e.capturaResultado;
  if (!r?.ok || !r.arquivo) return <div className="inv-sem-captura"><TriangleAlert size={14} aria-hidden /> {r?.erro ?? "sem captura"}</div>;
  const arq = estado === "normal" ? r.arquivo : r.arquivo.replace(/\.png$/, `--${estado}.png`);
  // Mesma escala para todas: a imagem entra no tamanho real (1px = 1px).
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="inv-img" src={`/dev/inventario/captura/${encodeURIComponent(arq)}`} alt={`Captura de ${e.nomeCanonico}${estado !== "normal" ? ` (${estado})` : ""}`} loading="lazy" />;
}

function CartaoVariante({ e, raiz, compacto }: { e: Entrada; raiz: string; compacto?: boolean }) {
  const [estado, setEstado] = useState<"normal" | "hover" | "foco">("normal");
  const [aoVivo, setAoVivo] = useState(false);
  const [contexto, setContexto] = useState(false);
  const [maisOnde, setMaisOnde] = useState(false);
  const r = e.capturaResultado;
  const a = r?.a11y;
  const temHover = !!r?.hoverMuda?.length, temFoco = !!r?.focoMuda?.length;
  return (
    <article className={`inv-cartao inv-cartao--${e.implementacao} inv-cartao--${e.veredito}`} id={e.id}>
      <header className="inv-cartao-cab">
        <h4>{e.nomeCanonico}</h4>
        <code className="inv-id">{e.id}</code>
      </header>
      <div className="inv-palco">
        <Imagem e={e} estado={estado} />
      </div>
      <div className="inv-estados" role="group" aria-label="Estado da captura">
        <button aria-pressed={estado === "normal"} onClick={() => setEstado("normal")}>normal</button>
        <button aria-pressed={estado === "hover"} disabled={!temHover} onClick={() => setEstado("hover")} title={temHover ? `muda: ${r!.hoverMuda!.join(", ")}` : "hover não muda nada"}><MousePointer2 size={12} aria-hidden /> hover</button>
        <button aria-pressed={estado === "foco"} disabled={!temFoco} onClick={() => setEstado("foco")} title={temFoco ? `muda: ${r!.focoMuda!.join(", ")}` : a?.focavel ? "foco não muda nada (foco invisível)" : "não focável"}><SquareDashedMousePointer size={12} aria-hidden /> foco</button>
        {r?.temHtml && sistemaDe(e) !== "admin" && <button aria-pressed={aoVivo} onClick={() => setAoVivo((x) => !x)}><Eye size={12} aria-hidden /> ao vivo</button>}
        {r?.cenario && <button aria-pressed={contexto} onClick={() => setContexto((x) => !x)}><Boxes size={12} aria-hidden /> na tela</button>}
      </div>
      {aoVivo && <iframe className="inv-vivo" title={`Espécime ao vivo de ${e.nomeCanonico}`} src={`/dev/inventario/especime/${sistemaDe(e)}?id=${encodeURIComponent(e.id)}`} style={{ height: Math.min(520, (r?.caixa?.h ?? 80) + 40) }} />}
      {contexto && r?.cenario && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="inv-contexto" src={`/dev/inventario/captura/_cenarios/${r.cenario}.jpg`} alt={`Tela onde ${e.nomeCanonico} vive`} loading="lazy" />
      )}
      <div className="inv-chips">
        <Chip tom={e.implementacao === "copiado" ? "am" : e.implementacao === "inline" ? "mg" : "cy"} titulo={e.copiadoDe ? `copiado de ${e.copiadoDe}` : undefined}>{IMPL[e.implementacao] ?? e.implementacao}</Chip>
        <Chip tom={e.veredito === "acidental" ? "dg" : e.veredito === "intencional" ? "ok" : undefined}>{e.veredito}</Chip>
        <Chip>{e.papel}</Chip>
        <Chip titulo="usos medidos no código">{e.medido?.usos ?? e.usos} usos</Chip>
        <Chip tom={e.origem === "prancheta" ? "ok" : undefined} titulo={e.origemRef}>{e.origem}</Chip>
      </div>
      {!compacto && (
        <dl className="inv-ficha">
          <dt>nomes atuais</dt><dd>{e.nomesAtuais.map((n) => <code key={n}>{n}</code>)}</dd>
          <dt>telas</dt><dd>{e.telas.join(" · ")}</dd>
          <dt>onde</dt>
          <dd className="inv-onde">
            {(maisOnde ? e.onde : e.onde.slice(0, 3)).map((o, i) => <span key={i}><LinkArquivo raiz={raiz} o={o} /> <small>{o.papel}</small></span>)}
            {e.onde.length > 3 && <button className="inv-mais" onClick={() => setMaisOnde((x) => !x)}>{maisOnde ? "menos" : `+${e.onde.length - 3}`}</button>}
          </dd>
          <dt>estados</dt>
          <dd>
            {e.estadosCobertos.map((s) => <Chip key={s} tom="cy">{s}</Chip>)}
            {e.estadosFaltando.map((s) => <Chip key={s} tom="falta" titulo="faltando">{s}</Chip>)}
          </dd>
          <dt>irmão</dt><dd><strong>{e.irmaoMaisProximo}</strong> — {e.diferencas}</dd>
          <dt>por quê</dt><dd>{e.justificativa}</dd>
          {e.copiadoDe && <><dt>copiado de</dt><dd><code>{e.copiadoDe}</code></dd></>}
          <dt>a11y</dt>
          <dd>
            {a && <>
              {a.alvoPequeno && <Chip tom="dg">alvo {r?.caixa?.w}×{r?.caixa?.h}</Chip>}
              {a.contraste !== null && <Chip tom={a.contraste < 3 ? "dg" : a.contraste < 4.5 ? "am" : "ok"}>contraste {a.contraste}:1</Chip>}
              {a.semNome && <Chip tom="dg">sem nome acessível</Chip>}
              {a.divClicavel && <Chip tom="dg">clicável sem teclado</Chip>}
              {a.focavel && !temFoco && <Chip tom="dg">foco invisível</Chip>}
              {a.fonteMiuda && <Chip tom="am">fonte &lt; 11px</Chip>}
            </>}
            <span className="inv-nota">{e.a11y}</span>
          </dd>
          {e.notas && <><dt>notas</dt><dd className="inv-nota">{e.notas}</dd></>}
        </dl>
      )}
    </article>
  );
}

/* ── Famílias ────────────────────────────────────────────────────── */

const PROPS_DIFF = ["height", "padding", "border-radius", "font-family", "font-size", "font-weight", "letter-spacing", "text-transform", "color", "background-color", "border-top", "box-shadow", "clip-path", "cursor", "transition-duration", "transition-timing-function", "gap", "line-height"];

function VisaoFamilias({ entradas, familias, raiz }: { entradas: Entrada[]; familias: Record<string, Familia>; raiz: string }) {
  const grupos = Object.entries(entradas.reduce<Record<string, Entrada[]>>((o, e) => ((o[e.familia] ??= []).push(e), o), {}))
    .filter(([, es]) => es.length > 1)
    .sort((a, b) => (familias[a[0]]?.prioridade ?? 99) - (familias[b[0]]?.prioridade ?? 99) || b[1].length - a[1].length);
  return (
    <>
      <p className="inv-sub">Famílias com mais de uma variante. A tabela mostra só as propriedades computadas (medidas no browser) que mudam entre os membros.</p>
      {grupos.map(([fam, es]) => <BlocoFamilia key={fam} fam={fam} es={es} info={familias[fam]} raiz={raiz} />)}
    </>
  );
}

function BlocoFamilia({ fam, es, info, raiz }: { fam: string; es: Entrada[]; info?: Familia; raiz: string }) {
  const [aberta, setAberta] = useState(false);
  const comEstilo = es.filter((e) => e.capturaResultado?.estilos);
  const difs = PROPS_DIFF.filter((p) => new Set(comEstilo.map((e) => e.capturaResultado!.estilos![p])).size > 1);
  const cop = es.filter((e) => e.implementacao === "copiado").length, aci = es.filter((e) => e.veredito === "acidental").length;
  return (
    <section className="inv-familia">
      <header>
        <h2><GitCompare size={15} aria-hidden /> {fam} <small>{es.length} variantes · {cop} copiadas · {aci} acidentais · {difs.length} propriedades divergem</small></h2>
        {info?.resumo && <p className="inv-sub">{info.resumo}</p>}
        {info?.diferencasChave && <p className="inv-sub"><strong>Diferenças:</strong> {info.diferencasChave}</p>}
        {info?.recomendacao && <p className="inv-sub"><strong>Proposta:</strong> {info.recomendacao}{info.canonica ? <> — canônica: <code>{info.canonica}</code></> : null}</p>}
      </header>
      <div className="inv-lado-a-lado">
        {es.map((e) => (
          <figure key={e.id} className={`inv-membro inv-cartao--${e.veredito}`}>
            <div className="inv-palco"><Imagem e={e} estado="normal" /></div>
            <figcaption>
              <strong>{e.nomeCanonico}</strong>
              <span>{IMPL[e.implementacao]} · {e.veredito} · {e.medido?.usos ?? e.usos} usos</span>
              {e.onde[0] && <LinkArquivo raiz={raiz} o={e.onde[0]} />}
            </figcaption>
          </figure>
        ))}
      </div>
      {difs.length > 0 && (
        <div className="inv-tabela-rolagem">
          <table className="inv-tabela">
            <thead><tr><th>propriedade</th>{comEstilo.map((e) => <th key={e.id} title={e.id}>{e.nomeCanonico}</th>)}</tr></thead>
            <tbody>
              {(aberta ? difs : difs.slice(0, 8)).map((p) => (
                <tr key={p}><th>{p}</th>{comEstilo.map((e) => { const v = e.capturaResultado!.estilos![p]; return <td key={e.id}>{/^rgb/.test(v) ? <><i className="inv-amostra" style={{ background: v }} />{v}</> : v}</td>; })}</tr>
              ))}
            </tbody>
          </table>
          {difs.length > 8 && <button className="inv-mais" onClick={() => setAberta((x) => !x)}>{aberta ? "menos" : `mais ${difs.length - 8} propriedades`}</button>}
        </div>
      )}
    </section>
  );
}

/* ── Por tela ────────────────────────────────────────────────────── */

function VisaoTelas({ entradas, irPara }: { entradas: Entrada[]; irPara: (t: string) => void }) {
  const telas = [...new Set(entradas.flatMap((e) => e.telas))].map((t) => {
    const es = entradas.filter((e) => e.telas.includes(t));
    const porFam = es.reduce<Record<string, number>>((o, e) => ((o[e.familia] = (o[e.familia] ?? 0) + 1), o), {});
    const remendo = Object.values(porFam).reduce((s, n) => s + Math.max(0, n - 1), 0);
    return { t, es, porFam, remendo, copiadas: es.filter((e) => e.implementacao === "copiado").length, acidentais: es.filter((e) => e.veredito === "acidental").length };
  }).sort((a, b) => b.remendo - a.remendo || b.es.length - a.es.length);
  const max = Math.max(1, ...telas.map((t) => t.remendo));
  return (
    <>
      <p className="inv-sub"><strong>Índice de remendo</strong> = quantas variantes a tela usa além da primeira, em cada família (3 botões secundários diferentes na mesma tela = 2). Ordenado do mais remendado.</p>
      <div className="inv-telas">
        {telas.map((x) => (
          <button key={x.t} className="inv-tela" onClick={() => irPara(x.t)}>
            <span className="inv-tela-nome">{x.t}</span>
            <span className="inv-barra"><i style={{ width: `${(x.remendo / max) * 100}%` }} /></span>
            <span className="inv-tela-num">{x.remendo}</span>
            <span className="inv-tela-meta">{x.es.length} peças · {Object.keys(x.porFam).length} famílias · {x.copiadas} copiadas · {x.acidentais} acidentais</span>
            <span className="inv-tela-fams">{ordenarPorConta(x.porFam).filter(([, n]) => n > 1).slice(0, 6).map(([fam, n]) => <Chip key={fam} tom="am">{fam} ×{n}</Chip>)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/* ── Tokens ──────────────────────────────────────────────────────── */

const ROTULO_GRUPO: Record<string, string> = {
  espacamento: "Espaçamento (padding / margin / gap)", raio: "Raio", "tamanho-fonte": "Tamanho de fonte", "peso-fonte": "Peso de fonte",
  "familia-fonte": "Família de fonte", "espacamento-letra": "Espaçamento de letra", "altura-linha": "Altura de linha", "z-index": "z-index",
  opacidade: "Opacidade", sombra: "Sombra", blur: "Blur", largura: "Larguras fixas (px)", borda: "Borda",
};

function VisaoTokens({ dados }: { dados: DadosInventario }) {
  const t = dados.tokens;
  if (!t) return <p className="inv-vazio">Sem varredura de tokens.</p>;
  return (
    <>
      <section className="inv-secao">
        <h2><Palette size={15} aria-hidden /> Paleta real <small>{t.cores.distintas} cores distintas · {t.cores.usos} usos · {t.cores.familiasComQuaseIguais} grupos de quase-iguais</small></h2>
        <div className="inv-paleta">
          {t.cores.top.map((c) => (
            <figure key={c.chave} className="inv-cor" title={`${c.chave}\n${Object.keys(c.escritas).join("  ")}\n${c.exemplos.join("\n")}`}>
              <i style={{ background: c.chave.replace("rgba(", "rgba(").replace(/,(\d)/g, ", $1") }} />
              <figcaption><code>{c.hex}{c.alfa < 1 ? ` /${c.alfa}` : ""}</code><span>{c.usos}× · {c.arquivos} arq.</span></figcaption>
            </figure>
          ))}
        </div>
        <h3 className="inv-h3">Quase-iguais (distância RGB ≤ 8, mesmo alfa)</h3>
        <div className="inv-quase">
          {t.cores.quaseIguais.map((q) => (
            <div key={q.base} className="inv-quase-linha">
              {q.membros.map((m) => <i key={m} className="inv-amostra inv-amostra--g" style={{ background: m }} title={m} />)}
              <code>{q.membros.map((m) => m.replace(/rgba\((\d+),(\d+),(\d+),1\)/, (_, r, g, b) => "#" + [r, g, b].map((x: string) => (+x).toString(16).padStart(2, "0")).join(""))).join("  ")}</code>
              <span>{q.usos} usos</span>
            </div>
          ))}
        </div>
      </section>
      {Object.entries(t.grupos).map(([g, r]) => <GrupoToken key={g} nome={ROTULO_GRUPO[g] ?? g} r={r} />)}
      <section className="inv-secao">
        <h2><Sparkles size={15} aria-hidden /> Motion <small>{t.motion.duracoes.length} durações · {t.motion.curvas.length} curvas · {t.motion.keyframes.total} keyframes ({t.motion.keyframes.duplicados.length} nomes repetidos)</small></h2>
        <Barras valores={t.motion.duracoes.slice(0, 40)} />
        <h3 className="inv-h3">Curvas</h3>
        <Barras valores={t.motion.curvas} />
        {t.motion.keyframes.duplicados.length > 0 && <>
          <h3 className="inv-h3">Keyframes definidos mais de uma vez</h3>
          <ul className="inv-lista">{t.motion.keyframes.duplicados.map((k) => <li key={k.nome}><code>@keyframes {k.nome}</code> {k.definicoes.map((d) => <span key={d}>{linkDeTexto(dados.raiz, d)} </span>)}</li>)}</ul>
        </>}
      </section>
      <section className="inv-secao">
        <h2><Layers size={15} aria-hidden /> Empilhamento (z-index) <small>{t.zindex.distintos} valores distintos</small></h2>
        <div className="inv-tabela-rolagem">
          <table className="inv-tabela"><thead><tr><th>valor</th><th>seletor</th><th>onde</th></tr></thead>
            <tbody>{t.zindex.lista.filter((z) => (parseInt(z.valor) || 0) >= 10 || /var|calc/.test(z.valor)).map((z, i) => <tr key={i}><th>{z.valor}</th><td><code>{z.seletor}</code></td><td>{linkDeTexto(dados.raiz, z.onde)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      <section className="inv-secao">
        <h2><Code2 size={15} aria-hidden /> Variáveis CSS <small>{t.variaveis.total} definidas · {t.variaveis.definidasNaoUsadas} sem uso · {t.variaveis.multiplasDefinicoes} redefinidas em mais de um lugar</small></h2>
        <div className="inv-tabela-rolagem">
          <table className="inv-tabela"><thead><tr><th>variável</th><th>usos</th><th>definições</th><th>valores</th></tr></thead>
            <tbody>{t.variaveis.top.slice(0, 80).map((v) => <tr key={v.nome}><th><code>{v.nome}</code></th><td>{v.usos}</td><td>{v.definicoes}</td><td><code>{v.valores.join("  |  ")}</code></td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function GrupoToken({ nome, r }: { nome: string; r: NonNullable<DadosInventario["tokens"]>["grupos"][string] }) {
  return (
    <section className="inv-secao">
      <h2><Layers size={15} aria-hidden /> {nome} <small>{r.valoresDistintos} valores distintos · {r.usos} usos · {r.literais} literais · {r.viaVariavel} via variável</small></h2>
      {r.quaseIguais.length > 0 && <p className="inv-sub">Quase-iguais: {r.quaseIguais.slice(0, 24).map((q) => <Chip key={q.a + q.b} tom="am">{q.a} ({q.usosA}) vs {q.b} ({q.usosB})</Chip>)}</p>}
      <Barras valores={r.valores.slice(0, 36)} literais />
    </section>
  );
}

function Barras({ valores, literais }: { valores: ValorToken[]; literais?: boolean }) {
  const max = Math.max(1, ...valores.map((v) => v.usos));
  return (
    <div className="inv-barras">
      {valores.map((v) => (
        <div key={v.valor} className="inv-barra-linha" title={v.exemplos.join("\n")}>
          <code>{v.valor}</code>
          <span className="inv-barra"><i style={{ width: `${(v.usos / max) * 100}%` }} />{literais && v.literais !== undefined && <b style={{ width: `${((v.usos - v.literais) / max) * 100}%` }} />}</span>
          <span>{v.usos}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Código ──────────────────────────────────────────────────────── */

function VisaoCodigo({ dados }: { dados: DadosInventario }) {
  const c = dados.codigo;
  const [filtroMorto, setFiltroMorto] = useState("");
  if (!c) return <p className="inv-vazio">Sem varredura de código.</p>;
  const mortas = c.classes.listaMortas.filter((x) => !filtroMorto || x.nome.includes(filtroMorto) || x.onde.includes(filtroMorto));
  return (
    <>
      <section className="inv-secao">
        <h2><Code2 size={15} aria-hidden /> Escopo <small>{c.escopo.css} folhas CSS ({c.escopo.linhasCss} linhas) · {c.escopo.tsx} arquivos TS/TSX</small></h2>
        <p className="inv-sub">Prefixos de classe (cada prefixo é, na prática, um sistema de estilo): {Object.entries(c.classes.prefixos).slice(0, 30).map(([p, x]) => <Chip key={p} titulo={x.arquivos.join("\n")}>{p} {x.classes}</Chip>)}</p>
      </section>
      <section className="inv-secao">
        <h2><TriangleAlert size={15} aria-hidden /> Classes sem uso <small>{c.classes.mortas} de {c.classes.total} — definidas no CSS e não citadas em nenhum TSX (heurística; listar, não apagar)</small></h2>
        <label className="inv-busca"><Search size={14} aria-hidden /><input placeholder="filtrar por nome ou arquivo" value={filtroMorto} onChange={(e) => setFiltroMorto(e.target.value)} /></label>
        <ul className="inv-colunas">{mortas.slice(0, 400).map((x) => <li key={x.nome + x.onde}><code>.{x.nome}</code> {linkDeTexto(dados.raiz, x.onde)}</li>)}</ul>
        {mortas.length > 400 && <p className="inv-sub">… e mais {mortas.length - 400} (lista completa em <code>docs/inventario-ui/varredura.json</code>).</p>}
      </section>
      <section className="inv-secao">
        <h2><TriangleAlert size={15} aria-hidden /> Componentes exportados sem uso <small>{c.componentes.mortos}</small></h2>
        <ul className="inv-colunas">{c.componentes.listaMortos.map((x) => <li key={x.nome + x.onde}><code>{`<${x.nome}>`}</code> {linkDeTexto(dados.raiz, x.onde)}</li>)}</ul>
      </section>
      <section className="inv-secao">
        <h2><Layers size={15} aria-hidden /> Classes redefinidas em mais de um arquivo <small>{c.classes.redefinidasEmVariosArquivos}</small></h2>
        <ul className="inv-colunas">{c.classes.listaRedefinidas.slice(0, 200).map((x) => <li key={x.nome}><code>.{x.nome}</code> <small>{x.arquivos.map((a) => a.replace(/^src\/app\//, "")).join(" · ")}</small></li>)}</ul>
      </section>
      <section className="inv-secao">
        <h2><MonitorSmartphone size={15} aria-hidden /> Rotas <small>{c.rotas.producao.length} de produção · {c.rotas.dev.length} em /dev</small></h2>
        <p className="inv-sub">Estudos em /dev entram no inventário só como origem. Listados, não apagados.</p>
        <ul className="inv-colunas">{c.rotas.dev.map((r) => <li key={r.rota}><a href={r.rota}>{r.rota}</a> {r.estudo ? <Chip tom="am">estudo antigo</Chip> : <Chip>ferramenta</Chip>} <small>{r.arquivos} arquivos</small></li>)}</ul>
      </section>
      <section className="inv-secao">
        <h2><Sparkles size={15} aria-hidden /> Microcopy — o mesmo verbo, escrito de vários jeitos</h2>
        {Object.entries(c.microcopy).map(([acao, ps]) => (
          <div key={acao} className="inv-micro">
            <h3 className="inv-h3">{acao}</h3>
            {ps.map((p) => <details key={p.palavra}><summary><Chip tom="cy">{p.palavra}</Chip> {p.usos}×</summary><ul className="inv-lista">{p.onde.map((o) => <li key={o}>{linkDeTexto(dados.raiz, o)} <small>{o.split(" — ")[1]}</small></li>)}</ul></details>)}
          </div>
        ))}
      </section>
      <section className="inv-secao">
        <h2><Sparkles size={15} aria-hidden /> Ícones <small>{c.icones.lucide.length} ícones Lucide · {c.icones.svgAMao.total} SVGs à mão · {c.icones.emoji.length} emojis/caracteres-ícone</small></h2>
        <h3 className="inv-h3">SVG desenhado à mão, por arquivo</h3>
        <ul className="inv-colunas">{c.icones.svgAMao.arquivos.map((x) => <li key={x.arquivo}>{linkDeTexto(dados.raiz, `${x.arquivo}:1`)} <small>{x.svgs}</small></li>)}</ul>
        <h3 className="inv-h3">Caracteres usados como ícone</h3>
        <ul className="inv-colunas">{c.icones.emoji.map((x) => <li key={x.emoji}><span className="inv-emoji">{x.emoji}</span> {x.usos}× <small>{x.onde.slice(0, 2).join(" · ")}</small></li>)}</ul>
        <h3 className="inv-h3">Lucide mais usados</h3>
        <p className="inv-sub">{c.icones.lucide.slice(0, 60).map((x) => <Chip key={x.nome} titulo={x.arquivos.join("\n")}>{x.nome} {x.arquivos.length}</Chip>)}</p>
      </section>
    </>
  );
}

/* ── Mudanças ────────────────────────────────────────────────────── */

function VisaoMudancas({ dados }: { dados: DadosInventario }) {
  const m = dados.mudancas as null | { primeiraRodada?: boolean; de?: string; para?: string; numeros?: Record<string, { antes: unknown; depois: unknown }>; entradasNovas?: string[]; entradasSumiram?: string[]; usosMudaram?: { id: string; antes: number; depois: number }[] };
  return (
    <section className="inv-secao">
      <h2><Sparkles size={15} aria-hidden /> O que mudou desde a última rodada</h2>
      <p className="inv-sub">Gerado em {dados.geradoEm ?? "—"}. Cada rodada de <code>scripts/dev/inventario-ui.mjs</code> guarda um resumo em <code>docs/inventario-ui/historico/</code> e compara com o anterior.</p>
      {!m || m.primeiraRodada ? <p className="inv-vazio">Primeira rodada — nada para comparar ainda.</p> : (
        <>
          <p className="inv-sub">De {m.de} para {m.para}.</p>
          <div className="inv-tabela-rolagem"><table className="inv-tabela"><thead><tr><th>número</th><th>antes</th><th>depois</th></tr></thead>
            <tbody>{Object.entries(m.numeros ?? {}).map(([k, v]) => <tr key={k}><th>{k}</th><td>{String(v.antes)}</td><td>{String(v.depois)}</td></tr>)}</tbody></table></div>
          {!!m.entradasNovas?.length && <p className="inv-sub">Novas: {m.entradasNovas.map((i) => <code key={i}>{i} </code>)}</p>}
          {!!m.entradasSumiram?.length && <p className="inv-sub">Sumiram: {m.entradasSumiram.map((i) => <code key={i}>{i} </code>)}</p>}
          {!!m.usosMudaram?.length && <p className="inv-sub">Usos mudaram: {m.usosMudaram.map((u) => <Chip key={u.id}>{u.id} {u.antes}→{u.depois}</Chip>)}</p>}
        </>
      )}
      <p className="inv-sub"><ExternalLink size={12} aria-hidden /> Relatório: <code>docs/inventario-ui/LEIA.md</code></p>
    </section>
  );
}
