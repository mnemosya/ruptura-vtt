"use client";

import { textoDaCondicao } from "@/features/vtt/combate/condicoes";
import { useState, type CSSProperties } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { FAMILIAS_CONDICAO, visualDaCondicao } from "../condicoesVisual";
import type { ConsoleApi } from "@/features/ficha/console/types";
import { ArteJanela, JanelaFicha } from "./JanelaFicha";

type Regra = ConsoleApi["condicoesDisponiveis"][number];

const TIPO_DANO: Record<string, string> = { igneo: "Ígneo", fisico: "Físico", toxico: "Tóxico", eletrico: "Elétrico", criogenico: "Criogênico", psiquico: "Psíquico", arcano: "Arcano" };
const ALVO_TAG: Record<string, string> = { luta: "Luta", mobilidade: "Mobilidade", reflexos: "Reflexos", vigor: "Vigor", percepcao: "Percepção", pontaria: "Pontaria", finesse: "Finesse" };
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : xs[0] ?? "");
const maiuscula = (t: string) => t.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

type EfeitoNivel = { rotulo: string; valor: string; tipo?: string; sob?: string; pequeno?: boolean };

/** O efeito no nível atual, lido do `payload_automacao.efeitos` da Biblioteca. */
function efeitosDoNivel(efeitos: Record<string, unknown>[] | undefined, nivel: number): EfeitoNivel[] {
  const porNivel = (m: unknown) => {
    if (!m || typeof m !== "object") return undefined;
    const r = m as Record<string, unknown>;
    const chaves = Object.keys(r).map(Number).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);
    const k = chaves.filter((n) => n <= nivel).pop() ?? chaves[0];
    return k == null ? undefined : r[String(k)];
  };
  const out: EfeitoNivel[] = [];
  let modificador = false;
  for (const e of efeitos ?? []) {
    if (e.tipo === "dano_fim_de_rodada") {
      const v = porNivel(e.dano_por_nivel);
      if (typeof v === "string") out.push({ rotulo: "Dano", valor: v, tipo: TIPO_DANO[String(e.tipo_dano)] ?? maiuscula(String(e.tipo_dano ?? "")) });
    } else if (e.tipo === "teste_fim_de_rodada" && e.falha && typeof e.falha === "object") {
      const falha = e.falha as Record<string, unknown>;
      const v = porNivel(falha.dano_por_nivel);
      const res = (e.resistencia ?? {}) as { pericia?: string; cd?: number };
      if (typeof v === "string") out.push({ rotulo: "Dano", valor: v, tipo: TIPO_DANO[String(falha.tipo_dano)] ?? maiuscula(String(falha.tipo_dano ?? "")), sob: res.pericia ? `${maiuscula(res.pericia)} CD ${res.cd ?? ""}`.trim() : undefined });
    } else if (e.tipo === "deslocamento_por_nivel") {
      const v = porNivel(e.valor_por_nivel);
      if (typeof v === "number") out.push({ rotulo: "Deslocamento", valor: v === 0.5 ? "Metade" : String(v), pequeno: true });
    } else if (e.tipo === "modificador" && !modificador) {
      const v = porNivel(e.valor_por_nivel);
      if (typeof v === "number") {
        modificador = true;
        const tags = Array.isArray(e.alvo_tags) ? (e.alvo_tags as string[]) : [];
        const sob = tags.includes("visao") ? "Testes que dependem de visão" : lista(tags.map((t) => ALVO_TAG[t] ?? maiuscula(t)));
        out.push({ rotulo: "Desvantagem", valor: v < 0 ? `−${Math.abs(v)}` : `+${v}`, sob: sob || undefined, pequeno: true });
      }
    }
  }
  return out;
}

/**
 * Detalhe de uma condição. Ativa: − e + do nível e Remover. Prévia (a
 * partir de Adicionar condição): Selecionar / Desmarcar.
 */
