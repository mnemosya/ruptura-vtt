"use client";

/**
 * CONFIGURAÇÕES DA MESA — só o narrador abre, pelo Menu da mesa.
 *
 * O topo é o cartão da campanha como ele aparece em Minhas Campanhas: a
 * capa, o nome escrito em cima dela e a linha de região e ranking. O
 * resto são os ajustes. A moldura é a de Participantes.
 *
 * Sem botão "Salvar": cada mudança grava sozinha, e a barra da janela
 * diz "Salvando…" ou "Salvo". O nome novo aparece na hora no Menu da
 * mesa, que lê a campanha do mesmo contexto.
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ImageUp, Pencil, X } from "lucide-react";
import { useCamada } from "@/hooks/camadas";
import { definirRegiaoCampanhaAction, renomearCampanhaAction } from "@/features/vtt/acoes/campanhaActions";
import { RANKINGS_V12, REGIOES_V12, regiaoValida, type RankingV12, type RegiaoIdV12 } from "@/lib/rulesetV12";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { arteDaCampanha } from "@/features/campanhas/global/parts";
import { setCampaignCover, setCampaignInitialRanking } from "@/lib/campaign/metadataActions";
import { EnvioImagem } from "@/features/ficha/console/EnvioImagem";
import "../organizador/organizador.css";
import "../participantes/participantes.css";
import "./configuracoes.css";

type Salvar = { tipo: "parado" } | { tipo: "salvando" } | { tipo: "salvo" } | { tipo: "erro"; mensagem: string };

const ESPERA_AUTOSAVE_MS = 700;
const SAIDA_MS = 160;
/** Vastra primeiro, como no Criar campanha. */
const REGIOES: RegiaoIdV12[] = ["vastra", ...(Object.keys(REGIOES_V12) as RegiaoIdV12[]).filter((id) => id !== "vastra")];

const mensagemDe = (erro: unknown, padrao: string) => (erro instanceof Error ? erro.message : padrao);

