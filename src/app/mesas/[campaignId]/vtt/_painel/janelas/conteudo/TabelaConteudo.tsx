"use client";

import { useRef, useState } from "react";
import { Archive, Copy, FileDiff, MoreVertical, Pencil, Undo2 } from "lucide-react";
import { BuscaDiretorio } from "../../Diretorio";
import { MenuContextual, type ItemMenuContextual } from "../../../_shell/MenuContextual";
import type { DraftContentType } from "../../../../../../../lib/contentSchema";
import type { CampaignContentDraftRow, ConteudoEfetivo } from "../../../../../../../lib/campaignContent";
import {
  arquivarHomebrewCampanha,
  criarRascunhoCopiaHomebrew,
  criarRascunhoHomebrewNovo,
  criarRascunhoOverride,
  excluirRascunhoCampanha,
  previewImpactoRemocao,
  removerOverrideCampanha,
} from "../../../../../../../lib/campaignContent/campaignContentServerActions";

const IMPACTO_LABEL: Record<string, string> = {
  sem_impacto_detectado: "Sem impacto detectado",
  impacto_informativo: "Impacto informativo — possíveis referências detectadas",
  remocao_bloqueada: "Remoção bloqueada — referência obrigatória ativa",
  impacto_nao_determinavel: "Impacto não determinável — não foi possível varrer todas as fontes",
};

const ORIGEM_LABEL: Record<ConteudoEfetivo["origem"], string> = {
  oficial: "Oficial",
  modificado_pela_mesa: "Modificado pela mesa",
  homebrew_da_mesa: "Homebrew da mesa",
};
/** Classe, não hex: as três cores de origem moram em `mesa.css` (critério da Fase 5). */
const ORIGEM_CLASSE: Record<ConteudoEfetivo["origem"], string> = {
  oficial: "rm-origem-oficial",
  modificado_pela_mesa: "rm-origem-modificado",
  homebrew_da_mesa: "rm-origem-homebrew",
};
const ATUALIZACAO_LABEL: Record<NonNullable<ConteudoEfetivo["estadoAtualizacao"]>, string> = {
  atualizado: "Atualizado",
  oficial_alterado: "Oficial alterado — revisão pendente",
  oficial_arquivado: "Oficial arquivado",
  base_ausente: "Base ausente",
};

interface Props {
  campaignId: string;
  tipos: { id: DraftContentType; label: string }[];
  efetivos: ConteudoEfetivo[];
  rascunhos: CampaignContentDraftRow[];
  /** Falha REAL ao ler os rascunhos — distinta de "nenhum rascunho aberto" (auditoria da Fase 5). */
  rascunhosErro: string | null;
  /**
   * O que eram LINKS pra sub-rotas (`/rascunho/[id]`, `/comparar/[id]`)
   * viraram trocas de vista DENTRO da janela. `onRecarregar` substitui
   * o `router.refresh()`: sem rota, não há Server Component pra
   * remontar — quem relê é a ação.
   */
  onAbrirRascunho: (draftId: string) => void;
  onComparar: (docId: string) => void;
  onRecarregar: () => Promise<void> | void;
}

