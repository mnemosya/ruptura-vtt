"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { CLASSES_ACERVO, dossieClasse, type DossieClasse, type RankDossie } from "../acervo/classes";
import { useClassePublicada } from "../../../../../ficha/_console/useClassePublicada";
import { vertentePorNome } from "../acervo/vertentes";
import { BotaoCodex, BotaoEscolha, CabecalhoCodex, IndiceCodex, RuleText, SecHead, Shell, useAtalhoCodex, useIndiceAtivo, type ItemIndice } from "../Codex";
import { Mono } from "../ui";
import { CartaoDossie } from "./CartaoDossie";
import type { DraftV12 } from "../../../../../../lib/rulesetV12";

const meta = (id: string) => CLASSES_ACERVO.find((c) => c.id === id) ?? CLASSES_ACERVO[0];

function Feats({ rank, accent }: { rank: RankDossie; accent?: boolean }) {
  return (
    <div className="fj-feats">
      {rank.feats.map((f) => (
        <article key={f.n}>
          <h5 className={`fj-feats__nome ${accent ? "fj-feats__nome--am" : ""}`}>{f.n}</h5>
          <RuleText text={f.d} className="fj-texto-leitura" />
        </article>
      ))}
    </div>
  );
}

function Sinergia({ id }: { id: string }) {
  return (
    <div className="fj-sinergia">
      {meta(id).dossie.syn.map((s) => {
        const v = vertentePorNome(s.v);
        return (
          <div key={s.v} title={s.d} className="fj-sinergia__linha">
            <span className="fj-sinergia__nome">{s.v}</span>
            <span className="fj-sinergia__pips" aria-label={`${s.n} de 5`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className="fj-losango" style={i < s.n && v ? { background: v.cor } : undefined} />
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Assumir({ id, d, escolher }: { id: string; d: DraftV12; escolher: (slug: string) => void }) {
  const on = d.classeSlug === id;
  return <BotaoEscolha on={on} onClick={() => escolher(id)}>{on ? `✓ ${meta(id).nome} assumida` : "Assumir classe"}</BotaoEscolha>;
}

export function ClasseLateral({ d, escolher, id, pericias }: { d: DraftV12; escolher: (slug: string) => void; id: string; pericias: { id: string; nome: string }[] }) {
  const [open, setOpen] = useState(false);
  const c = meta(id), dos = c.dossie, on = d.classeSlug === id;
  const top = [...dos.syn].sort((a, z) => z.n - a.n).filter((s) => s.n === 5);
  useAtalhoCodex(() => setOpen(true));

  return (
    <>
      <CartaoDossie
        arte={c.arte}
        posicaoArte="top"
        kicker={`Classe · ${c.sigla}`}
        nome={c.nome}
        on={on}
        selo={on ? "Selecionada" : "Visualizando"}
        frase={c.frase}
        linhas={[
          { rotulo: "Papel", valor: dos.role },
          {
            rotulo: "Afinidade máxima",
            valor: (
              <span className="fj-lado__afinidades">
                {top.map((s) => {
                  const v = vertentePorNome(s.v);
                  return <span key={s.v} className="fj-lado__afinidade"><span className="fj-losango" style={v ? { background: v.cor } : undefined} />{s.v}</span>;
                })}
              </span>
            ),
          },
          { rotulo: "Subclasses · Ranking E", valor: dos.subs.map((s) => s.n).join(" · ") },
        ]}
        codex={
          <div className="fj-lado__codex">
            <BotaoCodex kicker={`Dossiê · ${c.nome}`} titulo="Ler códex completo" onOpen={() => setOpen(true)} />
          </div>
        }
      />

      {open && createPortal(
        <Shell rotulo={`Códex de ${c.nome}`} onClose={() => setOpen(false)}>
          <CodexClasse id={id} d={d} escolher={escolher} pericias={pericias} onClose={() => setOpen(false)} />
        </Shell>, document.body)}
    </>
  );
}

function CodexClasse({ id, d: rascunho, escolher, pericias, onClose }: { id: string; d: DraftV12; escolher: (slug: string) => void; pericias: { id: string; nome: string }[]; onClose: () => void }) {
  const c = meta(id);
  const publicado = useClassePublicada(id);
  const d = publicado ? dossieClasse(publicado.classe, publicado.subclasses) : c.dossie;
  const nomePericia = (slug: string) => pericias.find((pericia) => pericia.id === slug)?.nome ?? slug;
  const { scroller, active, go } = useIndiceAtivo(id);
  const toc: ItemIndice[] = [
    { k: "visao", label: "Visão geral" },
    { k: "criacao", label: "Criação" },
    { k: "prog", label: "Progressão", kids: d.feats.filter((r) => r.feats.length).map((r) => ({ k: `r-${r.r}`, label: `${r.r} · ${r.feats[0].n}` })) },
    { k: "subs", label: "Subclasses", kids: d.subs.map((s) => ({ k: `s-${s.n}`, label: s.n })) },
  ];

  return (
    <div className="fj-borda fj-ch fj-codex">
      <div className="fj-ch fj-vidro fj-codex__corpo">
        <CabecalhoCodex icone={<span className="fj-ch-hex fj-codex-cab__sigla">{c.sigla}</span>} kicker="Dossiê de classe · Códex" titulo={c.nome} onClose={onClose}>
          <Assumir id={id} d={rascunho} escolher={escolher} />
        </CabecalhoCodex>
        <div className="fj-codex__grade">
          <IndiceCodex toc={toc} active={active} go={go} />

          <div ref={scroller} className="fj-codex__leitura">
            <section id="visao" data-sec className="fj-codex__heroi">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.arte} alt="" className="fj-codex__heroi-img fj-codex__heroi-img--topo" />
              <div className="fj-codex__heroi-texto">
                <Mono tom="am">Papel principal · {d.role}</Mono>
                <h2 className="fj-codex__heroi-titulo fj-glow">{c.nome}</h2>
                <div className="fj-codex__paragrafos">{d.intro.map((p, i) => <p key={i}>{p}</p>)}</div>
                <p className="fj-codex__secundario">Papéis secundários — <span>{d.sec}</span></p>
              </div>
            </section>

            <div className="fj-codex__coluna">
              <section id="criacao" data-sec className="fj-codex__secao">
                <SecHead n="02" t="Criação" />
                <h4 className="fj-codex__sub">Perícias de especialidade</h4>
                <p className="fj-texto-leitura">{d.skills3.map(nomePericia).join(" · ")}</p>
                <h4 className="fj-codex__sub fj-codex__sub--espaco">Sinergia com Vertentes</h4>
                <Sinergia id={id} />
                <p className="fj-codex__dica">A Vertente Primária é livre — a sinergia só indica o quanto ela conversa com a classe.</p>
              </section>

              <section id="prog" data-sec className="fj-codex__secao fj-codex__secao--fio">
                <SecHead n="03" t="Progressão" />
                {d.feats.map((r) => (
                  <div key={r.r} id={`r-${r.r}`} data-sec className="fj-rank">
                    <div className="fj-rank__trilho">
                      <span className={`fj-ch-hex fj-rank__hex ${r.r === "F" ? "fj-rank__hex--atual" : ""}`}>{r.r}</span>
                      <span className="fj-rank__fio" />
                    </div>
                    <div className="fj-rank__conteudo">
                      <p className="fj-rank__lead">{r.lead}</p>
                      {r.feats.length > 0 && <Feats rank={r} accent={r.r === "F"} />}
                    </div>
                  </div>
                ))}
              </section>

              <section id="subs" data-sec className="fj-codex__secao fj-codex__secao--fio">
                <SecHead n="04" t="Subclasses" />
                <p className="fj-codex__dica fj-codex__dica--antes">Escolhida ao alcançar o Ranking E. Aqui é só reconhecimento.</p>
                {d.subs.map((s) => (
                  <div key={s.n} id={`s-${s.n}`} data-sec className="fj-subclasse">
                    <div className="fj-ch-l fj-subclasse__cab">
                      <h3 className="fj-subclasse__nome">{s.n}</h3>
                      <p className="fj-subclasse__tag">{s.tag}</p>
                    </div>
                    <div className="fj-texto-leitura fj-subclasse__lore">{s.lore.split(/\n\s*\n/).map((paragrafo, i) => <p key={i}>{paragrafo}</p>)}</div>
                    {s.ranks.map((r) => (
                      <div key={r.r} className="fj-subclasse__rank">
                        <Mono tom="cy">Ranking {r.r}</Mono>
                        <div className="fj-subclasse__feats"><Feats rank={r} /></div>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
