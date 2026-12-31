"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LanternasDoPersonagem } from "@/lib/character/lanternas";
import { lerDaMesa } from "../../leituras/lerDaMesa";

type PorPersonagem = Readonly<Record<string, LanternasDoPersonagem>>;
const NENHUMA: PorPersonagem = {};

/** As lanternas de quem está na cena. `reler` ao abrir o menu: a ficha pode ter mudado. */
export function useLanternas(campaignId: string, tokens: readonly { characterId?: string | null; podeControlar?: boolean }[] | undefined) {
  const chave = [...new Set((tokens ?? []).flatMap((t) => t.characterId && t.podeControlar ? [t.characterId] : []))].sort().join(",");
  const [lanternas, setLanternas] = useState<PorPersonagem>(NENHUMA);
  const vez = useRef(0);
  const reler = useCallback(() => {
    if (!chave) return;
    const minha = ++vez.current;
    lerDaMesa(campaignId, "lanternas", chave.split(",")).then((r) => {
      if (r.ok && minha === vez.current) setLanternas(r.dados);
    }).catch(() => { /* fica o que já se sabia */ });
  }, [campaignId, chave]);
  useEffect(() => { reler(); }, [reler]);
  return { lanternas, reler };
}
