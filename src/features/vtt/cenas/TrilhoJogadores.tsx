"use client";

/**
 * QUEM ESTÁ ONDE — a coluna da direita da gaveta.
 *
 * Existe por um motivo que a lista dentro do cartão nunca deu conta:
 * "quem joga aqui" respondia a pergunta uma cena por vez, com
 * caixinhas, e só depois de abrir um menu. A pergunta real do narrador
 * é a inversa e é sobre a mesa inteira — *onde está cada um?* — e ela
 * só tem resposta boa se todo mundo estiver visível ao mesmo tempo.
 *
 * Daí o gesto ser ARRASTAR. Mandar alguém para uma cena vira o que a
 * frase já dizia: pegar a pessoa e largar no mapa. O caminho de
 * teclado continua existindo no menu do ladrilho — arrasto não é
 * alcançável sem mouse, e essa é a razão de ele nunca ser o único.
 */

import { Loader2, MoreVertical, Undo2, UsersRound } from "lucide-react";
import { AvatarUsuario } from "@/components/ui/AvatarUsuario";
import type { PosicaoJogador } from "@/lib/vtt/sceneStorage";

/** MIME próprio: o ladrilho precisa saber se o que caiu é jogador ou cena. */
export const MIME_JOGADOR = "ruptura/vtt-jogador";

export interface PropsTrilhoJogadores {
  jogadores: PosicaoJogador[];
  /** Nome da cena onde cada um está, para a linha de baixo do item. */
  nomeDaCena: (sceneId: string | null) => string | null;
  /** Quantos estão fora da cena da mesa — some quando ninguém está. */
  separados: number;
  reagrupando?: boolean;
  onReagrupar: () => void;
  avisoMovimento?: { texto: string; erro?: boolean } | null;
  jogadorComMenu?: string;
  onMenuJogador?: (id: string, x: number, y: number, gatilho: HTMLElement, alternar: boolean) => void;
  escolhaDeCena?: {
    jogador: PosicaoJogador;
    destinos: { id: string; nome: string }[];
    onCancelar: () => void;
    onEscolher: (sceneId: string) => void;
  };
  arrastandoId: string | null;
  onArrastarInicio: (userId: string) => void;
  onArrastarFim: () => void;
}

export function TrilhoJogadores(p: PropsTrilhoJogadores) {
  return (
    <aside className="rv-gav-jogadores" aria-label="Jogadores da campanha">
      <p className="rv-gav-rotulo">Jogadores</p>

      {p.jogadores.length === 0 ? (
        /* Campanha sem jogadores não é erro nem estado vazio de lista:
           é a coluna dizendo por que ela está quieta. */
        <p className="rv-gav-vazio-lateral">
          Ninguém na campanha ainda. Convide jogadores para poder mandá-los a uma cena.
        </p>
      ) : (
        <ul className="rv-gav-jogadores-lista">
          {p.jogadores.map((j) => (
            <li
              key={j.userId}
              className="rv-gav-jogador"
              data-arrastando={p.arrastandoId === j.userId || undefined}
              data-atribuido={j.atribuido || undefined}
              data-testid="gaveta-jogador"
              data-user-id={j.userId}
              draggable
              onContextMenu={p.onMenuJogador ? (event) => {
                event.preventDefault();
                const gatilho = event.currentTarget.querySelector<HTMLButtonElement>(".rv-gav-jogador-mais");
                if (gatilho) p.onMenuJogador?.(j.userId, event.clientX, event.clientY, gatilho, false);
              } : undefined}
              onDragStart={(e) => {
                p.onArrastarInicio(j.userId);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData(MIME_JOGADOR, j.userId);
                // Firefox não inicia arrasto sem um payload de texto.
                e.dataTransfer.setData("text/plain", j.userId);
              }}
              onDragEnd={p.onArrastarFim}
            >
              <span className="rv-gav-jogador-sigla" aria-hidden="true">
                <AvatarUsuario userId={j.userId} fallback={(j.nome.trim()[0] ?? "?").toUpperCase()} />
              </span>
              <span className="rv-gav-jogador-txt">
                <span className="rv-gav-jogador-nome">{j.nome}</span>
                <span className="rv-gav-jogador-onde">
                  {p.nomeDaCena(j.sceneId) ?? "sem cena"}
                </span>
              </span>
              {p.onMenuJogador && (
                <button type="button" className="rv-gav-jogador-mais rv-cena-mini-btn"
                  aria-label={`Mais ações de ${j.nome}`} aria-haspopup="menu" aria-expanded={p.jogadorComMenu === j.userId}
                  draggable={false} onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    p.onMenuJogador?.(j.userId, rect.left, rect.bottom + 4, event.currentTarget, true);
                  }}><MoreVertical size={14} aria-hidden /></button>
              )}
            </li>
          ))}
        </ul>
      )}

      {p.avisoMovimento && (
        <p className="rv-gav-nota-lateral" role={p.avisoMovimento.erro ? "alert" : "status"}>{p.avisoMovimento.texto}</p>
      )}
      {p.escolhaDeCena && <EscolherCena key={p.escolhaDeCena.jogador.userId} {...p.escolhaDeCena} />}

      {/* REAGRUPAR só existe quando há grupo dividido: um botão
          permanente de "juntar a mesa" numa mesa que nunca se separou é
          um controle que nunca faz nada. */}
      {p.separados > 0 && (
        <button
          type="button" className="botao botao--tonal botao--p" data-tipo="reagrupar"
          data-testid="cenas-reagrupar"
          disabled={p.reagrupando}
          aria-busy={p.reagrupando || undefined}
          onClick={p.onReagrupar}
        >
          {p.reagrupando
            ? <><Loader2 size={14} className="rv-girando" aria-hidden="true" /> Reagrupando…</>
            : <><UsersRound size={14} aria-hidden="true" /> Reagrupar ({p.separados})</>}
          <span className="rv-dica rv-dica--acima">Todos voltam para a cena da mesa</span>
        </button>
      )}
      {p.separados === 0 && p.jogadores.length > 0 && (
        <p className="rv-gav-nota-lateral">
          <Undo2 size={11} aria-hidden="true" /> Arraste alguém até um mapa para separá-lo da mesa
        </p>
      )}
    </aside>
  );
}


function EscolherCena(p: NonNullable<PropsTrilhoJogadores["escolhaDeCena"]>) {
  return (
    <form className="rv-gav-jogador-destino" onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        p.onCancelar();
      }
    }} onSubmit={(event) => {
      event.preventDefault();
      const cena = new FormData(event.currentTarget).get("cena");
      if (typeof cena === "string" && cena) p.onEscolher(cena);
    }}>
      <label>
        <span className="rv-gav-rotulo">Mover {p.jogador.nome} para</span>
        <select className="rv-cena-campo" name="cena" autoFocus required defaultValue="">
          <option value="" disabled>Escolha uma cena</option>
          {p.destinos.map((destino) => <option key={destino.id} value={destino.id}>{destino.nome}</option>)}
        </select>
      </label>
      <div>
        <button type="button" className="botao botao--neutro botao--ghost botao--p" onClick={p.onCancelar}>Cancelar</button>
        <button type="submit" className="botao botao--laranja botao--tonal botao--p">Mover</button>
      </div>
    </form>
  );
}
