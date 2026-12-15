"use client";

/**
 * Vitrine do Compêndio. Blocos, Texto, CapaLivro, BotaoExpandir e
 * CabecalhoCodex são os componentes reais. A moldura do livro (índice,
 * busca, herói, vizinhos, menu, barra) não é exportada pelo LivroCodex:
 * aqui ela é a marcação dele espelhada, com as mesmas classes.
 */
import { ChevronLeft, ChevronRight, PanelLeftClose, Search, TableOfContents, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import cidadeVosek from "../../../../content/v12/capas/sylvain-sarrailh-g2-esports.jpg";
import { oxanium } from "@/app/_design/oxanium";
import { CabecalhoCodex } from "@/app/mesas/[campaignId]/vtt/_forja/Codex";
import { Key, Mono } from "@/app/mesas/[campaignId]/vtt/_forja/ui";
import { Blocos, BotaoExpandir, type ContextoLeitura } from "@/app/mesas/[campaignId]/vtt/_compendio/Blocos";
import { CapaLivro } from "@/app/mesas/[campaignId]/vtt/_compendio/CapaLivro";
import { LivroCodex } from "@/app/mesas/[campaignId]/vtt/_compendio/LivroCodex";
import { indiceDeReferencias } from "@/app/mesas/[campaignId]/vtt/_compendio/modelo";
import * as ex from "./exemplos";
import { OpcoesCallout } from "./OpcoesCallout";
import { OpcoesLista } from "./OpcoesLista";
import "@/app/mesas/[campaignId]/vtt/_forja/forja.css";
import "@/app/mesas/[campaignId]/vtt/_compendio/compendio.css";
import "./galeria.css";

const ARTE = cidadeVosek.src;
const TERMOS = indiceDeReferencias(ex.LINHAS);
const PAGINAS = new Map(ex.LINHAS.map((c) => [c.pageId, { numero: c.numero, titulo: c.titulo, pai: c.paiPageId ? "Vertentes" : null }]));

export function GaleriaCompendio({ soCelular }: { soCelular: boolean }) {
  const [versao, setVersao] = useState<"1.2" | "1.5">("1.5");
  const [abertos, setAbertos] = useState(() => new Set(["v2", "v3"]));
  const [aviso, setAviso] = useState<string | null>(null);
  const [ampliada, setAmpliada] = useState<string | null>(null);
  const [livro, setLivro] = useState(false);
  const [gaveta, setGaveta] = useState(false);

  function avisar(texto: string) {
    setAviso(texto);
    window.setTimeout(() => setAviso(null), 2500);
  }

  const ctx: ContextoLeitura = {
    termos: TERMOS,
    pageId: "exemplo",
    versaoLivro: versao,
    paginas: PAGINAS,
    ir: (d) => avisar(`Abriria: ${d.pageId}${d.ancora ? ` #${d.ancora}` : ""}`),
    abertos,
    alternar: (a) => setAbertos((s) => { const n = new Set(s); if (!n.delete(a)) n.add(a); return n; }),
    expandir: (url) => setAmpliada(url),
    enviar: (a) => avisar(`Enviaria ao chat: #${a}`),
  };

  const raiz = `fj-root ${oxanium.variable} gc`;

  if (soCelular) {
    return (
      <div className={raiz}>
        <div className="fj-livro fj-codex">
          <div className="fj-codex__corpo">
            <Cabecalho />
            <div className={`fj-codex__grade ${gaveta ? "fj-livro-grade--indice" : ""}`}>
              <button type="button" className="fj-livro-indice-veu" aria-label="Fechar índice" onClick={() => setGaveta(false)} />
              <Indice fechar={() => setGaveta(false)} />
              <div className="fj-codex__leitura">
                <div className="fj-codex__coluna fj-livro-texto">
                  <Blocos blocos={[...ex.VERBETES, ...ex.TABELA, ...ex.PAGINAS]} ctx={ctx} />
                  <Vizinhos />
                </div>
              </div>
            </div>
            <nav className="fj-livro-barra" aria-label="Navegação do livro">
              <button type="button" className="fj-livro-barra__seta" aria-label="Anterior"><ChevronLeft className="fj-livro-ico" /></button>
              <button type="button" className={`fj-livro-barra__indice ${gaveta ? "fj-livro-barra__indice--on" : ""}`} onClick={() => setGaveta((v) => !v)}>
                <TableOfContents />
                <span className="fj-livro-barra__rotulo">
                  <span className="fj-mono fj-mono--pequeno">Índice</span>
                  <span className="fj-livro-barra__atual">22. Condições</span>
                </span>
              </button>
              <button type="button" className="fj-livro-barra__seta" disabled aria-label="Próximo"><ChevronRight className="fj-livro-ico" /></button>
            </nav>
          </div>
        </div>
      </div>
    );
  }

  const secoes: [string, string, ReactNode, string?][] = [
    ["capa", "Capa do livro", <Palco solto key="c"><div className="fj-codex__leitura"><CapaLivro retomar={{ titulo: "22. Condições", ultimoLido: true }} onRetomar={() => avisar("Retomaria a leitura")} /></div></Palco>],
    ["cabecalho", "Cabeçalho e busca", <Palco key="h"><Cabecalho /><Cabecalho voltar avisoEnvio="Enviado ao chat" /></Palco>],
    ["indice", "Índice lateral", <Palco key="i"><div className="fj-codex__grade gc-grade"><Indice /><div className="fj-codex__leitura" /></div></Palco>],
    ["heroi", "Herói do capítulo", <Palco solto key="he"><div className="fj-codex__leitura"><Heroi ctx={ctx} arte={ARTE} ampliar={setAmpliada} /><Heroi ctx={ctx} arte={ARTE} ampliar={setAmpliada} panorama /><Heroi ctx={ctx} /></div></Palco>, "Com arte, panorâmico e sem arte."],
    ["titulos", "Títulos", <Bloco key="t" blocos={ex.TITULOS} ctx={ctx} />],
    ["texto", "Texto, termos, links e divisor", <Bloco key="x" blocos={ex.TEXTO} ctx={ctx} />, "Termo ciano é só etiqueta; âmbar abre o verbete."],
    ["listas", "Listas", <Bloco key="l" blocos={ex.LISTAS} ctx={ctx} />],
    ["listas-opcoes", "Lista numerada: opções", <OpcoesLista key="lo" />, "Estudo. A mesma lista em cada opção: item curto, negrito de abertura e parágrafo aninhado."],
    ["citacoes", "Citação e exemplo", <Bloco key="q" blocos={ex.CITACOES} ctx={ctx} />],
    ["destaques", "Destaques", <Bloco key="d" blocos={ex.DESTAQUES} ctx={ctx} />],
    ["verbetes", "Verbetes recolhíveis", <Bloco key="v" blocos={ex.VERBETES} ctx={ctx} />],
    ["callouts", "Destaque (callout): opções", <OpcoesCallout key="co" />, "Estudo. Cada opção mostra o destaque com rótulo e o destaque que embrulha um verbete."],
    ["tabela", "Tabela", <Bloco key="ta" blocos={ex.TABELA} ctx={ctx} />],
    ["imagem", "Imagem", <Bloco key="im" blocos={ex.imagem(ARTE)} ctx={ctx} />],
    ["paginas", "Link de página", <Bloco key="p" blocos={ex.PAGINAS} ctx={ctx} />, "Capítulo (número no selo) e subpágina (iniciais)."],
    ["galeria", "Galeria de cards", <Bloco key="g" blocos={ex.galeria(ARTE)} ctx={ctx} />],
    ["busca", "Resultados da busca", <Palco key="r"><Resultados /></Palco>],
    ["vizinhos", "Capítulos vizinhos", <Palco key="vz"><div className="fj-codex__coluna fj-livro-texto"><Vizinhos /></div></Palco>],
    ["menu", "Menu da seleção", <Palco key="m"><div className="fj-livro-menu" role="menu"><button type="button" role="menuitem" className="fj-livro-menu__item">Enviar trecho ao chat</button></div></Palco>],
    ["avisos", "Avisos e estados", (
      <Palco key="a">
        <p className="fj-livro-aviso fj-mono">Carregando o livro…</p>
        <p className="fj-livro-aviso fj-mono">Abrindo capítulo…</p>
        <p className="fj-livro-aviso">O livro ainda não foi sincronizado.</p>
        <p className="fj-livro-aviso" role="status">O destino desta referência ainda não foi identificado.</p>
        <div className="fj-codex__coluna fj-livro-texto"><Blocos blocos={ex.AVISOS} ctx={ctx} /></div>
      </Palco>
    )],
  ];

  return (
    <div className={raiz}>
      <header className="gc-topo">
        <h1>Compêndio · componentes</h1>
        <p>Conteúdo de exemplo. Os cliques mostram o que o livro faria.</p>
        <div className="gc-controles">
          {(["1.5", "1.2"] as const).map((v) => (
            <button key={v} type="button" className="gc-btn" aria-pressed={versao === v} onClick={() => setVersao(v)}>Livro v{v}</button>
          ))}
          <button type="button" className="gc-btn" onClick={() => setLivro(true)}>Abrir o Compêndio real</button>
        </div>
        <nav className="gc-indice" aria-label="Componentes">
          {[...secoes.map(([id, nome]) => [id, nome]), ["ampliada", "Imagem ampliada"], ["celular", "Celular"]].map(([id, nome]) => (
            <a key={id} href={`#${id}`}>{nome}</a>
          ))}
        </nav>
      </header>

      {secoes.map(([id, nome, conteudo, nota]) => (
        <section key={id} id={id} className="gc-secao">
          <h2>{nome}</h2>
          {nota && <p>{nota}</p>}
          {conteudo}
        </section>
      ))}

      <section id="ampliada" className="gc-secao">
        <h2>Imagem ampliada</h2>
        <div className="gc-controles"><button type="button" className="gc-btn" onClick={() => setAmpliada(ARTE)}>Abrir em tela cheia</button></div>
      </section>
      <section id="celular" className="gc-secao" style={{ paddingBottom: 80 }}>
        <h2>Celular</h2>
        <p>Cabeçalho de uma linha, gaveta do índice e barra inferior (abaixo de 768px).</p>
        <iframe className="gc-celular" src="/dev/compendio?peca=celular" title="Compêndio no celular" loading="lazy" />
      </section>

      {ampliada && (
        <div className="fj-mapa-grande fj-livro-ampliada" role="dialog" aria-modal="true" aria-label="Imagem ampliada" onClick={() => setAmpliada(null)}>
          <div className="fj-mapa-grande__topo">
            <span className="fj-mapa-grande__nome">Imagem de exemplo</span>
            <button type="button" className="fj-fechar fj-mapa-grande__fechar">ESC · Fechar</button>
          </div>
          <div className="fj-mapa-grande__area">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ampliada} alt="" className="fj-livro-ampliada__img" />
          </div>
        </div>
      )}
      {livro && <LivroCodex campaignId={null} onClose={() => setLivro(false)} />}
      {aviso && <div className="gc-aviso" role="status">{aviso}</div>}
    </div>
  );
}

/** `solto`: sem o `.fj-livro`, para peças que não dependem dele. */
function Palco({ children, solto = false }: { children: ReactNode; solto?: boolean }) {
  return <div className={`gc-palco fj-livro ${solto ? "" : "fj-codex"}`}>{children}</div>;
}

function Bloco({ blocos, ctx }: { blocos: ex.Blocos; ctx: ContextoLeitura }) {
  return (
    <Palco>
      <div className="fj-codex__leitura">
        <div className="fj-codex__coluna fj-livro-texto"><Blocos blocos={blocos} ctx={ctx} /></div>
      </div>
    </Palco>
  );
}

function Cabecalho({ voltar = false, avisoEnvio }: { voltar?: boolean; avisoEnvio?: string }) {
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState(false);
  return (
    <CabecalhoCodex
      icone={<span className="fj-ch-hex fj-codex-cab__sigla">22</span>}
      kicker={voltar ? (
        <button type="button" className="fj-fechar fj-livro-voltar"><ChevronLeft className="fj-livro-ico" /> Voltar</button>
      ) : "Compêndio · REGRAS"}
      titulo="Condições"
    >
      {avisoEnvio && <span className="fj-mono fj-mono--pequeno fj-mono--am fj-livro-aviso-envio">{avisoEnvio}</span>}
      <input type="search" className={`fj-livro-busca ${aberta ? "fj-livro-busca--aberta" : ""}`} placeholder="Buscar no livro…" aria-label="Buscar no livro" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <button type="button" className="fj-livro-icone fj-livro-so-celular" aria-label="Buscar no livro" onClick={() => setAberta((v) => !v)}>{aberta ? <X /> : <Search />}</button>
      <button type="button" className="fj-livro-icone fj-livro-so-desktop" aria-label="Esconder índice"><PanelLeftClose /></button>
      <button type="button" className="fj-fechar fj-livro-fechar" aria-label="Fechar o livro">
        <span className="fj-livro-so-desktop"><Key k="ESC" /> Fechar</span>
        <span className="fj-livro-so-celular" aria-hidden="true"><X /></span>
      </button>
    </CabecalhoCodex>
  );
}

function Indice({ fechar }: { fechar?: () => void }) {
  const [expandido, setExpandido] = useState(true);
  return (
    <nav className="fj-sem-barra fj-indice fj-livro-indice" aria-label="Índice do livro">
      <div className="fj-livro-indice-topo fj-livro-so-celular">
        <Mono pequeno tom="cy">Índice do livro</Mono>
        <button type="button" className="fj-livro-icone fj-livro-indice-topo__fechar" aria-label="Fechar índice" onClick={fechar}><X /></button>
      </div>
      <div className="fj-indice__grupo">
        <button type="button" className="fj-indice__item">
          <span className="fj-indice__n">00</span><span className="fj-indice__rotulo fj-livro-indice-rotulo">Introdução</span>
        </button>
      </div>
      <div className="fj-indice__grupo">
        <div className="fj-livro-indice-secao"><Mono pequeno tom="am">REGRAS</Mono></div>
        <div className="fj-livro-indice-capitulo">
          <button type="button" className="fj-indice__item fj-indice__item--ativo">
            <span className="fj-indice__n">22</span><span className="fj-indice__rotulo fj-livro-indice-rotulo">Condições</span>
          </button>
          <button type="button" className="fj-livro-indice-capitulo__alternar" aria-expanded={expandido} aria-label="Seções de Condições" onClick={() => setExpandido((v) => !v)}>
            <ChevronRight className="fj-livro-ico" />
          </button>
        </div>
        <div hidden={!expandido}>
          <button type="button" className="fj-indice__sub fj-indice__sub--ativo">Lento</button>
          <button type="button" className="fj-indice__sub">Sangrando</button>
          <button type="button" className="fj-indice__sub fj-livro-indice-subpagina">Subpágina</button>
        </div>
      </div>
    </nav>
  );
}

function Heroi({ ctx, arte, panorama = false, ampliar }: { ctx: ContextoLeitura; arte?: string; panorama?: boolean; ampliar?: (url: string) => void }) {
  return (
    <header className={`fj-codex__heroi fj-livro-heroi ${arte ? "fj-livro-heroi--arte" : ""} ${panorama ? "fj-livro-heroi--panorama" : ""}`}>
      {arte && (
        <div className="fj-livro-heroi__arte">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={arte} alt="" className="fj-codex__heroi-img" />
          <BotaoExpandir onClick={() => ampliar?.(arte)} />
        </div>
      )}
      <div className="fj-codex__heroi-texto">
        {arte ? <Mono tom="am">REGRAS · Capítulo 22</Mono> : (
          <button type="button" className="fj-livro-pai"><ChevronLeft className="fj-livro-ico" />Vertentes</button>
        )}
        <h2 className="fj-codex__heroi-titulo fj-glow">{arte ? "Condições" : "Biótica"}</h2>
        <div className="fj-codex__paragrafos fj-livro-abertura">
          <Blocos blocos={[{ tipo: "paragrafo", texto: [ex.t("Parágrafo de abertura que sobe do corpo para o herói.")] }]} ctx={ctx} />
        </div>
        <button type="button" className="fj-livro-enviar fj-livro-enviar--heroi">Enviar ao chat</button>
      </div>
    </header>
  );
}

function Resultados() {
  const itens = [
    ["Capítulo · 22. Condições", "Condições"],
    ["Verbete · 22. Condições", "Lento"],
    ["Texto · 7. Combate", "…um trecho do texto corrido em volta do que foi buscado…"],
  ];
  return (
    <div className="fj-codex__coluna fj-livro-resultados">
      <Mono pequeno tom="cy">3 resultados</Mono>
      <ul>
        {itens.map(([meta, titulo]) => (
          <li key={meta}>
            <button type="button" className="fj-livro-resultado">
              <span className="fj-mono fj-mono--pequeno">{meta}</span>
              <span className="fj-livro-resultado__titulo">{titulo}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Vizinhos() {
  return (
    <nav className="fj-livro-vizinhos" aria-label="Capítulos vizinhos">
      <button type="button" className="fj-livro-vizinho">
        <Mono pequeno><ChevronLeft className="fj-livro-ico" />Anterior</Mono><span>7. Combate</span>
      </button>
      <button type="button" className="fj-livro-vizinho fj-livro-vizinho--proximo">
        <Mono pequeno>Próximo<ChevronRight className="fj-livro-ico" /></Mono><span>23. Exemplo</span>
      </button>
    </nav>
  );
}
