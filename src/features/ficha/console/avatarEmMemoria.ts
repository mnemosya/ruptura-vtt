"use client";

/**
 * Avatar da ficha guardado enquanto a aba viver.
 *
 * Fechar a ficha desmonta o console, e cada assinatura nova é uma URL
 * diferente: o cache HTTP do navegador nunca acertava e a imagem era
 * baixada de novo a cada abertura. Aqui fica o ARQUIVO (blob), que não
 * vence como a URL assinada; o servidor só é consultado para saber se o
 * avatar ainda é o mesmo.
 *
 * Na primeira abertura quem adianta é a lista de personagens: ela já
 * mostra os retratos, então a ficha parte da mesma imagem em vez de
 * esperar o servidor dizer qual é.
 */

import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";

const guardados = new Map<string, { imageId: string; url: string }>();
/** O que a lista de personagens mostra — confirmado no servidor a cada abertura. */
const daLista = new Map<string, { imageId: string; url: string }>();
const adiantando = new Map<string, Promise<string | null>>();
const emAndamento = new Map<string, Promise<string | null | undefined>>();

export function avatarGuardado(characterId: string | null): string | null {
  return (characterId && guardados.get(characterId)?.url) || null;
}

/** O avatar mudou por aqui: descarta o guardado e qualquer busca em curso. */
export function esquecerAvatar(characterId: string): void {
  guardados.delete(characterId);
  daLista.delete(characterId);
  emAndamento.delete(characterId);
}

/** A lista chegou com este retrato (ou sem nenhum). */
export function conhecerAvatar(characterId: string, imageId: string | null | undefined, url: string | null | undefined): void {
  if (imageId && url) daLista.set(characterId, { imageId, url });
  else daLista.delete(characterId);
}

/** Guarda o arquivo que a lista já baixou; `null` quando ela não o conhece. */
export function adiantarAvatar(characterId: string): Promise<string | null> {
  const guardado = avatarGuardado(characterId);
  if (guardado) return Promise.resolve(guardado);
  const corrente = adiantando.get(characterId);
  if (corrente) return corrente;
  const conhecido = daLista.get(characterId);
  if (!conhecido) return Promise.resolve(null);
  const ida = fetch(conhecido.url)
    .then((x) => (x.ok ? x.blob() : null))
    .then((blob) => {
      // Trocado ou removido no meio do caminho: o arquivo já não vale.
      if (blob && !guardados.has(characterId) && daLista.get(characterId)?.imageId === conhecido.imageId) {
        guardados.set(characterId, { imageId: conhecido.imageId, url: URL.createObjectURL(blob) });
      }
      return avatarGuardado(characterId);
    })
    .catch(() => null)
    .finally(() => { adiantando.delete(characterId); });
  adiantando.set(characterId, ida);
  return ida;
}

/** URL do avatar atual; `null` = sem avatar; `undefined` = não deu para saber. */
export function buscarAvatar(campaignId: string, characterId: string): Promise<string | null | undefined> {
  const corrente = emAndamento.get(characterId);
  if (corrente) return corrente;

  const valida = () => emAndamento.get(characterId) === busca;
  const busca: Promise<string | null | undefined> = (async () => {
    const [r] = await Promise.all([lerDaMesa(campaignId, "avatar", characterId), adiantarAvatar(characterId)]);
    if (!valida() || !r.ok || !r.dados) return undefined;
    const { imageId, url } = r.dados;
    if (!imageId) { guardados.delete(characterId); daLista.delete(characterId); return null; }
    if (!url) return undefined;
    const anterior = guardados.get(characterId);
    if (anterior?.imageId === imageId) return anterior.url;

    const blob = await fetch(url).then((x) => (x.ok ? x.blob() : null)).catch(() => null);
    if (!valida()) return undefined;
    // Sem o arquivo em mãos, a URL assinada ainda serve para esta abertura.
    if (!blob) return url;
    const local = URL.createObjectURL(blob);
    guardados.set(characterId, { imageId, url: local });
    return local;
  })().catch(() => undefined).finally(() => { if (valida()) emAndamento.delete(characterId); });
  emAndamento.set(characterId, busca);
  return busca;
}
