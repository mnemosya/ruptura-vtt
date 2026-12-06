"use client";

/**
 * Bloco de imagem (PRD 3.6): arquivo da campanha pelo pipeline do VTT
 * (WebP, 10 MB, SVG e GIF recusados), legenda opcional, três tamanhos,
 * clique abre grande. A URL é assinada na hora (vence em 5 min); o
 * documento guarda só o id do arquivo.
 */

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { ImageIcon, ImageUp, X } from "lucide-react";
import {
  assinarImagensAction, cancelarUploadAction, finalizarUploadChatAction, reservarUploadAction,
} from "../../../../_acoes/imageActions";
import { enviarParaUrlAssinada, prepararImagem, validarArquivo } from "../../../../../../../../lib/vtt/imagePreparation";
import type { TamanhoImagem } from "./extensoes";

export const ContextoImagem = createContext<{ campaignId: string; editavel: boolean }>({ campaignId: "", editavel: false });

/** Sobe o arquivo e devolve o id dele na campanha. Recusas vêm como erro com o motivo. */
export async function enviarImagem(campaignId: string, arquivo: File) {
  validarArquivo(arquivo);
  const preparada = await prepararImagem(arquivo);
  URL.revokeObjectURL(preparada.previewUrl);
  const reserva = await reservarUploadAction(campaignId, preparada.sha256, "chat");
  if (!reserva.ok || !reserva.dados) throw new Error(reserva.erro ?? "Não foi possível preparar o envio.");
  if (reserva.dados.reutilizado) {
    return { assetId: reserva.dados.assetId, largura: preparada.widthPx, altura: preparada.heightPx };
  }
  try {
    await enviarParaUrlAssinada(reserva.dados.uploadUrl!, preparada.blob);
    const fim = await finalizarUploadChatAction(campaignId, reserva.dados.reservaId!, preparada.sha256);
    if (!fim.ok || !fim.dados) throw new Error(fim.erro ?? "Não foi possível concluir o envio.");
    return { assetId: fim.dados.assetId, largura: preparada.widthPx, altura: preparada.heightPx };
  } catch (e) {
    void cancelarUploadAction(campaignId, reserva.dados.reservaId!);
    throw e;
  }
}

const cache = new Map<string, { url: string; ate: number }>();

async function urlDe(campaignId: string, assetId: string): Promise<string | null> {
  const c = cache.get(assetId);
  if (c && c.ate > Date.now()) return c.url;
  const r = await assinarImagensAction(campaignId, [assetId]);
  const url = r.ok ? r.dados?.[assetId] ?? null : null;
  if (url) cache.set(assetId, { url, ate: Date.now() + 4 * 60 * 1000 });
  return url;
}

/** URL assinada de uma imagem da campanha (com cache de 4 min). */
export const urlDaImagem = urlDe;

const TAMANHOS: { id: TamanhoImagem; nome: string }[] = [
  { id: "p", nome: "Pequeno" }, { id: "m", nome: "Médio" }, { id: "g", nome: "Largura toda" },
];

export function ImagemBloco({ node, updateAttributes, selected }: ReactNodeViewProps) {
  const { campaignId, editavel } = useContext(ContextoImagem);
  const assetId = node.attrs.assetId as string | null;
  const tamanho = (node.attrs.tamanho as TamanhoImagem) ?? "g";
  const [url, setUrl] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [grande, setGrande] = useState(false);
  const [subindo, setSubindo] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  async function subir(f: File) {
    setSubindo("Enviando…");
    try {
      const r = await enviarImagem(campaignId, f);
      updateAttributes({ assetId: r.assetId, largura: r.largura, altura: r.altura, origem: null });
      setSubindo(null);
    } catch (e) {
      setSubindo(e instanceof Error ? e.message : "Não foi possível enviar a imagem.");
    }
  }

  useEffect(() => {
    let vivo = true;
    setUrl(null); setFalhou(false);
    if (!assetId) return;
    urlDe(campaignId, assetId).then((u) => { if (vivo) { setUrl(u); setFalhou(!u); } });
    return () => { vivo = false; };
  }, [campaignId, assetId]);

  useEffect(() => {
    if (!grande) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setGrande(false); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [grande]);

  const ratio = node.attrs.largura && node.attrs.altura ? `${node.attrs.largura} / ${node.attrs.altura}` : "16 / 9";

  return (
    <NodeViewWrapper className="og-ed-imagem" data-tamanho={tamanho} data-selecionada={selected || undefined}>
      <div className="og-ed-imagem-quadro" style={{ aspectRatio: url ? undefined : ratio }} data-drag-handle>
        {url ? (
          <button type="button" className="og-ed-imagem-abrir" onClick={() => setGrande(true)} aria-label="Abrir a imagem grande">
            <img src={url} alt={(node.attrs.legenda as string) || ""} draggable={false} onError={() => { cache.delete(assetId!); setFalhou(true); setUrl(null); }} />
          </button>
        ) : (
          <span className="og-ed-imagem-vazia">
            <ImageIcon size={28} strokeWidth={1.5} aria-hidden="true" />
            {falhou && <span>Imagem indisponível</span>}
            {!assetId && node.attrs.origem && <span>{String(node.attrs.origem)}</span>}
            {!assetId && editavel && (
              <span contentEditable={false} style={{ display: "contents" }}>
                <button type="button" className="og-sec" onClick={() => arquivo.current?.click()} data-testid="organizador-subir-imagem">
                  <ImageUp size={14} aria-hidden="true" />Subir imagem
                </button>
                {subindo && <span>{subindo}</span>}
                <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" hidden
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void subir(f); }} />
              </span>
            )}
          </span>
        )}
        {editavel && selected && (
          <span className="og-ed-imagem-tam" contentEditable={false}>
            {TAMANHOS.map((t) => (
              <button key={t.id} type="button" data-on={t.id === tamanho || undefined} onClick={() => updateAttributes({ tamanho: t.id })}>{t.nome}</button>
            ))}
          </span>
        )}
      </div>
      <input className="og-ed-legenda" value={(node.attrs.legenda as string) ?? ""} placeholder={editavel ? "Legenda (opcional)" : ""}
        readOnly={!editavel} aria-label="Legenda da imagem"
        onChange={(e) => updateAttributes({ legenda: e.target.value })}
        onKeyDown={(e) => e.stopPropagation()} />
      {grande && url && (
        <div className="og-ed-luz" role="dialog" aria-label="Imagem" contentEditable={false} onClick={() => setGrande(false)}>
          <img src={url} alt={(node.attrs.legenda as string) || ""} />
          <button type="button" aria-label="Fechar" onClick={() => setGrande(false)}><X size={20} aria-hidden="true" /></button>
        </div>
      )}
    </NodeViewWrapper>
  );
}