export function CondicaoDetalheJanela({ slug, nome, regra, nivel, ativa, editavel, onNivel, onRemover, previa, onFechar }: {
  slug: string | null | undefined;
  nome: string;
  regra?: Regra;
  nivel: number;
  ativa: boolean;
  editavel: boolean;
  onNivel?: (nivel: number) => void;
  onRemover?: () => void;
  /** Aberto a partir da escolha: o rodapé marca/desmarca a seleção. */
  previa?: { selecionada: boolean; bloqueada: boolean; rotulo: string; onAlternar: () => void };
  onFechar: () => void;
}) {
  const v = visualDaCondicao(slug);
  const familia = FAMILIAS_CONDICAO.find((f) => (f.slugs as readonly string[]).includes(slug ?? ""));
  const max = regra?.nivel_maximo ?? 1, daMesa = textoDaCondicao(slug ?? "", nivel);
  const texto = regra?.descricao_longa || regra?.descricao_curta || (daMesa && `${daMesa.faz} ${daMesa.sai}`) || "A Biblioteca não tem o texto desta condição.";
  const efeitos = efeitosDoNivel(regra?.efeitos, nivel);
  const acoes = (regra?.acoes ?? []).map((a) => ({ nome: maiuscula(a.acao), custo: a.custo_pa }));
  const temLinhas = max > 1 || efeitos.length > 0 || acoes.length > 0;
  const edNivel = editavel && ativa && !previa && !!onNivel;
  return (
    <JanelaFicha
      titulo={nome}
      tom={v.cor}
      largura={440}
      classe="pf-cond-det"
      sub={[<span key="f" className="pf-tag" style={{ color: v.cor }}>{familia?.nome ?? "Condição"}</span>]}
      onFechar={onFechar}
      arte={
        <ArteJanela ident={[<span key="c" className="pf-tag hx-dim">Condição</span>, ...(max > 1 ? [<><span className="pf-tag hx-dim">Nível</span><b style={{ color: v.cor }}>{nivel}</b></>] : [])]}>
          <span className="pf-heroi-ic"><v.Icone size={34} strokeWidth={2} aria-hidden="true" /></span>
        </ArteJanela>
      }
      rodape={previa ? (
        <button type="button" className={previa.selecionada ? "botao botao--outline botao--neutro" : "botao"} disabled={previa.bloqueada} onClick={previa.onAlternar}>{previa.rotulo}</button>
      ) : editavel && onRemover ? (
        <button type="button" className="botao botao--vermelho" onClick={onRemover}>Remover condição</button>
      ) : undefined}
    >
      <p className="pf-desc">{texto}</p>
      {temLinhas && (
        <div className="pf-linhas">
          {max > 1 && (
            <div><span className="pf-tag hx-dim">Nível</span>
              <span className="pf-passo">
                {edNivel && <button type="button" aria-label="Diminuir nível" disabled={nivel <= 1} onClick={() => onNivel!(nivel - 1)}><Minus size={10} strokeWidth={2.5} /></button>}
                <span>{nivel}<small className="pf-nivel-max">/{max}</small></span>
                {edNivel && <button type="button" aria-label="Aumentar nível" disabled={nivel >= max} onClick={() => onNivel!(nivel + 1)}><Plus size={10} strokeWidth={2.5} /></button>}
              </span>
            </div>
          )}
          {efeitos.map((e, i) => (
            <div key={i}>
              <span className="pf-ef"><span className="pf-tag hx-dim">{e.rotulo}</span></span>
              <span className="pf-ef-col">
                <span className="pf-ef-val"><b data-pequeno={e.pequeno ? "" : undefined}>{e.valor}</b>{e.tipo && <span>{e.tipo}</span>}</span>
                {e.sob && <small>{e.sob}</small>}
              </span>
            </div>
          ))}
          {acoes.length > 0 && (
            <div><span className="pf-tag hx-dim">Ação</span>
              <span className="pf-badges">{acoes.map((a) => <span key={a.nome} className="pf-badge">{a.nome}{a.custo != null && <b>{a.custo} PA</b>}</span>)}</span>
            </div>
          )}
        </div>
      )}
    </JanelaFicha>
  );
}

