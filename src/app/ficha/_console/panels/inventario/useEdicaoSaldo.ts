import { useState, type InputHTMLAttributes } from "react";
import { useCamada } from "../../../../_design/camadas";
import { ehEnter } from "../../../../_design/teclado";

/**
 * Edição do saldo no lugar, a mesma no Inventário e no Mercado: clicar abre o
 * campo com o saldo dentro, Enter ou sair do campo confirma, Esc desiste.
 * `onDefinir` devolve a mensagem de erro, ou `null` se aceitou.
 */
export function useEdicaoSaldo(valor: number | null, onDefinir?: (texto: string) => string | null) {
  const [texto, setTexto] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Na pilha de camadas enquanto edita: o Mercado cede o Esc ao campo em vez
  // de se fechar junto.
  useCamada({ aberta: texto !== null });
  const confirmar = () => {
    if (texto == null || !onDefinir) return;
    const erro = onDefinir(texto);
    setAviso(erro);
    if (!erro) setTexto(null);
  };
  const editavel = !!onDefinir && valor != null;
  const abrir = () => { if (editavel && texto == null) setTexto(String(valor)); };
  const campo: InputHTMLAttributes<HTMLInputElement> | null = texto == null ? null : {
    autoFocus: true,
    value: texto,
    style: { width: `${Math.max(texto.length, 5) + 1}ch` },
    "aria-label": "Saldo em aretz — um número, ou uma conta como +250, -150 ou 3000-555",
    onFocus: (e) => { const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); },
    onChange: (e) => { setTexto(e.target.value); setAviso(null); },
    onBlur: confirmar,
    onKeyDown: (e) => {
      e.stopPropagation();
      if (ehEnter(e)) { e.preventDefault(); confirmar(); }
      if (e.key === "Escape") { e.preventDefault(); setTexto(null); setAviso(null); }
    },
  };
  return { editavel, abrir, campo, aviso };
}
