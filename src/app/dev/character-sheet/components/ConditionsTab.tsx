"use client";

/**
 * Aba "Condições" — checkpoint v0.32. Primeiro módulo mecânico da
 * ficha: condições/efeitos ativos registráveis manualmente, ainda sem
 * automação de modificadores (nenhum bônus/penalidade é aplicado por
 * causa de uma condição estar ativa — isso fica para um checkpoint
 * futuro). `conditionsDisponiveis` (opcional) é a lista de condições
 * publicadas na Biblioteca do Sistema (content_documents,
 * content_type="condition") — usada só para pré-preencher nome/
 * descrição/origem no formulário; a condição continua sendo salva como
 * texto livre no payload do personagem (sem vínculo obrigatório com a
 * Biblioteca).
 */

import { useState } from "react";
import { Section } from "./Section";
import { buttonStyle } from "./styles";
import { PendingConditionChecks } from "./PendingConditionChecks";
import { describeDuration, describeModifier } from "../../../../lib/character";
import type { ActiveCondition, ActiveEffect, ConditionResistanceCheck, TemporaryEffect } from "../../../../lib/character";

const TEMP_SOURCE_LABELS: Record<TemporaryEffect["sourceType"], string> = {
  talent: "Talento",
  item: "Item",
  spell: "Magia",
  surge: "Surto",
  manual: "Manual",
};

const EFFECT_KIND_LABELS: Record<ActiveEffect["kind"], string> = {
  modifier: "Modificador",
  warning: "Aviso",
  lock: "Bloqueio",
  auto_fail: "Falha automática",
};

const EFFECT_KIND_COLORS: Record<ActiveEffect["kind"], string> = {
  modifier: "#ff6b6b",
  warning: "#f5a623",
  lock: "#c0392b",
  auto_fail: "#ffb84f",
};

const inputStyle: React.CSSProperties = {
  background: "#0f1014",
  color: "inherit",
  border: "1px solid #333",
  borderRadius: 4,
  padding: "6px 8px",
  fontSize: 13,
};

export interface ConditionOption {
  slug: string;
  nome: string;
  descricao_curta?: string;
  /** Tags da Biblioteca (checkpoint v0.35) — usado para detectar gatilho "fim_de_rodada" sem hardcode frágil (ver ActiveStateStrip). */
  tags?: string[];
  nivel_maximo?: number;
  descricao_longa?: string;
  acoes?: { acao: string; custo_pa?: number }[];
  efeitos?: Record<string, unknown>[];
}

