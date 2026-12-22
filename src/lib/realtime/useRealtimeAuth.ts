"use client";

/**
 * Autentica o WebSocket de Realtime fora da casca da campanha (hoje:
 * `/ficha`) e o mantém autenticado. Sem isto os canais conectam como
 * `anon`: dizem "subscribed", mas a RLS não entrega evento nenhum e
 * canal privado é recusado.
 *
 * Dentro da campanha quem faz isso é o `CampaignRealtimeProvider`, que
 * também mostra o estado na tela; aqui só a parte que renova.
 */

import { useEffect, useState } from "react";
import { refreshAccessToken } from "@/lib/auth/actions";
import { decodificarExpiracaoJwt } from "@/lib/auth/jwt";
import { setBrowserSupabaseRealtimeAuth } from "@/lib/supabase/browserClient";

const MARGEM_RENOVACAO_MS = 60_000;
const MIN_ESPERA_MS = 5_000;
const RETENTATIVA_MS = 30_000;

/** `true` depois que o primeiro token foi aplicado: só então vale assinar canal. */
export function useRealtimeAuth(tokenInicial: string | null): boolean {
  const [pronta, setPronta] = useState(false);

  useEffect(() => {
    let vivo = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function aplicar(token: string | null) {
      let espera: number | null = null;
      try {
        await setBrowserSupabaseRealtimeAuth(token);
        const expira = token ? decodificarExpiracaoJwt(token) : null;
        if (expira !== null) espera = Math.max(expira - Date.now() - MARGEM_RENOVACAO_MS, MIN_ESPERA_MS);
      } catch {
        espera = RETENTATIVA_MS;
      }
      if (!vivo) return;
      setPronta(true);
      if (espera !== null) timer = setTimeout(renovar, espera);
    }

    async function renovar() {
      const r = await refreshAccessToken().catch(() => null);
      if (!vivo) return;
      if (r?.ok && r.accessToken) void aplicar(r.accessToken);
      else if (!r?.needsLogin) timer = setTimeout(renovar, RETENTATIVA_MS);
    }

    void aplicar(tokenInicial);
    return () => { vivo = false; clearTimeout(timer); };
  }, [tokenInicial]);

  return pronta;
}
