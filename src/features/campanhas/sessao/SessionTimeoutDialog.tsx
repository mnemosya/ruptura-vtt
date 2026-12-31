"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { changeOnlineSession, continueOnlineSession, type OnlineSession } from "@/lib/campaign/onlineSessionActions";
import styles from "./SessionTimeoutDialog.module.css";

/** Segundos entre o aviso e o encerramento (`confirmation_deadline`, migração 0140). */
const PRAZO = 600;

export function SessionTimeoutDialog({ campaignId, session, clockOffset, syncError, reload }: {
  campaignId: string; session: OnlineSession; clockOffset: number;
  syncError: string | null; reload: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remaining = Math.max(0, Math.ceil((Date.parse(session.confirmation_deadline!) - now - clockOffset) / 1000));

  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(timer);
      dialog?.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { if (remaining === 0) void reload(); }, [remaining, reload]);

  async function respond(keep: boolean) {
    if (pending.current || remaining === 0) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = keep
        ? await continueOnlineSession(campaignId, session.id, session.confirmation_deadline!)
        : await changeOnlineSession(campaignId, false, session.id);
      if (!result.ok) setError(result.error);
      await reload();
    } catch {
      setError("Falha de conexão. Sua confirmação não foi enviada. Tente novamente.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const parado = busy || remaining === 0;
  // Faixa de ponta a ponta, com a mesa à vista em cima e embaixo. O `<dialog>`
  // nativo a põe por cima de qualquer janela aberta.
  return <dialog ref={ref} className={styles.faixa} aria-labelledby={titleId} aria-describedby={descriptionId}
    style={{ "--parte": Math.min(1, remaining / PRAZO) } as CSSProperties}
    onCancel={event => event.preventDefault()} onKeyDown={event => event.stopPropagation()}>
    <i className={styles.fio} aria-hidden="true" />
    <div className={styles.dentro}>
      <b className={styles.numero} role="timer" aria-live="off">{`${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}</b>
      <div className={styles.texto}>
        <h2 id={titleId}>A sessão vai encerrar</h2>
        <p id={descriptionId}>{remaining > 0 ? "Nenhum jogador está conectado há 30 minutos." : "Prazo esgotado. Sincronizando encerramento…"}</p>
        {(error || syncError) && <p className={styles.erro} role="alert">{error || syncError}</p>}
      </div>
      <div className={styles.acoes}>
        <button type="button" className="botao botao--solid" disabled={parado} onClick={() => void respond(true)}>Continuar por 30 min</button>
        <button type="button" className="botao botao--neutro botao--ghost" disabled={parado} onClick={() => void respond(false)}>Encerrar agora</button>
      </div>
    </div>
  </dialog>;
}
