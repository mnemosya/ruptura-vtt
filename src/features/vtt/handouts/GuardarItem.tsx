"use client";

/**
 * Handout de item, na tela de leitura: o jogador escolhe guardar o objeto
 * na mochila. Depois de guardado, a linha diz onde ele está e oferece
 * Desfazer (tira da mochila; o handout continua no Arquivo).
 */

import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { MochilaIcon } from "@/features/ficha/console/tabs";
import { guardarItemDoHandout, itemDoHandoutNaMesa, type ItemDoHandoutNaMesa } from "@/lib/campaign/handoutItemActions";

export function GuardarItem({ campaignId, entryId }: { campaignId: string; entryId: string }) {
  const [estado, setEstado] = useState<ItemDoHandoutNaMesa | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  const ler = useCallback(() => {
    void itemDoHandoutNaMesa(campaignId, entryId).then((r) => { if (r.ok) setEstado(r.data); });
  }, [campaignId, entryId]);
  useEffect(() => { ler(); }, [ler]);

  const agir = async (characterId: string, desfazer: boolean) => {
    setOcupado(true); setErro("");
    const r = await guardarItemDoHandout(campaignId, entryId, characterId, desfazer);
    setOcupado(false);
    // Outro personagem pode ter levado nesse meio-tempo: relê para mostrar com quem está.
    if (!r.ok) { setErro(r.error); ler(); return; }
    ler();
  };

  if (!estado?.personagens.length) return null;
  const { dono } = estado;
  const varios = estado.personagens.length > 1;
  return (
    <div className="guardar-item" data-testid="handout-item-guardar">
      {/* Só um personagem leva: com dono, todos veem onde está; só quem guardou desfaz. */}
      {dono ? (
        <div className="gi-linha">
          <span className="gi-ok"><Check size={15} strokeWidth={2} aria-hidden="true" /></span>
          <span className="gi-txt">Na mochila de {dono.nome}.</span>
          {dono.meu ? <button type="button" className="botao botao--neutro botao--p" disabled={ocupado} onClick={() => void agir(dono.id, true)}>Desfazer</button> : null}
        </div>
      ) : estado.personagens.map((p) => (
        <div key={p.id} className="gi-linha">
          <button type="button" className="botao botao--laranja botao--tonal" disabled={ocupado} data-testid="handout-item-guardar-botao" onClick={() => void agir(p.id, false)}>
            <MochilaIcon size={18} aria-hidden="true" />{varios ? `Guardar na mochila de ${p.nome}` : "Guardar na mochila"}
          </button>
        </div>
      ))}
      {erro ? <div className="gi-erro" role="alert">{erro}</div> : null}
    </div>
  );
}
