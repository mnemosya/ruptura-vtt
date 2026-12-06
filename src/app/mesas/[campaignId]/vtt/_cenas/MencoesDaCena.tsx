"use client";

/**
 * "Mencionada em" de uma cena (PRD 4.9): cena não tem página no
 * Organizador, então as páginas que a citam aparecem no menu do cartão.
 */

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AtSign } from "lucide-react";
import { mencionadaEm, type Mencao } from "../../../../../lib/campaign/narrativeActions";

const nomeDe = (m: Mencao) => m.titulo?.trim()
  || (m.tipo === "sessao" ? `Sessão · ${new Date(m.acontecida_em ?? m.criado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}` : "Sem título");

export function MencoesDaCena({ sceneId }: { sceneId: string }) {
  const { campaignId } = useParams<{ campaignId: string }>();
  const [lista, setLista] = useState<Mencao[] | null>(null);
  useEffect(() => {
    let vivo = true;
    void mencionadaEm(campaignId, sceneId).then((r) => { if (vivo) setLista(r.ok ? r.data : []); });
    return () => { vivo = false; };
  }, [campaignId, sceneId]);
  if (!lista?.length) return null;
  return (
    <>
      <span className="rv-cena-menu-fio" aria-hidden="true" />
      <span className="rv-cena-menu-item" aria-disabled="true" data-testid="cena-mencionada-em" style={{ cursor: "default", opacity: 1 }}>
        <AtSign size={12} aria-hidden="true" /> Mencionada em {lista.length}
      </span>
      {lista.slice(0, 6).map((m) => (
        <span key={m.id} className="rv-cena-menu-item" style={{ cursor: "default", paddingLeft: 28, opacity: .8 }}>{nomeDe(m)}</span>
      ))}
    </>
  );
}
