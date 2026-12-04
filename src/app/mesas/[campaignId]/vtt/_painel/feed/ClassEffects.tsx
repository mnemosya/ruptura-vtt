"use client";

import { useState } from "react";
import { aplicarHabilidadeDoCardAction, type OpcaoHabilidadeClasse } from "../acoes/habilidadesClasse";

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
        <button type="submit" disabled={ocupado || !opcao || (!!opcao.confirmacao && !confirmou) || (!!opcao.dados && dado == null)}>Aplicar</button>
      </form>
      {ocupado ? <p role="status">Processando…</p> : null}
      {erro ? <p role="alert">{erro}</p> : null}
    </details>
  );
}
