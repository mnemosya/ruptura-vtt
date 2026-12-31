"use client";

import { useState } from "react";
import { aplicarHabilidadeDoCardAction, dispensarHabilidadeAction, marcarPontoFracoAction } from "../acoes/habilidadesClasse";
import type { OpcaoHabilidadeClasse } from "../acoes/decisaoDano";
import { BotaoTecnico } from "../ui/primitivas";

export function ClassEffects({ efeitos }: { efeitos?: readonly { id: string; nome: string; autor: string; detalhe: string }[] }) {
  if (!efeitos?.length) return null;
  return (
    <div className="pn-classe-efeitos" aria-label="Habilidades usadas">
      {efeitos.map((efeito, i) => <div key={`${efeito.id}-${i}`}><strong>{efeito.nome}</strong> · {efeito.autor} · {efeito.detalhe}</div>)}
    </div>
  );
}

export function ClassEffectPicker({ campaignId, characterId, logId, opcoes, onAplicada }: {
  opcoes: readonly OpcaoHabilidadeClasse[];
  campaignId: string; characterId: string; logId: string; onAplicada: () => void | Promise<void>;
}) {
  const [selecionada, setSelecionada] = useState("");
  const [confirmou, setConfirmou] = useState(false);
  const [dado, setDado] = useState<number | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const opcao = opcoes.find((item) => item.id === selecionada);

  async function aplicar() {
    if (!opcao || ocupado || (opcao.confirmacao && !confirmou) || (opcao.dados && dado == null)) return;
    setOcupado(true);
    setErro(null);
    try {
      const resposta = await aplicarHabilidadeDoCardAction({ campaignId, characterId, logId, habilidade: opcao.id, indiceDado: dado });
      if (!resposta.ok) { setErro(resposta.erro ?? "Habilidade indisponível."); return; }
      await onAplicada();
    } catch {
      setErro("Não foi possível atualizar o card.");
    } finally { setOcupado(false); }
  }

  if (!opcoes.length) return null;
  return (
    <details className="pn-classe-comandos">
      <summary>Usar habilidade de classe</summary>
      <form onSubmit={(e) => { e.preventDefault(); void aplicar(); }}>
        <select aria-label="Habilidade de classe" disabled={ocupado} value={selecionada} onChange={(e) => {
          setSelecionada(e.target.value);
          setConfirmou(false);
          setDado(undefined);
        }}>
          <option value="">Escolha a habilidade</option>
          {opcoes.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
        </select>
        {opcao?.confirmacao ? <label><input type="checkbox" checked={confirmou} onChange={(e) => setConfirmou(e.target.checked)} /> {opcao.confirmacao}</label> : null}
        {opcao?.dados ? <select aria-label="Dado de dano" value={dado ?? ""} onChange={(e) => setDado(e.target.value === "" ? undefined : Number(e.target.value))}>
          <option value="">Escolha o dado</option>
          {opcao.dados.map((face, i) => <option key={i} value={i}>Dado {i + 1} · {face}</option>)}
        </select> : null}
        <button type="submit" className="botao botao--tonal botao--p" disabled={ocupado || !opcao || (!!opcao.confirmacao && !confirmou) || (!!opcao.dados && dado == null)}>Aplicar</button>
      </form>
      {ocupado ? <p role="status">Processando…</p> : null}
      {erro ? <p role="alert">{erro}</p> : null}
    </details>
  );
}

/**
 * A decisão de classe dentro do cartão do ataque: um clique usa a habilidade
 * ou deixa o dano seguir. `dispensavel` = o dano está esperando esta pessoa.
 */
export function DecisaoNoAtaque({ campaignId, characterId, logId, opcoes, dispensavel, onFeito }: {
  opcoes: readonly OpcaoHabilidadeClasse[]; dispensavel: boolean;
  campaignId: string; characterId: string; logId: string; onFeito: () => void | Promise<void>;
}) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = { campaignId, characterId, logId };

  async function executar(chave: string, acao: () => Promise<{ ok: boolean; erro?: string }>) {
    if (ocupado) return;
    setOcupado(chave);
    setErro(null);
    try {
      const r = await acao();
      if (!r.ok) { setErro(r.erro ?? "Habilidade indisponível."); return; }
      await onFeito();
    } catch {
      setErro("Não foi possível atualizar o card.");
    } finally { setOcupado(null); }
  }
  const usar = (o: OpcaoHabilidadeClasse, indiceDado?: number) => void executar(`${o.id}:${indiceDado ?? ""}`, () =>
    o.id === "marcar_ponto_fraco" ? marcarPontoFracoAction(pedido) : aplicarHabilidadeDoCardAction({ ...pedido, habilidade: o.id, indiceDado }));
  const naoUsar = dispensavel ? (
    <BotaoTecnico onClick={() => void executar("nao", () => dispensarHabilidadeAction(pedido))} ocupado={ocupado === "nao"} desabilitado={!!ocupado} testId="painel-feed-nao-usar">Não usar</BotaoTecnico>
  ) : null;

  return (
    <div className="pn-ataque-passo" data-testid="painel-feed-decisao">
      {opcoes.map((o, i) => {
        const ultima = i === opcoes.length - 1;
        const dados = o.dados && o.dados.length > 1 ? o.dados : null;
        return (
          <div key={o.id} className="pn-ataque-decisao">
            <div className="pn-ataque-decisao-cab"><strong>{o.nome}</strong>{o.custo && <span>{o.custo}</span>}</div>
            {o.texto && <p className="pn-ataque-decisao-texto">{o.texto}</p>}
            {o.previa && (
              <dl className="pn-ataque-previa">
                <div><dt>Sem usar</dt><dd>PV {o.previa.pv} → {o.previa.sem}</dd></div>
                <div className="pn-ataque-previa-usando"><dt>Usando</dt><dd>PV {o.previa.pv} → {o.previa.usando}</dd></div>
              </dl>
            )}
            {dados && (
              <div className="pn-ataque-botoes pn-ataque-botoes--iguais">
                {dados.map((face, j) => (
                  <BotaoTecnico key={j} primario acento="cy" onClick={() => usar(o, j)} ocupado={ocupado === `${o.id}:${j}`} desabilitado={!!ocupado} testId={`painel-feed-usar-${o.id}-${j}`}>Rerrolar o {face}</BotaoTecnico>
                ))}
              </div>
            )}
            {(!dados || (ultima && naoUsar)) && (
              <div className="pn-ataque-botoes">
                {!dados && (
                  <BotaoTecnico primario acento="cy" onClick={() => usar(o, o.dados ? 0 : undefined)} ocupado={!!ocupado?.startsWith(o.id)} desabilitado={!!ocupado} testId={`painel-feed-usar-${o.id}`}>{o.botao ?? (o.dados ? "Rerrolar" : o.nome)}</BotaoTecnico>
                )}
                {ultima && naoUsar}
              </div>
            )}
          </div>
        );
      })}
      {!opcoes.length && naoUsar && <div className="pn-ataque-botoes">{naoUsar}</div>}
      {erro && <p className="pn-ataque-passo-aviso" role="alert">{erro}</p>}
    </div>
  );
}
