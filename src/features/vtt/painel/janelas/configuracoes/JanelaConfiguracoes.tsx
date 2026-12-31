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
import { arquivarCampanhaAction, definirAjustesAction, definirRegiaoCampanhaAction, excluirCampanhaAction, passarNarracaoAction, renomearCampanhaAction } from "@/features/vtt/acoes/campanhaActions";
import { lerAjustes, type AjustesDaCampanha } from "@/lib/campaign/ajustes";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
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

const PARTES = [["personagens", "Personagens"], ["mesa", "Na mesa"], ["mapa", "Jogadores no mapa"], ["gerenciar", "Gerenciar"]] as const;
type Parte = (typeof PARTES)[number][0];
const QUEM_CRIA = [["narrador", "Só o narrador"], ["todos", "Narrador e jogadores"]] as const;
const SUBIDA = [["narrador", "O narrador libera"], ["jogador", "O jogador decide"]] as const;
type ChaveLigada = { [K in keyof AjustesDaCampanha]: AjustesDaCampanha[K] extends boolean ? K : never }[keyof AjustesDaCampanha];


export function JanelaConfiguracoes({ campaignId, onFechar: fecharDeVez }: { campaignId: string; onFechar: () => void }) {
  const { campaign, reloadCampaign, roster } = useCampaignSession();
  const [nome, setNome] = useState(campaign.name);
  const [regiao, setRegiao] = useState<RegiaoIdV12 | null>(regiaoValida(campaign.regiao));
  const [ranking, setRanking] = useState<RankingV12>(campaign.initial_ranking ?? "F");
  const [ajustes, setAjustes] = useState<AjustesDaCampanha>(() => lerAjustes(campaign.ajustes));
  const [parte, setParte] = useState<Parte>("personagens");
  /** Em Gerenciar, a ação que está pedindo confirmação, na própria linha. */
  const [confirmando, setConfirmando] = useState<"narracao" | "excluir" | null>(null);
  const [quemAssume, setQuemAssume] = useState<string | null>(null);
  const [nomeDigitado, setNomeDigitado] = useState("");
  const [gerenciando, setGerenciando] = useState(false);
  const jogadores = roster.filter((r) => r.role === "player");
  const arquivada = !!campaign.archived_at;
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
      // A recusa que o servidor explica aparece como veio; o que estoura (queda de rede) leva a frase da janela.
      if (r && typeof r === "object" && "ok" in r && !(r as { ok: boolean }).ok) {
        desfazer?.();
        setSalvar({ tipo: "erro", mensagem: (r as { erro?: string }).erro ?? padrao });
        return false;
      }
      setSalvar({ tipo: "salvo" });
      void reloadCampaign?.();
      return true;
    } catch {
      desfazer?.();
      setSalvar({ tipo: "erro", mensagem: padrao });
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

  function mudarAjuste<K extends keyof AjustesDaCampanha>(chave: K, valor: AjustesDaCampanha[K]) {
    const antes = ajustes[chave];
    setAjustes((a) => ({ ...a, [chave]: valor }));
    void gravar(() => definirAjustesAction(campaignId, { [chave]: valor }), "Não foi possível gravar o ajuste.", () => setAjustes((a) => ({ ...a, [chave]: antes })));
  }

  const chave = (id: ChaveLigada, rotulo: string, sobre: string) => (
    <label className="cfg-acao">
      <div><b>{rotulo}</b><span>{sobre}</span></div>
      <SwitchVtt quadrado checked={ajustes[id]} nomeAcessivel={rotulo} testId={`config-ajuste-${id}`} onChange={(v) => mudarAjuste(id, v)} />
    </label>
  );

  /** Ações de Gerenciar: `depois` roda só se o servidor aceitou. */
  async function gerenciar(acao: () => Promise<{ ok: boolean; erro?: string }>, padrao: string, depois: () => void) {
    setGerenciando(true);
    setSalvar({ tipo: "salvando" });
    try {
      const r = await acao();
      if (!r.ok) { setSalvar({ tipo: "erro", mensagem: r.erro ?? padrao }); return; }
      depois();
    } catch {
      setSalvar({ tipo: "erro", mensagem: padrao });
    } finally {
      setGerenciando(false);
    }
  }
  const cancelarConfirmacao = () => { setConfirmando(null); setQuemAssume(null); setNomeDigitado(""); };
  const arquivar = () => gerenciar(() => arquivarCampanhaAction(campaignId, !arquivada), "Não foi possível arquivar a campanha.", () => {
    // Arquivada, ela sai de Minhas Campanhas: a mesa fecha junto. Restaurar deixa a mesa aberta.
    if (arquivada) { setSalvar({ tipo: "salvo" }); void reloadCampaign(); } else window.location.assign("/mesas");
  });
  const passarNarracao = () => quemAssume && gerenciar(() => passarNarracaoAction(campaignId, quemAssume), "Não foi possível passar a narração.", () => window.location.reload());
  const excluir = () => gerenciar(() => excluirCampanhaAction(campaignId, nomeDigitado), "Não foi possível excluir a campanha.", () => window.location.assign("/mesas"));

  const trocarCapa = (arquivo: File | null) => gravar(() => setCampaignCover(campaignId, arquivo), "Não foi possível trocar a capa.");

  if (!montado) return null;
  const nomeVazio = !nome.trim();
  // A capa enviada vem da campanha; a região, do que está na tela, para a arte trocar junto com o clique.
  const arte = arteDaCampanha({ id: campaign.id, regiao, cover_path: campaign.cover_path });
  const capaAtual = campaign.cover_path ? arte.url : null;

  return createPortal(
    <div className="og-fundo rc-cursor-scope" data-saindo={saindo || undefined}
      onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={janela} className="og og-ch cfg" role="dialog" aria-modal="true" aria-label="Configurações da mesa"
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

            <div className="cfg-c">
              <nav className="og-trilha" aria-label="Partes das configurações">
                {PARTES.map(([id, rotulo]) => (
                  <button key={id} type="button" className="og-cat" aria-current={parte === id} onClick={() => { setParte(id); setSalvar((x) => (x.tipo === "erro" ? { tipo: "parado" } : x)); }} data-testid={`config-parte-${id}`}><span>{rotulo}</span></button>
                ))}
              </nav>
              <div className="cfg-c-corpo og-rol">
                {parte === "personagens" && <>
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
                  <div className="cfg-grupo">
                    <span className="og-tag cfg-rotulo">Quem cria personagem</span>
                    <div className="pt-chips" role="group" aria-label="Quem cria personagem">
                      {QUEM_CRIA.map(([id, rotulo]) => <button key={id} type="button" aria-pressed={ajustes.quemCria === id} className="pt-chip" onClick={() => mudarAjuste("quemCria", id)}>{rotulo}</button>)}
                    </div>
                  </div>
                  <div className="cfg-grupo">
                    <span className="og-tag cfg-rotulo">Subida de ranking</span>
                    <div className="pt-chips" role="group" aria-label="Subida de ranking">
                      {SUBIDA.map(([id, rotulo]) => <button key={id} type="button" aria-pressed={ajustes.subidaDeRanking === id} className="pt-chip" onClick={() => mudarAjuste("subidaDeRanking", id)}>{rotulo}</button>)}
                    </div>
                  </div>
                  {chave("aceitaTrazidos", "Aceitar personagens de outras campanhas", "O jogador traz uma cópia de um personagem que já tem.")}
                </>}
                {parte === "mesa" && <>
                  {chave("pausarSemNarrador", "Pausar a mesa sem o narrador", "Com o narrador fora, os jogadores não movem tokens nem agem no mapa. Ficha e Chat Log continuam abertos.")}
                  {chave("pvDosPnAVista", "Mostrar a barra de PV dos PN aos jogadores", "Todo PN novo entra no mapa com a barra à vista. Dá para mudar em cada token.")}
                  {chave("rolagensEscondidas", "Esconder as rolagens do narrador", "Toda rolagem do narrador já começa marcada como só dele. Dá para abrir uma a uma.")}
                  {chave("liberarUmAUm", "Liberar ataques e testes um a um", "O ataque ou teste de um jogador só vale depois que o narrador libera. Dá para mudar em cada combate.")}
                  {chave("mercadoAberto", "Abrir o Mercado aos jogadores", "Os jogadores compram quando quiserem.")}
                  {chave("guardarChat", "Guardar o Chat Log entre sessões", "Mensagens e rolagens das sessões anteriores continuam à vista.")}
                </>}
                {parte === "mapa" && <>
                  {chave("moverForaDoTurno", "Mover o token depois de encerrar o turno", "Em combate, o jogador ainda anda depois de encerrar o turno na rodada.")}
                  {chave("medir", "Medir distâncias", "Os jogadores usam a régua no mapa.")}
                  {chave("marcar", "Marcar no mapa", "Os jogadores fazem marcações que a mesa toda vê.")}
                </>}
                {parte === "gerenciar" && <>
                  <div className="cfg-acao" data-aberta={confirmando === "narracao" || undefined}>
                    <div><b>Passar a narração</b><span>Outra pessoa da mesa assume como narrador. Você continua na campanha, jogando.</span></div>
                    {confirmando !== "narracao" && <button type="button" className="botao botao--outline botao--neutro botao--p" disabled={!jogadores.length} onClick={() => { cancelarConfirmacao(); setConfirmando("narracao"); }} data-testid="config-passar-narracao">Escolher quem assume</button>}
                    {confirmando === "narracao" && (
                      <div className="cfg-confirma">
                        <div className="pt-chips" role="group" aria-label="Quem assume a narração">
                          {jogadores.map((j) => <button key={j.userId} type="button" className="pt-chip" aria-pressed={quemAssume === j.userId} onClick={() => setQuemAssume(j.userId)}>{j.displayName}</button>)}
                        </div>
                        <div className="cfg-confirma-botoes">
                          <button type="button" className="botao botao--outline botao--neutro botao--p" onClick={cancelarConfirmacao}>Cancelar</button>
                          <button type="button" className="botao botao--solid botao--p" disabled={!quemAssume || gerenciando} onClick={passarNarracao} data-testid="config-passar-narracao-confirmar">Passar a narração</button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="cfg-acao">
                    {arquivada
                      ? <div><b>Restaurar campanha</b><span>A campanha volta para Minhas Campanhas.</span></div>
                      : <div><b>Arquivar campanha</b><span>A campanha some de Minhas Campanhas e pode ser restaurada depois.</span></div>}
                    <button type="button" className="botao botao--outline botao--neutro botao--p" disabled={gerenciando} onClick={arquivar} data-testid="config-arquivar-campanha">{arquivada ? "Restaurar" : "Arquivar"}</button>
                  </div>
                  <div className="cfg-acao" data-aberta={confirmando === "excluir" || undefined}>
                    <div><b>Excluir campanha</b><span>Apaga de vez as cenas e os registros. Os personagens ficam sem campanha, na conta de quem os criou.</span></div>
                    {confirmando !== "excluir" && <button type="button" className="botao botao--outline botao--vermelho botao--p" onClick={() => { cancelarConfirmacao(); setConfirmando("excluir"); }} data-testid="config-excluir-campanha">Excluir</button>}
                    {confirmando === "excluir" && (
                      <div className="cfg-confirma">
                        <label className="og-tag cfg-rotulo" htmlFor={`${idNome}-excluir`}>Digite o nome da campanha</label>
                        <input id={`${idNome}-excluir`} className="pt-campo" value={nomeDigitado} autoFocus autoComplete="off" spellCheck={false} placeholder={campaign.name} onChange={(e) => setNomeDigitado(e.target.value)} data-testid="config-excluir-nome" />
                        <div className="cfg-confirma-botoes">
                          <button type="button" className="botao botao--outline botao--neutro botao--p" onClick={cancelarConfirmacao}>Cancelar</button>
                          <button type="button" className="botao botao--solid botao--vermelho botao--p" disabled={nomeDigitado.trim() !== campaign.name.trim() || gerenciando} onClick={excluir} data-testid="config-excluir-confirmar">Excluir de vez</button>
                        </div>
                      </div>
                    )}
                  </div>
                </>}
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
