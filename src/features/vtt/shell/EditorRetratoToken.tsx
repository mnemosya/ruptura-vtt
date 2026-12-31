"use client";

/**
 * Editor de retrato de token — COMPARTILHADO entre dois donos.
 *
 * Existe porque o backend novo, sozinho, não entregava nada ao jogador:
 * `edit_vtt_token` (0076) é narrador-only e o gerenciador de token
 * inteiro também é — no menu contextual, quem controla o token sem ser
 * narrador recebe rotação e mais nada. Uma RPC estreita
 * (`set_vtt_token_portrait_image`, 0101) sem um lugar de onde chamá-la
 * seria backend sem porta.
 *
 * Então este componente é montado nos DOIS caminhos:
 *   • o menu contextual do token, em "Alterar retrato", quando a pessoa
 *     controla o token — é por aqui que o jogador entra;
 *   • `GerenciadorToken`, no lugar do antigo campo de URL solto — é por
 *     aqui que o narrador entra.
 *
 * O gerenciador completo NÃO é aberto para jogador: ele tem lado,
 * vertente, visibilidade e PV, que continuam decisão do narrador.
 * Compartilhar o editor pequeno é o que dá acesso ao retrato sem dar
 * acesso ao resto.
 *
 * ── UM RETRATO, UMA ORIGEM ──────────────────────────────────────────
 * As duas abas são MUTUAMENTE EXCLUSIVAS, e isso é regra do banco, não
 * cortesia da interface: salvar arquivo limpa o endereço, salvar
 * endereço limpa o arquivo. Guardar os dois com precedência silenciosa
 * faria a pessoa não saber qual está valendo — e o dia em que o
 * endereço externo saísse do ar, o retrato "voltaria" sozinho para uma
 * imagem antiga.
 *
 * Componente de APRESENTAÇÃO + chamada de ação: ele conhece o fluxo de
 * upload (que é dele), mas nenhuma regra de token.
 */

import { JanelaRetratoToken } from "@/features/ficha/console/JanelaRetratoToken";
import type { EstiloToken } from "@/lib/vtt/estiloToken";
import { useEffect, useRef, useState } from "react";
import { ImageUp, Link2, Loader2, Trash2, TriangleAlert, UserRound } from "lucide-react";
import {
  enviarParaUrlAssinada,
  dadosDaInteira,
  prepararRetrato,
} from "@/lib/vtt/imagePreparation";
import { EnvioImagem } from "@/features/ficha/console/EnvioImagem";
import {
  definirRetratoImagemAction,
  definirRetratoUrlAction,
  finalizarUploadRetratoAction,
  guardarImagemInteiraAction,
  reservarUploadAction,
} from "@/lib/vtt/imageActions";

export interface PropsEditorRetratoToken {
  campaignId: string;
  tokenId: string;
  /** Revisão lida — vai como `expected_revision` e é o que impede sobrescrita silenciosa. */
  revision: number;
  retratoUrlAtual: string | null;
  /** URL JÁ ASSINADA do que está sendo desenhado (o componente não assina nada sozinho). */
  previewAtual: string | null;
  /**
   * De onde vem a cara atual. `herdado` é o caso que faltava: a imagem
   * na tela é o avatar da FICHA, e este editor não manda nela — oferecer
   * "Remover" ali removeria o nada e deixaria a imagem no lugar, que foi
   * exatamente o que confundiu na mesa.
   */
  origem: "arquivo" | "endereco" | "herdado" | "nenhum";
  /** Nome do personagem, para dizer de onde a herança vem. */
  nomePersonagem: string | null;
  /**
   * `salvo` é o que a RPC devolveu — id do arquivo, endereço e a
   * REVISÃO nova. Quem hospeda aplica isso no token em memória: o canal
   * de Realtime também avisa, mas quem acabou de salvar não pode ficar
   * esperando o próprio eco pra ver o que fez.
   */
  onConcluido: (opcoes?: {
    manterAberto?: boolean;
    salvo?: { revision: number; retratoImageId: string | null; retratoUrl: string | null };
  }) => void;
  onCancelar: () => void;
  /** Moldura do token, só para a prévia. */
  estilo?: EstiloToken | null;
}

type Aba = "arquivo" | "endereco";

/**
 * O `jsonb` que as três RPCs de retrato devolvem, em forma tipada.
 * Devolve `undefined` quando o formato não é o esperado — aí quem
 * hospeda cai no caminho do Realtime, que continua valendo.
 */
function lerRetratoSalvo(dados: unknown) {
  if (!dados || typeof dados !== "object") return undefined;
  const d = dados as Record<string, unknown>;
  if (typeof d.revision !== "number") return undefined;
  return {
    revision: d.revision,
    retratoImageId: typeof d.retrato_image_id === "string" ? d.retrato_image_id : null,
    retratoUrl: typeof d.retrato_url === "string" ? d.retrato_url : null,
  };
}

