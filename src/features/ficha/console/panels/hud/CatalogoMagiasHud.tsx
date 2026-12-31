"use client";

import { useState } from "react";
import { Search, X, Check } from "lucide-react";
import { oxanium } from "@/styles/oxanium";
import { Faixa, Glifo, Leitura, Titulo, VERTENTES_HUD, acaoDaMagia, type MagiaHud } from "./MagiasHud";
import { faltaPreRequisito, faltamNaEscolha, magiaCabeNaEscolha } from "@/lib/character";
import { abertas, BandejaMagias, corDaEscolha, daVertente, doRanking, faltam, IcoRanking, rotuloRanking, type EscolhasHud } from "./EscolhaMagias";
import "./catalogo-magias.css";

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Props = {
  magias: MagiaHud[];
  aprendidas: Set<string>;
  niveis: Record<string, number | null | undefined>;
  mana: { atual: number; max: number };
  somenteLeitura?: boolean;
  /** Magias a aprender: vagas no topo, "+N" na lateral e o recorte do que cabe. Ausente = catálogo simples. */
  aprender?: EscolhasHud & { chaveInicial: string | null; pericias: Record<string, number | undefined> };
  /** `"ranking"` quando a vaga aberta é a do Ranking. */
  onAprender: (slug: string, escolha?: "ranking") => void;
  onDesfazer?: (slug: string) => void;
  onFechar: () => void;
};

