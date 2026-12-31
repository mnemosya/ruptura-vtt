"use client";

/**
 * Troca de personagem na ficha aberta em página (`/ficha`): fica na
 * barra do Console, no lugar dos controles de janela. Some quando não há
 * outro personagem para abrir.
 */

import { createContext, useCallback, useContext, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, UserRound } from "lucide-react";
import { MenuAncorado } from "@/features/vtt/painel/ui/MenuAncorado";

export interface PersonagemDaTroca {
  id: string;
  nome: string;
  /** Classe e rank. */
  detalhe: string;
  avatarUrl: string | null;
  pj: boolean;
}

const PersonagensDaTroca = createContext<PersonagemDaTroca[]>([]);

export function ProvedorDaTroca({ personagens, children }: { personagens: PersonagemDaTroca[]; children: ReactNode }) {
  return <PersonagensDaTroca.Provider value={personagens}>{children}</PersonagensDaTroca.Provider>;
}

function Rosto({ url }: { url: string | null }) {
  return (
    <span className="rc-troca-rosto" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" /> : <UserRound size={14} strokeWidth={1.8} />}
    </span>
  );
}

export function TrocarPersonagem({ characterId, nome, avatarUrl, bloqueado }: {
  characterId: string;
  nome: string;
  avatarUrl: string | null;
  /** Modo Evolução: trocar agora perderia os passos não confirmados. */
  bloqueado: boolean;
}) {
  const lista = useContext(PersonagensDaTroca);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [trocando, iniciar] = useTransition();
  const [ancora, setAncora] = useState<HTMLButtonElement | null>(null);
  const [aberto, setAberto] = useState(false);
  const fechar = useCallback(() => setAberto(false), []);

  if (!lista.some((p) => p.id !== characterId)) return null;

  function abrir(id: string) {
    if (id === characterId) return;
    const query = new URLSearchParams(params);
    query.set("characterId", id);
    // O nome da guia acompanha: abrir este personagem pela mesa reaproveita esta aba.
    window.name = `ficha-${id}`;
    // `replace`: Voltar sai da ficha, em vez de desfazer trocas.
    iniciar(() => router.replace(`${pathname}?${query}`));
  }

  const grupos = lista.some((p) => p.pj) && lista.some((p) => !p.pj);
  const ordenada = [...lista].sort((a, b) => Number(b.pj) - Number(a.pj) || a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <>
      <button
        ref={setAncora}
        type="button"
        className="rc-troca"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Trocar de personagem, aberto: ${nome}`}
        aria-busy={trocando || undefined}
        disabled={bloqueado || trocando}
        onClick={() => setAberto((v) => !v)}
        data-testid="ficha-trocar-personagem"
      >
        <Rosto url={avatarUrl} />
        <span className="rc-troca-nome">{nome}</span>
        <ChevronDown size={14} strokeWidth={2} className="rc-troca-seta" aria-hidden="true" />
      </button>
      <MenuAncorado
        ancora={ancora}
        aberto={aberto}
        onFechar={fechar}
        alinhar="fim"
        comDescricao
        rotulo="Trocar de personagem"
        testId="ficha-menu-personagens"
        itens={ordenada.map((p, i) => ({
          id: p.id,
          rotulo: p.nome,
          descricao: p.detalhe,
          icone: <Rosto url={p.avatarUrl} />,
          selecionado: p.id === characterId,
          grupoAntes: grupos && (i === 0 || ordenada[i - 1].pj !== p.pj) ? (p.pj ? "PJ" : "PN") : undefined,
          onSelecionar: () => abrir(p.id),
        }))}
      />
    </>
  );
}