/** Adicionar condição: medalhas por família, seleção múltipla; tocar abre a prévia por cima. */
export function AdicionarCondicaoJanela({ disponiveis, ativas, onAplicar, onFechar }: {
  disponiveis: Regra[];
  /** slug → nível de cada condição ativa. */
  ativas: Map<string, number>;
  onAplicar: (condicoes: Regra[]) => void;
  onFechar: () => void;
}) {
  const [sel, setSel] = useState<string[]>([]);
  const [previa, setPrevia] = useState<string | null>(null);
  const regraDe = (slug: string) => disponiveis.find((c) => c.slug === slug);
  const familias = FAMILIAS_CONDICAO.map((f) => ({ ...f, itens: f.slugs.map(regraDe).filter((c): c is Regra => !!c) })).filter((f) => f.itens.length > 0);
  const nAtivas = ativas.size;
  const regraPrevia = previa ? regraDe(previa) : undefined;
  return (
    <>
      <JanelaFicha
        titulo="Adicionar condição"
        largura={620}
        classe="pf-add-cond"
        sub={[<span key="a" className="pf-tag hx-dim">{nAtivas === 0 ? "Nenhuma ativa" : nAtivas === 1 ? "1 ativa" : `${nAtivas} ativas`}</span>]}
        onFechar={onFechar}
        rodape={
          <div className="pf-rod-aplicar">
            <span className="pf-tag hx-dim">{sel.length ? sel.map((s) => regraDe(s)?.nome ?? s).join(", ") : "Nenhuma selecionada"}</span>
            <button type="button" className="botao botao--neutro" disabled={sel.length === 0} onClick={() => onAplicar(sel.map(regraDe).filter((c): c is Regra => !!c))}>Aplicar</button>
          </div>
        }
      >
        {familias.map((f) => (
          <section key={f.id} className="pf-fam" style={{ "--c": f.cor, "--f": f.fundo } as CSSProperties}>
            <div className="pf-cab" style={{ "--k": f.cor } as CSSProperties}><b /><h3>{f.nome}</h3><i /></div>
            <div className="pf-runas" role="listbox" aria-multiselectable="true" aria-label={f.nome}>
              {f.itens.map((c) => {
                const n = ativas.get(c.slug), max = c.nivel_maximo ?? 1, selecionada = sel.includes(c.slug);
                const Icone = visualDaCondicao(c.slug).Icone;
                return (
                  <button key={c.slug} type="button" className="pf-runa" role="option" aria-selected={selecionada}
                    aria-label={`${c.nome}${n != null ? `, ativa${max > 1 ? ` nível ${n}` : ""}` : ""}`} onClick={() => setPrevia(c.slug)}>
                    <span className="pf-medalha">
                      <Icone size={22} strokeWidth={2} aria-hidden="true" />
                      {n != null && <span className="pf-fita">{max > 1 ? `${n}/${max}` : "Ativa"}</span>}
                      {selecionada && <span className="pf-marca"><Check size={9} strokeWidth={3} aria-hidden="true" /></span>}
                    </span>
                    <span className="pf-rnome">{c.nome}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </JanelaFicha>
      {previa && (() => {
        const n = ativas.get(previa), max = regraPrevia?.nivel_maximo ?? 1, naSel = sel.includes(previa), ativa = n != null;
        return (
          <CondicaoDetalheJanela slug={previa} nome={regraPrevia?.nome ?? previa} regra={regraPrevia} nivel={n ?? 1} ativa={ativa} editavel={false}
            previa={{
              selecionada: naSel,
              bloqueada: !naSel && ativa && max <= 1,
              rotulo: naSel ? "Desmarcar" : ativa && max > 1 ? "Selecionar · +1 nível" : ativa ? "Já ativa" : "Selecionar",
              onAlternar: () => { setSel(naSel ? sel.filter((x) => x !== previa) : [...sel, previa]); setPrevia(null); },
            }}
            onFechar={() => setPrevia(null)} />
        );
      })()}
    </>
  );
}
