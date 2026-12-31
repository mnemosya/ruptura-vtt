"use client";

/** A janela Combate: quem entra, o que é automático, a emboscada, e depois a trégua e o fim. */

import { useAjustesDaMesa } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { useState } from "react";
import { Flag, X } from "lucide-react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import type { ChavesDoCombate, EstadoTrilha, Lado } from "./modelo";
import { Retrato, corDoLado, estiloVar } from "./pecas";

export interface JanelaDoCombateProps {
  tokens: readonly TokenApresentacao[];
  trilha: EstadoTrilha | null;
  ocupado: boolean;
  onComecar: (tokenIds: string[], surpreende: Lado | null, chaves: ChavesDoCombate) => void;
  onElenco: (id: string, entra: boolean) => void;
  onTregua: (ligar: boolean) => void;
  onChave: (qual: "defesa" | "liberacao", ligada: boolean) => void;
  onEncerrar: () => void;
  onFechar: () => void;
}

const CHAVES = [["defesa", "defesaAutomatica", "Defesa automática", "Os PN rolam a defesa na hora"], ["liberacao", "liberacaoAutomatica", "Liberação automática", "Ataques e testes vão direto para a mesa"]] as const;
const LADOS = [["pj", "PJ"], ["pn", "PN"]] as const;

export function JanelaDoCombate(p: JanelaDoCombateProps) {
  // Todo mundo da cena entra; quem fica de fora é que se marca.
  const [fora, setFora] = useState<ReadonlySet<string>>(new Set());
  const [emboscada, setEmboscada] = useState(false);
  const [surpreende, setSurpreende] = useState<Lado>("pj");
  // A defesa começa ligada; a liberação, como a campanha combinou em Configurações da mesa.
  const { ajustes } = useAjustesDaMesa();
  const [escolhidas, setEscolhidas] = useState<ChavesDoCombate>({ defesaAutomatica: true, liberacaoAutomatica: !ajustes.liberarUmAUm });
  const { trilha } = p;
  const chaves: ChavesDoCombate = trilha ?? escolhidas;
  const dentro = new Set(trilha ? trilha.participantes.map((x) => x.id) : p.tokens.filter((t) => !fora.has(t.id)).map((t) => t.id));
  const alternar = (id: string) => {
    if (!trilha) { setFora((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); return; }
    if (!dentro.has(id) || dentro.size > 1) p.onElenco(id, !dentro.has(id));
  };
  const tregua = trilha?.modo === "tregua";
  return (
    <div className="cbt cbt-janela">
      <div className="jan" role="dialog" aria-label="Combate" data-testid="combate-janela-narrador"
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); p.onFechar(); } }}>
        <div className="jb"><div className="ji">
          <div className="jcab">
            <span className="jtit" style={{ flex: 1 }}>Combate</span>
            <button type="button" className="u jf-mini" aria-label="Fechar" onClick={p.onFechar}><X size={15} strokeWidth={2} /></button>
          </div>
          <div className="cm">
            {LADOS.map(([lado, rotulo]) => {
              const daqui = p.tokens.filter((t) => (t.lado === "pj") === (lado === "pj"));
              return daqui.length > 0 && (
                <div key={lado} className="g" role="group" aria-label={rotulo}>
                  <em>{rotulo}</em>
                  <div className="gp">
                    {daqui.map((t) => (
                      <button key={t.id} type="button" className={`u pr${dentro.has(t.id) ? "" : " fo"}`} aria-pressed={dentro.has(t.id)} aria-label={t.nome}
                        style={estiloVar({ "--k": corDoLado(lado) })} onClick={() => alternar(t.id)} data-testid={`combate-elenco-${t.id}`}>
                        <span className="av"><Retrato token={t} lado={lado} /></span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {CHAVES.map(([qual, campo, nome, sub]) => {
              const ligada = chaves[campo];
              return (
                <button key={qual} type="button" className="u emb" aria-pressed={ligada}
                  onClick={() => { if (trilha) p.onChave(qual, !ligada); else setEscolhidas((v) => ({ ...v, [campo]: !ligada })); }} data-testid={`combate-chave-${qual}`}>
                  <span><b>{nome}</b><small>{sub}</small></span><span className="swv" aria-pressed={ligada}><i /></span>
                </button>
              );
            })}
            {trilha ? (
              <div className="du">
                <button type="button" className="botao botao--neutro" onClick={() => p.onTregua(!tregua)} data-testid="combate-tregua"><Flag size={15} strokeWidth={1.9} />{tregua ? "Retomar" : "Trégua"}</button>
                <button type="button" className="botao botao--neutro" disabled={p.ocupado} onClick={p.onEncerrar} data-testid="combate-encerrar">Encerrar combate</button>
              </div>
            ) : (
              <>
                <button type="button" className="u emb" aria-pressed={emboscada} onClick={() => setEmboscada((v) => !v)} data-testid="combate-emboscada">
                  <span><b>Emboscada</b><small>{emboscada ? "Só quem surpreende age na primeira rodada, com até 2 PA" : "Uma rodada só de quem surpreende"}</small></span>
                  <span className="swv" aria-pressed={emboscada}><i /></span>
                </button>
                {emboscada && (
                  <div className="seg" role="group" aria-label="Quem surpreende">
                    {LADOS.map(([l, rotulo]) => <button key={l} type="button" className="u" aria-pressed={surpreende === l} onClick={() => setSurpreende(l)}>{rotulo} surpreendem</button>)}
                  </div>
                )}
                <button type="button" className="botao botao--solid botao--largo" disabled={p.ocupado || dentro.size === 0} onClick={() => p.onComecar([...dentro], emboscada ? surpreende : null, chaves)} data-testid="combate-comecar">Começar</button>
              </>
            )}
          </div>
        </div></div>
      </div>
    </div>
  );
}