export function ConditionsTab({
  condicoes,
  condicoesDisponiveis,
  activeEffects,
  pendingChecks,
  temporaryEffects,
  onRemoveTemporaryEffect,
  onResolveCheck,
  onAdd,
  onRemove,
}: {
  condicoes: ActiveCondition[];
  condicoesDisponiveis: ConditionOption[];
  /** Efeitos derivados das condições ativas (checkpoint v0.33) — ver deriveActiveEffectsFromConditions. */
  activeEffects: ActiveEffect[];
  /** Pendências de teste de resistência de fim de rodada/exposição (checkpoint v0.44). */
  pendingChecks: ConditionResistanceCheck[];
  /** Efeitos temporários/buffs ATIVOS (checkpoint pós-v0.71). */
  temporaryEffects: TemporaryEffect[];
  /** Remove/encerra manualmente um efeito temporário. */
  onRemoveTemporaryEffect: (effectId: string) => void;
  onResolveCheck: (checkId: string, outcome: "success" | "failure") => void;
  onAdd: (input: { conditionId: string | null; nome: string; descricao: string; origem: string; duracao: string }) => void;
  onRemove: (id: string) => void;
}) {
  const [selecionadaSlug, setSelecionadaSlug] = useState<string>("");
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [origem, setOrigem] = useState("");
  const [duracao, setDuracao] = useState("");

  function handleSelecionarBiblioteca(slug: string) {
    setSelecionadaSlug(slug);
    const opcao = condicoesDisponiveis.find((c) => c.slug === slug);
    if (opcao) {
      setNome(opcao.nome);
      setDescricao(opcao.descricao_curta ?? "");
    }
  }

  function handleAdd() {
    const nomeFinal = nome.trim();
    if (!nomeFinal) return;
    onAdd({
      conditionId: selecionadaSlug || null,
      nome: nomeFinal,
      descricao: descricao.trim(),
      origem: origem.trim(),
      duracao: duracao.trim(),
    });
    setSelecionadaSlug("");
    setNome("");
    setDescricao("");
    setOrigem("");
    setDuracao("");
  }

  const ativas = condicoes.filter((c) => c.ativa);
  const removidas = condicoes.filter((c) => !c.ativa);
  const podeAdicionar = nome.trim().length > 0;

  return (
    <>
      <PendingConditionChecks checks={pendingChecks} onResolve={onResolveCheck} />

      <Section title={`Efeitos temporários (${temporaryEffects.length})`}>
        <p style={{ fontSize: 12, opacity: 0.5, marginBottom: 10 }}>
          Buffs/efeitos com duração rastreada (checkpoint pós-v0.71). Bônus de rolagem estruturados entram
          automaticamente nas Rolagens; recurso/dano/defesa aparecem como lembrete. Duração por rodadas reduz no
          Encerrar Rodada; por cena, no Encerrar Cena; por descanso, no descanso longo.
        </p>
        {temporaryEffects.length === 0 ? (
          <p data-testid="efeitos-temporarios-vazio" style={{ fontSize: 12, opacity: 0.6, margin: 0 }}>
            Nenhum efeito temporário ativo.
          </p>
        ) : (
          <div data-testid="efeitos-temporarios-lista" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {temporaryEffects.map((effect) => (
              <div
                key={effect.id}
                data-testid={`efeito-temporario-${effect.id}`}
                style={{ background: "#1d1e24", borderRadius: 8, padding: "8px 12px", fontSize: 12, borderLeft: "3px solid #4caf50", display: "flex", flexDirection: "column", gap: 4 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>{effect.name}</strong>
                  <span style={{ fontSize: 11, opacity: 0.6 }}>
                    {TEMP_SOURCE_LABELS[effect.sourceType]}: {effect.sourceName}
                  </span>
                  <span style={{ fontSize: 11, color: "#5ec8ff" }}>{describeDuration(effect)}</span>
                  {(effect.stacks ?? 1) > 1 && (
                    <span style={{ fontSize: 11, opacity: 0.7 }}>
                      {effect.stacks} pilhas{effect.maxStacks ? `/${effect.maxStacks}` : ""}
                    </span>
                  )}
                  <button
                    data-testid={`efeito-temporario-remover-${effect.id}`}
                    onClick={() => onRemoveTemporaryEffect(effect.id)}
                    style={{ ...buttonStyle, fontSize: 11, padding: "3px 10px", marginLeft: "auto" }}
                  >
                    Encerrar
                  </button>
                </div>
                {(effect.modifiers ?? []).length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {(effect.modifiers ?? []).map((mod, i) => (
                      <span key={i} style={{ fontSize: 11, color: mod.target === "roll" || mod.target === "skill" || mod.target === "attribute" ? "#7bc67e" : "#f5a623" }}>
                        {mod.target === "roll" || mod.target === "skill" || mod.target === "attribute" ? "Automático" : "Manual"}: {describeModifier(mod)}
                      </span>
                    ))}
                  </div>
                )}
                {(effect.reminders ?? []).map((r, i) => (
                  <span key={`r-${i}`} style={{ fontSize: 11, color: "#f5a623" }}>Lembrete: {r}</span>
                ))}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Condições">
      <p style={{ fontSize: 12, opacity: 0.5, marginBottom: 16 }}>
        Registro manual de condições/efeitos ativos — sem automação de bônus/penalidade ainda.
        Adicionar/remover uma condição também registra um evento no log da mesa (aba Mesa).
      </p>
      <p style={{ fontSize: 12, opacity: 0.5, marginBottom: 16 }}>
        Ações habilitadas por condição (checkpoint v0.42) aparecem na aba Ações. Testes de fim de
        rodada/exposição (checkpoint v0.44) aparecem no topo desta aba quando pendentes.
      </p>

      {/* --- Formulário de adição --- */}
      <div
        style={{
          background: "#15161b",
          border: "1px solid #2a2b33",
          borderRadius: 8,
          padding: 12,
          marginBottom: 20,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {condicoesDisponiveis.length > 0 && (
          <label style={{ fontSize: 12, opacity: 0.7, display: "flex", flexDirection: "column", gap: 4 }}>
            Escolher da Biblioteca (opcional)
            <select
              data-testid="condicao-biblioteca-select"
              value={selecionadaSlug}
              onChange={(e) => handleSelecionarBiblioteca(e.target.value)}
              style={inputStyle}
            >
              <option value="">— condição manual —</option>
              {condicoesDisponiveis.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            data-testid="condicao-nome-input"
            type="text"
            placeholder="Nome da condição"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            style={{ ...inputStyle, flex: 1, minWidth: 160 }}
          />
          <input
            data-testid="condicao-origem-input"
            type="text"
            placeholder="Origem (ex.: ataque do inimigo X)"
            value={origem}
            onChange={(e) => setOrigem(e.target.value)}
            style={{ ...inputStyle, flex: 1, minWidth: 160 }}
          />
          <input
            data-testid="condicao-duracao-input"
            type="text"
            placeholder="Duração (ex.: 3 rodadas, cena inteira)"
            value={duracao}
            onChange={(e) => setDuracao(e.target.value)}
            style={{ ...inputStyle, flex: 1, minWidth: 160 }}
          />
        </div>
        <textarea
          data-testid="condicao-descricao-input"
          placeholder="Descrição / observações"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          rows={2}
          style={{ ...inputStyle, resize: "vertical" }}
        />
        <button
          data-testid="condicao-adicionar-button"
          onClick={handleAdd}
          disabled={!podeAdicionar}
          style={{ ...buttonStyle, opacity: podeAdicionar ? 1 : 0.5, cursor: podeAdicionar ? "pointer" : "not-allowed", alignSelf: "flex-start" }}
        >
          Adicionar condição
        </button>
      </div>

      {/* --- Condições ativas --- */}
      <p style={{ fontSize: 13, opacity: 0.6, marginBottom: 8 }}>Ativas ({ativas.length})</p>
      {ativas.length === 0 && (
        <p style={{ fontSize: 13, opacity: 0.6, marginBottom: 20 }}>Nenhuma condição ativa.</p>
      )}
      <div data-testid="condicoes-ativas-lista" style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
        {ativas.map((c) => {
          // Postura (checkpoint v0.60/v0.65) é guardada no MESMO array de
          // condições — "Remover" aqui é o mesmo botão genérico usado
          // para qualquer condição, então NUNCA cobra PA nem passa pela
          // lógica de "Encerrar Postura" do Console de Ação (que cobra 1
          // PA e gera log próprio). Aviso discreto só para deixar isso
          // explícito, sem bloquear o caminho.
          const isPostura = typeof c.conditionId === "string" && c.conditionId.startsWith("postura_");
          return (
            <div
              key={c.id}
              data-testid="condicao-ativa-item"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                background: "#1d1e24",
                borderRadius: 8,
                padding: "10px 14px",
                fontSize: 13,
                borderLeft: "3px solid #ff6b6b",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <span data-testid="condicao-ativa-nome" style={{ fontWeight: 700 }}>
                  {c.nome}{c.nivelMaximo ? ` ${c.nivel ?? 1}/${c.nivelMaximo}` : ""}
                </span>
                <button
                  data-testid={`condicao-remover-${c.id}`}
                  onClick={() => onRemove(c.id)}
                  style={{ ...buttonStyle, padding: "4px 10px", fontSize: 12 }}
                >
                  Remover
                </button>
              </div>
              {c.descricao && <span style={{ opacity: 0.8 }}>{c.descricao}</span>}
              {isPostura && (
                <span data-testid={`condicao-postura-aviso-${c.id}`} style={{ fontSize: 10, opacity: 0.5 }}>
                  Remoção manual — não executa o custo de PA nem o log de &quot;Encerrar Postura&quot; do Console de Ação.
                </span>
              )}
              <div style={{ display: "flex", gap: 12, fontSize: 11, opacity: 0.6, flexWrap: "wrap" }}>
                {c.origem && <span>Origem: {c.origem}</span>}
                {c.duracao && <span>Duração: {c.duracao}</span>}
                <span>Aplicada em: {new Date(c.aplicadaEm).toLocaleString("pt-BR")}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* --- Efeitos ativos gerados (checkpoint v0.33) --- */}
      <p style={{ fontSize: 13, opacity: 0.6, marginBottom: 8 }}>Efeitos ativos gerados ({activeEffects.length})</p>
      <p style={{ fontSize: 11, opacity: 0.5, marginBottom: 12 }}>
        Modificadores e avisos derivados automaticamente das condições ativas acima — aplicados na aba
        Rolagens quando a tag correspondente estiver marcada. Fim de rodada, dano recorrente, ações
        derivadas (Escapar, Levantar, apagar Queimando) e remoção automática por cura ainda não estão
        automatizados — entram em um checkpoint futuro.
      </p>
      {activeEffects.length === 0 && (
        <p style={{ fontSize: 13, opacity: 0.6, marginBottom: 20 }}>Nenhum efeito ativo gerado.</p>
      )}
      <div data-testid="efeitos-ativos-lista" style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20 }}>
        {activeEffects.map((e) => (
          <div
            key={e.id}
            data-testid="efeito-ativo-item"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              background: "#1d1e24",
              borderRadius: 8,
              padding: "8px 12px",
              fontSize: 12,
              borderLeft: `3px solid ${EFFECT_KIND_COLORS[e.kind]}`,
            }}
          >
            <span style={{ fontWeight: 700, minWidth: 110 }}>{e.sourceName}</span>
            <span style={{ color: EFFECT_KIND_COLORS[e.kind] }}>
              {EFFECT_KIND_LABELS[e.kind]}
              {e.kind === "modifier" ? ` ${e.modifier >= 0 ? "+" : ""}${e.modifier}` : ""}
            </span>
            {e.affectedTags.length > 0 && (
              <span style={{ opacity: 0.5 }}>[{e.affectedTags.join(", ")}]</span>
            )}
            <span style={{ opacity: 0.7, marginLeft: "auto" }}>{e.explanation}</span>
          </div>
        ))}
      </div>

      {/* --- Histórico (removidas) --- */}
      {removidas.length > 0 && (
        <>
          <p style={{ fontSize: 13, opacity: 0.6, marginBottom: 8 }}>Removidas ({removidas.length})</p>
          <div data-testid="condicoes-removidas-lista" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {removidas.map((c) => (
              <div
                key={c.id}
                data-testid="condicao-removida-item"
                style={{
                  fontSize: 12,
                  opacity: 0.5,
                  background: "#1d1e24",
                  borderRadius: 8,
                  padding: "8px 12px",
                }}
              >
                {c.nome} — removida em {c.removidaEm ? new Date(c.removidaEm).toLocaleString("pt-BR") : "?"}
              </div>
            ))}
          </div>
        </>
      )}
      </Section>
    </>
  );
}