export function TabelaConteudo({ campaignId, tipos, efetivos, rascunhos, rascunhosErro, onAbrirRascunho, onComparar, onRecarregar }: Props) {
  const [filtroTipo, setFiltroTipo] = useState<DraftContentType | "todos">("todos");
  const [carregando, setCarregando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [novoTipo, setNovoTipo] = useState<DraftContentType>("spell");
  const [novoNome, setNovoNome] = useState("");
  const [mostrarNovo, setMostrarNovo] = useState(false);
  const [menu, setMenu] = useState<{ chave: string; x: number; y: number } | null>(null);
  const gatilhoMenu = useRef<HTMLElement | null>(null);

  const [busca, setBusca] = useState("");
  const sem = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
  const termo = sem(busca.trim());
  const lista = efetivos.filter((e) => (filtroTipo === "todos" || e.contentType === filtroTipo)
    && (!termo || sem(`${e.nome ?? ""} ${e.slug}`).includes(termo)));

  async function rodar(chave: string, acao: () => Promise<{ ok: boolean; erro?: string; draftId?: string }>) {
    setErro(null);
    setCarregando(chave);
    try {
      const resultado = await acao();
      if (!resultado.ok) {
        setErro(resultado.erro ?? "Falha na operação.");
        return;
      }
      if (resultado.draftId) onAbrirRascunho(resultado.draftId);
      else void onRecarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha na operação.");
    } finally {
      setCarregando(null);
    }
  }

  function acoesDaRegra(e: ConteudoEfetivo, chave: string): ItemMenuContextual[] {
    const desabilitado = carregando !== null;
    if (e.origem === "oficial") return [
      { id: "override", rotulo: "Criar override", icone: <Pencil size={14} />, desabilitado,
        onSelecionar: () => void rodar(chave, () => criarRascunhoOverride(campaignId, e.contentType as DraftContentType, e.slug)) },
      { id: "copiar", rotulo: "Criar cópia homebrew", icone: <Copy size={14} />, desabilitado, onSelecionar: () => {
        const slug = prompt("Slug local para a cópia homebrew:", `${e.slug}_mesa`);
        if (!slug) return;
        const nome = prompt("Nome da cópia:", e.nome ?? e.slug);
        if (nome) void rodar(chave, () => criarRascunhoCopiaHomebrew(campaignId, e.contentType as DraftContentType, e.slug, slug, nome));
      } },
    ];
    const id = e.campaignContentDocumentId;
    if (!id) return [];
    if (e.origem === "modificado_pela_mesa") {
      const itens: ItemMenuContextual[] = [];
      if (e.estadoAtualizacao && e.estadoAtualizacao !== "atualizado") {
        itens.push({ id: "comparar", rotulo: "Comparar com oficial", icone: <FileDiff size={14} />, desabilitado,
          onSelecionar: () => onComparar(id) });
      }
      itens.push({ id: "restaurar", rotulo: "Restaurar o oficial…", icone: <Undo2 size={14} />, desabilitado, perigoso: true, onSelecionar: () => {
        const motivo = prompt("Motivo da remoção do override (restaura o oficial):", "");
        if (motivo !== null) void rodar(chave, () => removerOverrideCampanha(id, e.localVersion ?? 1, motivo));
      } });
      return itens;
    }
    return [{ id: "arquivar", rotulo: "Arquivar…", icone: <Archive size={14} />, desabilitado, perigoso: true, onSelecionar: async () => {
      setCarregando(chave);
      let preview;
      try {
        preview = await previewImpactoRemocao(id);
      } catch {
        setErro("Não foi possível verificar o impacto do arquivamento.");
        return;
      } finally {
        setCarregando(null);
      }
      const diagnostico = preview.diagnostico;
      const rotulo = diagnostico ? (IMPACTO_LABEL[diagnostico.classificacao] ?? diagnostico.classificacao) : "diagnóstico indisponível";
      const detalhes = diagnostico?.motivos.length ? `\n\n${diagnostico.motivos.join("\n")}` : "";
      if (diagnostico?.classificacao === "remocao_bloqueada") {
        alert(`${rotulo}${detalhes}\n\nArquivamento bloqueado — resolva as referências antes.`);
        return;
      }
      if (!confirm(`Diagnóstico de impacto: ${rotulo}${detalhes}\n\nConfirmar arquivamento?`)) return;
      const motivo = prompt("Motivo do arquivamento:", "");
      if (motivo !== null) void rodar(chave, () => arquivarHomebrewCampanha(id, e.localVersion ?? 1, motivo));
    } }];
  }

  const regraMenu = menu ? lista.find((e) => `${e.contentType}:${e.slug}` === menu.chave) : null;

  return (
    <div>
      {/* Mesma linha de busca + seletor das abas do painel (Compêndio, Personagens). */}
      <div className="rv-pn-linha-busca rv-conteudo-filtros">
        <BuscaDiretorio valor={busca} onMudar={setBusca} rotulo="Buscar conteúdo" placeholder="Buscar por nome…" testId="conteudo-busca" />
        <select
          aria-label="Filtrar por tipo de conteúdo"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value as DraftContentType | "todos")}
          className="rv-pn-select rv-focusable"
        >
          <option value="todos">Todos os tipos</option>
          {tipos.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
        <button onClick={() => setMostrarNovo((v) => !v)} className="rm-btn rm-btn-primary rv-focusable" aria-expanded={mostrarNovo} data-testid="biblioteca-toggle-novo">
          + Novo conteúdo da campanha
        </button>
      </div>

      {mostrarNovo && (
        <div className="rm-card" style={{ marginBottom: 16, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <select aria-label="Tipo do novo conteúdo" value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as DraftContentType)} className="rm-select rv-focusable">
            {tipos.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <input
            aria-label="Nome do novo conteúdo"
            value={novoNome}
            onChange={(e) => setNovoNome(e.target.value)}
            placeholder="Nome"
            className="rm-input rv-focusable"
            style={{ flex: 1 }}
          />
          <button
            disabled={carregando !== null || !novoNome.trim()}
            onClick={() => rodar("novo", () => criarRascunhoHomebrewNovo(campaignId, novoTipo, novoNome))}
            className="rm-btn rm-btn-primary rv-focusable"
          >
            Criar rascunho
          </button>
        </div>
      )}

      {erro && <p role="alert" className="rm-erro" style={{ marginBottom: 12 }}>{erro}</p>}

      {/* A ausência da seção de rascunhos comunica "nenhum rascunho
          aberto". Com a leitura falha isso seria mentira, então o banner
          toma o lugar dela — `router.refresh()` refaz a leitura do
          servidor, que é onde ela acontece. */}
      {rascunhosErro && (
        <div className="rm-note rm-note--danger" role="alert" data-testid="biblioteca-erro-rascunhos" style={{ marginBottom: 16 }}>
          Não foi possível carregar os rascunhos abertos: {rascunhosErro}{" "}
          <button type="button" onClick={() => void onRecarregar()} className="rm-btn rm-btn-ghost rm-btn-sm rv-focusable" style={{ marginLeft: 6 }}>
            Tentar de novo
          </button>
        </div>
      )}

      {!rascunhosErro && rascunhos.length > 0 && (
        <div className="rm-card" style={{ marginBottom: 20 }}>
          <h3 className="rm-section-title">Rascunhos abertos ({rascunhos.length})</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
            {rascunhos.map((d) => (
              <li key={d.id} style={{ marginBottom: 4 }}>
                <button type="button" className="rv-conteudo-link" onClick={() => onAbrirRascunho(d.id)}>
                  {d.content_type}:{d.slug} — {d.operation}
                </button>{" "}
                <button
                  disabled={carregando !== null}
                  onClick={() => rodar(`excluir-${d.id}`, () => excluirRascunhoCampanha(d.id))}
                  className="rm-btn rm-btn-ghost rm-btn-sm rv-focusable"
                  style={{ marginLeft: 4 }}
                >
                  excluir
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rm-table-wrap">
        <table className="rm-table" data-testid="biblioteca-tabela">
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Nome</th>
              <th>Origem</th>
              <th>Atualização</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => {
              const chave = `${e.contentType}:${e.slug}`;
              return (
                <tr key={chave} onContextMenu={(event) => {
                  if (window.getSelection()?.toString() || acoesDaRegra(e, chave).length === 0) return;
                  event.preventDefault();
                  gatilhoMenu.current = event.currentTarget.querySelector("[aria-haspopup=menu]");
                  setMenu({ chave, x: event.clientX, y: event.clientY });
                }}>
                  <td>{e.contentType}</td>
                  <td>{e.nome ?? e.slug}</td>
                  <td className={ORIGEM_CLASSE[e.origem]}>{ORIGEM_LABEL[e.origem]}</td>
                  <td>{e.estadoAtualizacao ? ATUALIZACAO_LABEL[e.estadoAtualizacao] : "—"}</td>
                  <td>
                    <div className="rm-table-acoes">
                      {acoesDaRegra(e, chave).length > 0 && (
                        <button type="button" className="rm-btn rm-btn-ghost rm-btn-sm rv-focusable"
                          aria-label={`Mais ações de ${e.nome ?? e.slug}`} aria-haspopup="menu"
                          aria-expanded={menu?.chave === chave} onClick={(event) => {
                            const gatilho = event.currentTarget;
                            const rect = gatilho.getBoundingClientRect();
                            gatilhoMenu.current = gatilho;
                            setMenu((atual) => atual?.chave === chave ? null : { chave, x: rect.left, y: rect.bottom + 4 });
                          }}><MoreVertical size={15} aria-hidden /></button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <MenuContextual posicao={regraMenu ? menu : null} itens={regraMenu && menu ? acoesDaRegra(regraMenu, menu.chave) : []}
        onFechar={() => setMenu(null)} gatilhoRef={gatilhoMenu} semEspinha />
    </div>
  );
}