export function JanelaConfiguracoes({ campaignId, onFechar: fecharDeVez }: { campaignId: string; onFechar: () => void }) {
  const { campaign, reloadCampaign } = useCampaignSession();
  const [nome, setNome] = useState(campaign.name);
  const [regiao, setRegiao] = useState<RegiaoIdV12 | null>(regiaoValida(campaign.regiao));
  const [ranking, setRanking] = useState<RankingV12>(campaign.initial_ranking ?? "F");
  const [salvar, setSalvar] = useState<Salvar>({ tipo: "parado" });
  const [envioCapa, setEnvioCapa] = useState(false);
  const [montado, setMontado] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const janela = useRef<HTMLDivElement>(null);
  const saida = useRef<ReturnType<typeof setTimeout> | null>(null);
  const esperaNome = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idNome = useId();

  useEffect(() => setMontado(true), []);
  useEffect(() => () => {
    if (saida.current) clearTimeout(saida.current);
    if (esperaNome.current) clearTimeout(esperaNome.current);
  }, []);

  const onFechar = useCallback(() => {
    if (saida.current) return;
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSaindo(true);
    saida.current = setTimeout(fecharDeVez, reduz ? 1 : SAIDA_MS);
  }, [fecharDeVez]);

  // Com o envio da capa aberto, o Esc é dele.
  useCamada({ aberta: montado && !envioCapa, fechar: onFechar, raiz: janela, modal: true });

  /** Grava e conta o resultado na barra. `desfazer` devolve a tela ao que estava se o servidor recusar. */
  const gravar = useCallback(async (acao: () => Promise<{ ok: boolean; erro?: string } | unknown>, padrao: string, desfazer?: () => void): Promise<boolean> => {
    setSalvar({ tipo: "salvando" });
    try {
      const r = await acao();
      if (r && typeof r === "object" && "ok" in r && !(r as { ok: boolean }).ok) throw new Error((r as { erro?: string }).erro ?? padrao);
      setSalvar({ tipo: "salvo" });
      void reloadCampaign?.();
      return true;
    } catch (erro) {
      desfazer?.();
      setSalvar({ tipo: "erro", mensagem: mensagemDe(erro, padrao) });
      return false;
    }
  }, [reloadCampaign]);

  function mudarNome(valor: string) {
    setNome(valor);
    if (esperaNome.current) clearTimeout(esperaNome.current);
    if (!valor.trim()) return;
    esperaNome.current = setTimeout(() => void gravar(() => renomearCampanhaAction(campaignId, valor), "Não foi possível renomear a campanha."), ESPERA_AUTOSAVE_MS);
  }

  function mudarRegiao(valor: RegiaoIdV12 | null) {
    const antes = regiao;
    setRegiao(valor);
    void gravar(() => definirRegiaoCampanhaAction(campaignId, valor), "Não foi possível mudar a região.", () => setRegiao(antes));
  }

  function mudarRanking(valor: RankingV12) {
    const antes = ranking;
    setRanking(valor);
    void gravar(() => setCampaignInitialRanking(campaignId, valor), "Não foi possível mudar o ranking.", () => setRanking(antes));
  }

  const trocarCapa = (arquivo: File | null) => gravar(() => setCampaignCover(campaignId, arquivo), "Não foi possível trocar a capa.");

  if (!montado) return null;
  const nomeVazio = !nome.trim();
  // A capa enviada vem da campanha; a região, do que está na tela, para a arte trocar junto com o clique.
  const arte = arteDaCampanha({ id: campaign.id, regiao, cover_path: campaign.cover_path });
  const capaAtual = campaign.cover_path ? arte.url : null;

  return createPortal(
    <div className="og-fundo rc-cursor-scope" data-saindo={saindo || undefined}
      onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={janela} className="og og-ch cfg" data-simples role="dialog" aria-modal="true" aria-label="Configurações da mesa"
        tabIndex={-1} data-testid="painel-janela-configuracoes">
        <div className="og-casco og-ch">
          <div className="og-janela-cab">
            <div className="og-marca">
              <div className="og-tag">// Mesa da campanha</div>
              <h2>Configurações<span>.</span></h2>
            </div>
            <span className="og-tag cfg-salvar" aria-live="polite" data-estado={salvar.tipo}>
              {salvar.tipo === "salvando" && "Salvando…"}
              {salvar.tipo === "salvo" && <><Check size={12} strokeWidth={2.6} aria-hidden="true" /> Salvo</>}
            </span>
            <button type="button" className="og-quad" aria-label="Fechar" onClick={onFechar} data-testid="painel-janela-fechar">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          {salvar.tipo === "erro" && <p className="cfg-erro" role="alert">{salvar.mensagem}</p>}

          <div className="cfg-a og-rol">
            <div className="cfg-a-capa" style={arte.estilo}>
              <span className="cfg-a-veu" aria-hidden="true" />
              <div className="cfg-a-capa-acoes">
                {capaAtual && (
                  <button type="button" className="botao botao--outline botao--neutro botao--p botao--sobre" disabled={salvar.tipo === "salvando"}
                    onClick={() => void trocarCapa(null)}>Remover capa</button>
                )}
                <button type="button" className="botao botao--neutro botao--p botao--sobre" onClick={() => setEnvioCapa(true)} data-testid="config-capa-campanha">
                  <ImageUp size={13} aria-hidden="true" /> {capaAtual ? "Trocar capa" : "Escolher capa"}
                </button>
              </div>
              <div className="cfg-a-texto">
                <span className="cfg-a-sobr">◆ Narrador</span>
                <label className="cfg-a-nome" htmlFor={idNome} data-vazio={nomeVazio || undefined}>
                  <input id={idNome} value={nome} maxLength={120} placeholder="Nome da campanha" aria-label="Nome da campanha"
                    data-testid="config-nome-campanha" onChange={(e) => mudarNome(e.target.value)} />
                  <Pencil size={14} aria-hidden="true" />
                </label>
                {nomeVazio
                  ? <span className="cfg-a-erro" role="alert">Dê um nome à campanha.</span>
                  : <span className="cfg-a-meta">{regiao ? `Região · ${REGIOES_V12[regiao].nome}` : "Sem região"} · Rank {ranking}</span>}
              </div>
            </div>

            <div className="cfg-a-bloco">
              <div className="pt-gestao-cab"><span className="og-tag">Personagens novos</span><i /></div>
              <div className="cfg-grupo">
                <span className="og-tag cfg-rotulo">Região onde começam</span>
                <div className="cfg-chips" role="group" aria-label="Região onde os personagens começam" data-testid="config-regiao-campanha">
                  {REGIOES.map((id) => {
                    const on = regiao === id;
                    return (
                      <button key={id} type="button" aria-pressed={on} className="cfg-chip" onClick={() => mudarRegiao(on ? null : id)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/forja/regioes/${id}.webp`} alt="" />
                        {on && <span className="cfg-chip-check" aria-hidden="true"><Check size={11} strokeWidth={3.4} /></span>}
                        <span className="cfg-chip-nome">{REGIOES_V12[id].nome}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="cfg-grupo">
                <span className="og-tag cfg-rotulo">Ranking em que começam</span>
                <div className="pt-chips cfg-ranks" role="group" aria-label="Ranking em que os personagens começam" data-testid="config-ranking-campanha">
                  {RANKINGS_V12.map((rank) => (
                    <button key={rank} type="button" aria-pressed={ranking === rank} className="pt-chip" onClick={() => mudarRanking(rank)}>{rank}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {envioCapa && (
        <EnvioImagem
          titulo="ARTE DE CAPA"
          canal="UPLOAD://CAPA"
          forma="livre"
          atual={capaAtual}
          erro={salvar.tipo === "erro" ? salvar.mensagem : null}
          enviando={salvar.tipo === "salvando"}
          rotuloUsar="USAR COMO CAPA"
          onUsar={(arquivo) => trocarCapa(arquivo)}
          onRemover={capaAtual ? () => trocarCapa(null) : undefined}
          fechar={() => setEnvioCapa(false)}
        />
      )}
    </div>,
    document.body,
  );
}