export function CatalogoMagiasHud({ magias, aprendidas, niveis, mana, somenteLeitura, aprender, onAprender, onDesfazer, onFechar }: Props) {
  const escolhas = aprender?.escolhas ?? [];
  const conhecidas = aprender?.conhecidas ?? [];
  /* escolha aberta (as vagas do topo); continua na tela depois de completa, para dar para desfazer */
  const [chave, setChave] = useState<string | null>(aprender?.chaveInicial ?? null);
  const escolha = escolhas.find(e => e.chave === chave) ?? null;
  const noRanking = escolha?.tipo === "ranking";
  const [soQueCabem, setSoQueCabem] = useState(true);
  const [novas, setNovas] = useState<ReadonlySet<string>>(new Set());
  /* abre na vertente da escolha; sem escolha, em "Todas" ("" = todas as vertentes) */
  const [vertente, setVertente] = useState<string>(escolha?.vertente ?? "");
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [detalheAberto, setDetalheAberto] = useState(false);
  /* "" = todas as vertentes; a busca fica no recorte selecionado. */
  const todas = vertente === "";
  const definicao = VERTENTES_HUD.find(v => v.id === vertente) ?? null;
  const vertDe = (m: MagiaHud) => VERTENTES_HUD.find(v => v.id === m.vertente) ?? VERTENTES_HUD[0];
  const niveisFicha = Object.fromEntries(Object.entries(niveis).map(([id, n]) => [id, n ?? 0]));
  const visiveis = magias.filter(m => (noRanking ? conhecidas.includes(m.vertente) : todas || m.vertente === vertente)
    && (!escolha || !soQueCabem || magiaCabeNaEscolha(escolha, m, { niveis_vertente: niveisFicha })) && normalizar(m.nome).includes(normalizar(busca)))
    .sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome, "pt-BR"));
  /* no Ranking a lista vai por Vertente e nível; fora dele, só por nível */
  const grupos = (noRanking ? conhecidas : [null]).flatMap(grupo => [...new Set(visiveis.map(m => m.nivel))].map(nivel => ({
    grupo, nivel, itens: visiveis.filter(m => m.nivel === nivel && (!grupo || m.vertente === grupo)),
  }))).filter(g => g.itens.length);
  const emOrdem = grupos.flatMap(g => g.itens);
  /* sem o pré-requisito não se aprende, com ou sem escolha aberta */
  const semRequisito = (m: MagiaHud) => !!aprender && !aprendidas.has(m.slug) && faltaPreRequisito(m.preRequisito, aprender.pericias);
  const alvo = visiveis.find(m => m.slug === selecionada) ?? (escolha && emOrdem.find(m => !aprendidas.has(m.slug) && !semRequisito(m))) ?? emOrdem[0] ?? null;
  const aprendida = !!alvo && aprendidas.has(alvo.slug);
  const desfazivel = aprendida && !!onDesfazer && (escolha?.slugs.includes(alvo.slug) || novas.has(alvo.slug));
  const proxima = abertas(escolhas).find(e => e.chave !== chave) ?? null;
  const rankings = noRanking && !doRanking(escolhas).length ? [escolha] : doRanking(escolhas);
  const irPara = (vert: string, proximaChave: string | null) => { setVertente(vert); setChave(proximaChave); setSoQueCabem(true); setSelecionada(null); setDetalheAberto(false); };
  const irParaEscolha = (c: string) => irPara(escolhas.find(e => e.chave === c)?.vertente ?? "", c);
  const aprenderMagia = (slug: string) => { setSelecionada(slug); setNovas(n => new Set(n).add(slug)); onAprender(slug, noRanking && faltamNaEscolha(escolha) > 0 ? "ranking" : undefined); };
  const escolher = (slug: string) => { setSelecionada(slug); setDetalheAberto(true); };

  return <div className={`hx cm-janela ${oxanium.variable}`} data-detalhe={detalheAberto || undefined} style={{ ["--cm-cor" as string]: !todas && definicao ? definicao.c : "#00d4ff" }}>
    <header className="cm-cabecalho">
      <div><span className="hx-mono cm-sobretitulo">// Arquivo de magias</span><h2 className="hx-display">Catálogo de magias<span>.</span></h2></div>
      <button type="button" className="hx-fechar-quad cm-fechar" onClick={onFechar} aria-label="Fechar catálogo de magias"><X size={16} aria-hidden="true" /></button>
    </header>
    {escolha && <BandejaMagias escolha={escolha} conhecidas={conhecidas} magias={magias} proxima={proxima} onDesfazer={slug => onDesfazer?.(slug)} onProxima={irParaEscolha} onFechar={onFechar} />}
    <div className="cm-corpo">
      <nav className="cm-vertentes" aria-label="Vertentes de magia">
        {rankings.length > 0 && <>
          <button type="button" className="cm-vertente" style={{ ["--cm-item-cor" as string]: "#00d4ff" }} aria-pressed={noRanking} onClick={() => irParaEscolha(noRanking ? escolha.chave : rankings[0].chave)}>
            <span className="cm-fio" /><IcoRanking /><span>{rotuloRanking(rankings)}</span>{faltam(rankings) > 0 && <span className="mp-resta">+{faltam(rankings)}</span>}
          </button>
          <div className="mp-nav-div" />
        </>}
        <button type="button" className="cm-vertente" style={{ ["--cm-item-cor" as string]: "#00d4ff" }} aria-pressed={todas && !noRanking} onClick={() => irPara("", null)}>
          <span className="cm-fio" /><svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true"><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" /></svg><span>Todas</span><small>{magias.length}</small>
        </button>
        {VERTENTES_HUD.map(v => <button key={v.id} type="button" className="cm-vertente" style={{ ["--cm-item-cor" as string]: v.c }} data-fora={(noRanking && !conhecidas.includes(v.id)) || undefined} aria-pressed={vertente === v.id} onClick={() => irPara(v.id, escolha?.vertente === v.id ? escolha.chave : daVertente(escolhas, v.id)[0]?.chave ?? null)}>
          <span className="cm-fio" /><Glifo v={v} tam={18} /><span>{v.nome}</span>{faltam(daVertente(escolhas, v.id)) > 0 ? <span className="mp-resta">+{faltam(daVertente(escolhas, v.id))}</span> : <small>{magias.filter(m => m.vertente === v.id).length}</small>}
        </button>)}
      </nav>
      <div className="cm-catalogo">
        <div className={`cm-busca-faixa${escolha ? " mp-busca-linha" : ""}`} style={escolha ? { ["--k" as string]: corDaEscolha(escolha) } : undefined}><label className="cm-busca"><Search size={15} strokeWidth={1.6} aria-hidden="true" /><input type="search" value={busca} onChange={e => { setBusca(e.target.value); setDetalheAberto(false); }} placeholder={noRanking ? "Buscar nas suas Vertentes…" : todas ? "Buscar em todas as magias…" : `Buscar em ${definicao?.nome ?? "magias"}…`} aria-label="Buscar magia" /></label>
          {escolha && <div className="mp-filtro" role="group" aria-label="Magias exibidas">
            <button type="button" aria-pressed={soQueCabem} onClick={() => setSoQueCabem(true)}>{noRanking ? "Posso aprender" : escolha.nivel === 1 ? "Nível 1" : `Até nível ${escolha.nivel}`}</button>
            <button type="button" aria-pressed={!soQueCabem} onClick={() => setSoQueCabem(false)}>Todos</button>
          </div>}
        </div>
        <div className="cm-lista">
          {grupos.map(({ grupo, nivel, itens }) => { const def = grupo ? VERTENTES_HUD.find(v => v.id === grupo) : todas ? null : definicao; return <section key={`${grupo}${nivel}`} style={grupo ? { ["--cm-cor" as string]: def?.c } : undefined}>
            <div className="cm-secao">{def && <Glifo v={def} tam={16} />}<span className="hx-display">{def ? `${def.nome} · ` : ""}Nível {nivel}</span><small>{itens.length}</small><span className="cm-traco" /></div>
            <div className="cm-grade">{itens.map(m => <button key={m.slug} type="button" className="cm-carta" data-escolhida={escolha?.slugs.includes(m.slug) || undefined} data-sem={semRequisito(m) || undefined} style={{ ["--cm-cor" as string]: vertDe(m).c }} aria-pressed={alvo?.slug === m.slug} onClick={() => escolher(m.slug)}>
              <span className="cm-carta-arte"><Glifo v={vertDe(m)} tam={30} /></span>
              <span className="cm-carta-info"><strong className="hx-display">{m.nome}</strong><span className="cm-carta-meta">{m.tipo || vertDe(m).nome} <span>{semRequisito(m) ? <span className="mp-exige">Exige {m.preRequisito}</span> : escolha?.slugs.includes(m.slug) ? <><Check size={12} aria-hidden="true" /> Escolhida</> : aprendidas.has(m.slug) ? <><Check size={12} aria-hidden="true" /> Aprendida</> : `${m.mana ?? "—"} mana · ${acaoDaMagia(m).valor}${acaoDaMagia(m).unidade ? ` ${acaoDaMagia(m).unidade}` : ""}`}</span></span></span>
            </button>)}</div>
          </section>; })}
          {!visiveis.length && <p className="cm-vazio">{magias.length ? busca ? `Nenhuma magia ${todas ? "" : `de ${definicao?.nome} `}corresponde à busca.` : "Nenhuma magia nesta vertente." : "Catálogo sem magias publicadas."}</p>}
        </div>
      </div>
      <aside className="cm-detalhe" aria-label="Detalhes da magia">
        {alvo ? <>
          <div className="cm-detalhe-voltar"><button type="button" onClick={() => setDetalheAberto(false)}>← Voltar ao catálogo</button></div>
          <div className="cm-detalhe-conteudo" key={alvo.slug}>
            <Faixa m={alvo} nivel={niveis[alvo.vertente]} />
            <Titulo m={alvo} />
            <div className="cm-leitura"><Leitura m={alvo} mana={mana} /></div>
          </div>
          <div className="cm-rodape">
            {somenteLeitura ? <p className="cm-estado">Somente leitura</p> : desfazivel
              ? <button type="button" className="botao botao--outline botao--neutro botao--largo cm-aprender" onClick={e => { if (e.detail < 2) onDesfazer!(alvo.slug); }}>Desfazer</button>
              : <button type="button" className="botao botao--solid botao--laranja botao--largo cm-aprender" disabled={aprendida || semRequisito(alvo)} onClick={() => aprenderMagia(alvo.slug)}>{aprendida ? "Aprendida" : semRequisito(alvo) ? `Exige ${alvo.preRequisito}` : "Aprender magia"}</button>}
            {alvo.bloqueada && !aprendida && <p className="cm-aviso">Nível da vertente insuficiente para conjurar esta magia.</p>}
          </div>
        </> : <p className="cm-vazio">Selecione uma magia para ver seus detalhes.</p>}
      </aside>
    </div>
  </div>;
}
