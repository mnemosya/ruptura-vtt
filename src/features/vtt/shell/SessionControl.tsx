"use client";

import { useEffect, useRef, useState } from "react";
import { EyeOff, Play, Square } from "lucide-react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { useOnlineSession } from "@/features/campanhas/sessao/OnlineSessionProvider";
import { changeOnlineSession } from "@/lib/campaign/onlineSessionActions";
import { readAppearOffline } from "@/lib/campaign/presencePreferenceActions";
import { dataHoraDaMesa, horaDaMesa } from "@/lib/datas";

export function SessionControl() {
  const { campaignId, isNarrator, realtimeAuthDegradado, sessionSyncStatus } = useCampaignSession();
  const { session, loading, error, reload } = useOnlineSession();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /**
   * `null` enquanto não se sabe: a ausência de resposta não pode
   * aparecer como "você está visível" para quem pediu para se esconder.
   */
  const [aparecerOffline, setAparecerOffline] = useState<boolean | null>(null);
  useEffect(() => {
    let vivo = true;
    void readAppearOffline().then((r) => { if (vivo && !r.error) setAparecerOffline(r.appearOffline); });
    return () => { vivo = false; };
  }, []);
  const online = !!session && session.ended_at === null;
  const degraded = realtimeAuthDegradado || sessionSyncStatus === "error";

  async function change(next: boolean, expected: string | null) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const result = await changeOnlineSession(campaignId, next, expected);
      if (!result.ok) setActionError(result.error);
      setConfirmation(null);
      await reload();
    } catch {
      setActionError("Falha de conexão. Atualize para conferir o estado da sessão.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const confirming = isNarrator && !loading && !error && confirmation === session?.id && online;
  return <div className="rv-session" data-testid="vtt-session-control" aria-busy={busy}>
    {confirming ? <div className="rv-session-confirm">
      <p className="rv-session-question">Encerrar a sessão?</p>
      <p className="rv-session-note">O histórico fica salvo. Você poderá iniciar uma nova sessão quando quiser.</p>
      <div className="rv-session-actions">
        <button type="button" role="menuitem" className="botao botao--neutro botao--outline botao--m rv-session-button" disabled={busy} onClick={() => setConfirmation(null)}>Voltar</button>
        <button type="button" role="menuitem" className="botao botao--vermelho botao--outline botao--m rv-session-button rv-session-button--danger" disabled={busy} onClick={() => void change(false, confirmation)}>{busy ? "Encerrando…" : "Encerrar"}</button>
      </div>
    </div> : <div className="rv-session-line">
      <div role="status">
        <div className="rv-session-status" data-online={!loading && !error && online}>
          {!loading && !error && <span className="rv-session-dot" aria-hidden="true" />}
          {loading ? "Consultando…" : error ? "Indisponível" : online ? "ONLINE" : "OFFLINE"}
        </div>
        {!loading && !error && online && session && <div className="rv-session-time">
          <time dateTime={session.started_at} title={dataHoraDaMesa(session.started_at)}>Desde {horaDaMesa(session.started_at, { hour: "2-digit", minute: "2-digit" })}</time>
        </div>}
      </div>
      {isNarrator && !loading && !error && <button type="button" role="menuitem" className={`botao ${online ? "botao--neutro" : "botao--laranja botao--tonal"} botao--m rv-session-toggle`} disabled={busy} onClick={() => online ? setConfirmation(session.id) : void change(true, null)}>
        {online ? <Square size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
        {busy ? "Iniciando…" : online ? "Encerrar" : "Iniciar sessão"}
      </button>}
    </div>}
    {/* Diz as DUAS coisas de propósito. Saber que está escondido sem
        saber que a presença escondida não segura a sessão é como se vê
        a mesa fechar sozinha sem entender por quê. */}
    {aparecerOffline && <p role="status" className="rv-session-aviso" data-testid="vtt-aviso-offline">
      <EyeOff size={13} aria-hidden="true" />
      Você está aparecendo offline. Ninguém vê que você está aqui — nem o narrador — e sua presença não segura a sessão aberta.
    </p>}
    {degraded && <p role="status" className="rv-session-note">Sincronização interrompida. Atualize o estado da sessão.</p>}
    {(error || actionError) && <p role="alert" className="rv-session-note">{actionError ?? error}</p>}
    {(error || actionError || degraded) && <button type="button" role="menuitem" className="botao botao--neutro botao--m rv-session-button" disabled={busy} onClick={() => void reload()}>Atualizar sessão</button>}
  </div>;
}
