"use client";

import { Fragment, type CSSProperties, type ReactNode } from "react";
import { Eye, Lock, Minus, Plus, Users } from "lucide-react";
import "@/features/vtt/tema/janelas-f.css";
import type { TableLogVisibility } from "@/lib/table";
import { RollButton, VISIBILIDADES } from "@/features/vtt/dados3d/ResultadoRolagem";
import { TextoComRegras } from "../../TextoComRegras";
import { JanelaFicha } from "./JanelaFicha";

const ICONE_VISIB: Record<TableLogVisibility, ReactNode> = {
  public: <Users size={15} strokeWidth={1.8} />,
  private: <Lock size={15} strokeWidth={1.8} />,
  gm: <Eye size={15} strokeWidth={1.8} />,
};

/** Cor de cada atributo (tokens `.pf`). */
export const corDoAtributo = (id: string) => `var(--pf-${id}, var(--hx-cy))`;

const sinal = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export type ParteFormula = { rotulo: string; valor: string; cor?: string; menos?: boolean };

/**
 * Janela de rolagem da aba Personagem (prancheta R3): fórmula, escolha
 * de atributo/defesa, modificador, CD, quem vê e o botão de carga do
 * VTT. A regra e os dados 3D continuam no `PainelRolagem`.
 */
export function RolagemJanela(p: {
  titulo: string;
  cor: string;
  sub: ReactNode[];
  onFechar: () => void;
  /** Teste de Colapso. `troca`: o Dado Normal falhou e o de Sobrecarga passa. */
  colapso?: {
    dados: string; alvo: { rotulo: string; valor: number }; descricao: string; resultado?: { dado: number; total: number | null; ok: boolean; texto: string };
    troca?: { normal: number; sobrecarga: number; preco: string; ocupada: boolean; onEscolher: (usar: boolean) => void };
  };
  formula?: { partes: ParteFormula[]; total: string };
  /** Teste já rolado, na ficha aberta sobre Personagens (sem o chat da mesa ao lado). */
  resultado?: { dados: number[]; maior: number; total: number; cor: string; texto?: string };
  /** Botões de escolha logo acima da fórmula (tipos de defesa). */
  defesas?: { id: string; nome: string; dica: string; sel: boolean; escolher: () => void }[];
  /** Como atacar com a arma (corpo a corpo ou arremesso). */
  modos?: { id: string; nome: string; sel: boolean; escolher: () => void }[];
  /** Perícia do Resistir. */
  resistir?: { id: string; nome: string; valor: number; sel: boolean; escolher: () => void }[];
  atributos?: { id: string; nome: string; valor: number; sel: boolean; escolher: () => void }[];
  reacao?: { texto: string; sem: boolean };
  /** Linhas da visibilidade marcada no token, acima do Modificador. */
  visibilidadeDoToken?: ReactNode;
  mods: number; setMods: (n: number) => void;
  cd: number | null; setCd: (n: number | null) => void;
  visibilidade?: { valor: TableLogVisibility; ehNarrador: boolean; mudar: (v: TableLogVisibility) => void };
  avisos: ReactNode[];
  contra?: { contra: string; critico: string };
  descricao?: string;
  extra?: ReactNode;
  erro?: string | null;
  rolar: { pode: boolean; detalhe: string; onRoll: (forca: number) => void; onCarga: (c: number) => void };
}) {
  const opcoesVisib = p.visibilidade ? VISIBILIDADES.filter((o) => o.v !== "gm" || p.visibilidade!.ehNarrador) : [];
  const quemVe = p.visibilidade && (
    <div className="jf-grupo pf-quem-ve" style={{ "--jf-acento": p.cor } as CSSProperties}>
      <span className="jf-rot">Quem vê</span>
      <div className="jf-tiles" role="group" aria-label="Quem vê o resultado" style={{ "--jf-n": opcoesVisib.length } as CSSProperties}>
        {opcoesVisib.map((o) => (
          <button key={o.v} type="button" className="jf-tile" aria-pressed={p.visibilidade!.valor === o.v} onClick={() => p.visibilidade!.mudar(o.v)}>
            {ICONE_VISIB[o.v]}<span>{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
  const feito = !!(p.colapso?.resultado || p.resultado);
  return (
    <JanelaFicha
      titulo={p.titulo}
      acento={p.cor}
      sub={p.sub}
      onFechar={p.onFechar}
      rodape={feito
        ? <button type="button" className="botao botao--neutro" onClick={p.onFechar}>Fechar</button>
        : <RollButton label="Rolar" variante="ficha" detalhe={p.rolar.detalhe} disabled={!p.rolar.pode} onRoll={p.rolar.onRoll} onChargeChange={p.rolar.onCarga} />}
    >
      {p.defesas && (
        <div className="pf-escolha pf-def" role="group" aria-label="Tipo de defesa">
          {p.defesas.map((d) => (
            <button key={d.id} type="button" className="pf-opcao" style={{ "--c": p.cor } as CSSProperties} aria-pressed={d.sel} title={d.dica} onClick={d.escolher}><span>{d.nome}</span></button>
          ))}
        </div>
      )}
      {p.modos && !p.resultado && (
        <div className="pf-escolha pf-def" role="group" aria-label="Como atacar">
          {p.modos.map((m) => (
            <button key={m.id} type="button" className="pf-opcao" style={{ "--c": p.cor } as CSSProperties} aria-pressed={m.sel} onClick={m.escolher}><span>{m.nome}</span></button>
          ))}
        </div>
      )}
      {p.resistir && (
        <div className="pf-escolha" role="group" aria-label="Perícia de Resistir">
          {p.resistir.map((o) => (
            <button key={o.id} type="button" className="pf-opcao" style={{ "--c": p.cor } as CSSProperties} aria-pressed={o.sel} onClick={o.escolher}><span>{o.nome}</span><b>+{o.valor}</b></button>
          ))}
        </div>
      )}

      {p.colapso ? (
        <>
          <div className="pf-formula">
            <div><span className="pf-tag">Dado</span><span className="pf-grande" style={{ color: p.cor }}>{p.colapso.dados}</span></div>
            <div className="pf-tot"><span className="pf-tag">{p.colapso.alvo.rotulo}</span><span className="pf-grande">{p.colapso.alvo.valor}</span></div>
          </div>
          {p.colapso.resultado && (
            <div className="pf-res" role="status" data-testid="colapso-resultado" style={{ "--r": p.colapso.resultado.ok ? "var(--hx-ok)" : "var(--hx-perigo)" } as CSSProperties}>
              <span className="pf-dados"><i data-maior="">{p.colapso.resultado.dado}</i></span>
              <b>{p.colapso.resultado.texto}</b>
              {p.colapso.resultado.total !== null && <span className="pf-grande pf-res-total">{p.colapso.resultado.total}</span>}
            </div>
          )}
          {p.colapso.troca && (
            <div className="pf-troca" role="status" data-testid="colapso-troca">
              <p>O Dado Normal falhou. Trocar custa 1 Sobrecarga.</p>
              <div>
                <button type="button" className="botao botao--outline botao--neutro" disabled={p.colapso.troca.ocupada} onClick={() => p.colapso!.troca!.onEscolher(false)}>Ficar com {p.colapso.troca.normal}</button>
                <button type="button" className="botao botao--neutro" disabled={p.colapso.troca.ocupada} onClick={() => p.colapso!.troca!.onEscolher(true)}>Trocar por {p.colapso.troca.sobrecarga}</button>
              </div>
              <small>{p.colapso.troca.preco}</small>
            </div>
          )}
          {quemVe && <div className="pf-linhas">{quemVe}</div>}
          <p className="pf-desc">{p.colapso.descricao}</p>
        </>
      ) : (
        <>
          {p.formula && (
            <div className="pf-formula" data-cheia={p.formula.partes.length > 3 || undefined}>
              {p.formula.partes.map((x, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className="pf-mais">{x.menos ? "−" : "+"}</span>}
                  <div><span className="pf-tag">{x.rotulo}</span><span className="pf-grande" style={x.cor ? { color: x.cor } : undefined}>{x.valor}</span></div>
                </Fragment>
              ))}
              <div className="pf-tot"><span className="pf-tag">Total</span><span className="pf-grande" style={{ color: p.cor }}>{p.formula.total}</span></div>
            </div>
          )}
          {p.resultado ? (
            <div className="pf-res" role="status" data-testid="rolagem-resultado" style={{ "--r": p.resultado.cor } as CSSProperties}>
              <span className="pf-dados">{p.resultado.dados.map((v, i) => <i key={i} data-maior={i === p.resultado!.dados.indexOf(p.resultado!.maior) ? "" : undefined}>{v}</i>)}</span>
              {p.resultado.texto && <b>{p.resultado.texto}</b>}
              <span className="pf-grande pf-res-total">{p.resultado.total}</span>
            </div>
          ) : (<>
          {p.atributos && p.atributos.length > 1 && (
            <div className="pf-escolha" role="group" aria-label="Atributo do teste">
              {p.atributos.map((o) => (
                <button key={o.id} type="button" className="pf-opcao" style={{ "--c": corDoAtributo(o.id) } as CSSProperties} aria-pressed={o.sel} onClick={o.escolher}><span>{o.nome}</span><b>+{o.valor}</b></button>
              ))}
            </div>
          )}
          <div className="pf-linhas">
            {p.reacao && <div><span className="pf-tag hx-dim">Reação</span><span className="pf-reac" data-sem={p.reacao.sem ? "" : undefined}>{p.reacao.texto}</span></div>}
            {p.visibilidadeDoToken}
            <div><span className="pf-tag hx-dim">Modificador</span>
              <span className="pf-passo">
                <button type="button" aria-label="Diminuir modificador" onClick={() => p.setMods(p.mods - 1)}><Minus size={10} strokeWidth={2.5} /></button>
                <span>{p.mods > 0 ? `+${p.mods}` : p.mods}</span>
                <button type="button" aria-label="Aumentar modificador" onClick={() => p.setMods(p.mods + 1)}><Plus size={10} strokeWidth={2.5} /></button>
              </span>
            </div>
            <div><span className="pf-tag hx-dim">CD</span>
              <span className="pf-passo">
                <button type="button" aria-label="Diminuir CD" disabled={!p.cd} onClick={() => p.setCd(p.cd && p.cd > 1 ? p.cd - 1 : null)}><Minus size={10} strokeWidth={2.5} /></button>
                <input type="text" inputMode="numeric" pattern="[0-9]*" placeholder="—" aria-label="Classe de dificuldade"
                  data-vazio={p.cd ? undefined : ""} value={p.cd ?? ""}
                  onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 2); p.setCd(d === "" ? null : Math.min(99, Math.max(1, Number(d)))); }}
                  onFocus={(e) => e.target.select()} />
                <button type="button" aria-label="Aumentar CD" onClick={() => p.setCd(p.cd ? Math.min(99, p.cd + 1) : 1)}><Plus size={10} strokeWidth={2.5} /></button>
              </span>
            </div>
            {quemVe}
          </div>
          {p.extra}
          {p.avisos.map((a, i) => <div key={i} className="pf-aviso">{a}</div>)}
          {p.contra && <dl className="pf-def-txt"><dt>Contra</dt><dd>{p.contra.contra}</dd><dt>Crítico</dt><dd>{p.contra.critico}</dd></dl>}
          {/* O conteúdo separa parágrafos com uma quebra só; o texto de regra espera linha em branco. */}
          {!p.contra && p.descricao && <div className="pf-desc"><TextoComRegras texto={p.descricao.replace(/\n+/g, "\n\n")} glossario={[]} /></div>}
          </>)}
        </>
      )}
      {p.erro && <p className="pf-erro" role="alert">{p.erro}</p>}
    </JanelaFicha>
  );
}

export { sinal };