export function EditorRetratoToken({
  campaignId, tokenId, revision, retratoUrlAtual, previewAtual,
  origem, nomePersonagem, estilo, onConcluido, onCancelar,
}: PropsEditorRetratoToken) {
  const [aba, setAba] = useState<Aba>(origem === "endereco" ? "endereco" : "arquivo");
  const [url, setUrl] = useState(retratoUrlAtual ?? "");
  /** Modal de envio aberto (escolher, enquadrar, usar). Nada sobe antes do "usar". */
  const [enviando, setEnviando] = useState(false);
  const [arquivoSolto, setArquivoSolto] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Não há object URL de longa vida aqui: o blob do recorte é criado e
  // consumido dentro de `recortarEEnviar`, e o preview do arquivo
  // escolhido pertence ao `RecorteImagem`, que o revoga sozinho.

  async function recortarEEnviar(arquivo: File, recorte: { x: number; y: number; tamanho: number }): Promise<boolean> {
    setOcupado(true);
    setErro(null);
    try {
      // O recorte é o que o mapa desenha; a imagem inteira vai junto,
      // para "Ver retrato".
      const preparada = await prepararRetrato(arquivo, recorte);
      const concluir = async (dados: unknown): Promise<boolean> => {
        const inteira = preparada.inteira
          ? await guardarImagemInteiraAction(campaignId, preparada.sha256, { tokenId }, dadosDaInteira(preparada.inteira))
              .catch(() => ({ ok: false, erro: undefined }))
          : { ok: true, erro: undefined };
        onConcluido({ manterAberto: !inteira.ok, salvo: lerRetratoSalvo(dados) });
        if (!inteira.ok) setErro(`O retrato foi salvo só com o recorte: ${inteira.erro ?? "a imagem inteira não subiu."}`);
        return inteira.ok;
      };

      // Passo 1: autoriza pela intenção e reserva quota. É aqui que o
      // servidor decide se ESTA pessoa pode mexer neste token.
      const reserva = await reservarUploadAction(campaignId, preparada.sha256, "retrato", tokenId);
      if (!reserva.ok || !reserva.dados) throw new Error(reserva.erro ?? "Não foi possível preparar o envio.");

      // Conteúdo repetido já está lá: liga direto, sem subir de novo.
      if (reserva.dados.reutilizado) {
        const r = await definirRetratoImagemAction(campaignId, tokenId, reserva.dados.assetId, revision);
        if (!r.ok) throw new Error(r.erro ?? "Não foi possível definir o retrato.");
        return await concluir(r.dados);
      }

      // Passo 2: `PUT` na capability. O browser não usa credencial
      // própria em momento nenhum.
      await enviarParaUrlAssinada(reserva.dados.uploadUrl!, preparada.blob);

      // Passo 3: o servidor decodifica o que chegou e, na mesma
      // transação, promove o arquivo e liga ao token.
      const fim = await finalizarUploadRetratoAction(
        campaignId, reserva.dados.reservaId!, preparada.sha256, tokenId, revision,
      );
      if (!fim.ok) throw new Error(fim.erro ?? "Não foi possível concluir o envio.");
      return await concluir(fim.dados);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao enviar a imagem.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function salvarUrl() {
    setOcupado(true);
    setErro(null);
    const r = await definirRetratoUrlAction(campaignId, tokenId, url.trim() || null, revision);
    setOcupado(false);
    if (!r.ok) { setErro(r.erro ?? "Não foi possível salvar o endereço."); return; }
    onConcluido({ salvo: lerRetratoSalvo(r.dados) });
  }

  /**
   * Remove o retrato PRÓPRIO do token. Não fecha a janela: remover é um
   * ajuste, não um fim de tarefa — e fechar escondia o resultado
   * justamente de quem acabou de pedir a mudança. Quem fecha é "Fechar".
   *
   * Se o token for de um personagem com avatar, a cara NÃO some: a
   * herança volta a valer. A janela diz isso antes de a pessoa clicar,
   * para o resultado não parecer uma imagem antiga ressuscitando.
   */
  async function remover(): Promise<boolean> {
    setOcupado(true);
    setErro(null);
    const r = await definirRetratoImagemAction(campaignId, tokenId, null, revision);
    setOcupado(false);
    if (!r.ok) { setErro(r.erro ?? "Não foi possível remover o retrato."); return false; }
    onConcluido({ manterAberto: true, salvo: lerRetratoSalvo(r.dados) });
    return true;
  }

  const previewMostrado = previewAtual;
    // Só há o que remover quando o retrato é DESTE token.
  const temProprio = origem === "arquivo" || origem === "endereco";
  /**
   * O token tem ficha, então remover o retrato próprio pode não deixar
   * vazio — a herança volta a valer SE a ficha tiver avatar. Este
   * componente não sabe se tem (o id do avatar é coluna de
   * `characters`, fora da projeção do HUD), e por isso o aviso diz
   * "se houver" em vez de prometer o que não pode conferir.
   */
  const origemHerdavel = nomePersonagem !== null;

  // A mesma janela Retrato da ficha: escolher, enquadrar e usar. O estilo
  // da moldura mora na ficha (`token_moldura`), então aqui ela só mostra.
  return (
    <JanelaRetratoToken
      nome={nomePersonagem ?? undefined}
      atual={previewAtual}
      estiloInicial={estilo ?? null}
      semEstilo
      erro={erro}
      enviando={ocupado}
      aviso={origem === "herdado" ? `A imagem atual vem da ficha${nomePersonagem ? ` de ${nomePersonagem}` : ""}. Enviar aqui vale só para este token.` : null}
      onUsar={({ arquivo, recorte }) => (arquivo && recorte ? recortarEEnviar(arquivo, recorte) : true)}
      fechar={onCancelar}
    />
  );
}
