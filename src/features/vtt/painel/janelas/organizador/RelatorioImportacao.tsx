"use client";

/**
 * Relatório da importação de Markdown (prancheta E7-5). Fica na coluna
 * da página até ser fechado; nada do que deu certo pede ação, só o que
 * ficou de fora ou precisa de um passo (imagem para subir).
 */

import { Check, FileWarning, ImageUp, Link2Off, X } from "lucide-react";

export interface Relatorio {
  em: string;
  arquivos: number;
  menuNome: string;
  entraram: { id: string; titulo: string; arquivo: string; blocos: number }[];
  mencoes: { nome: string; motivo: string; paginaId: string; pagina: string }[];
  imagens: { arquivo: string; paginaId: string; pagina: string }[];
  recusados: { arquivo: string; motivo: string }[];
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function RelatorioImportacao({ r, onAbrir, onFechar }: {
  r: Relatorio;
  onAbrir: (id: string) => void;
  onFechar: () => void;
}) {
  const n = r.entraram.length;
  return (
    <article className="og-pagina" data-testid="organizador-relatorio">
      <div className="og-topo">
        <i />
        <button type="button" className="botao botao--neutro botao--p" onClick={onFechar}><X size={14} aria-hidden="true" />Fechar relatório</button>
      </div>
      <div className="og-doc og-rol">
        <div className="og-pg og-rel">
          <div className="og-tag" style={{ color: "var(--og-ok)" }}>
            Importação · hoje {hora(r.em)} · {r.arquivos} {r.arquivos === 1 ? "arquivo" : "arquivos"}
          </div>
          <h2 className="og-titulo">{n} {n === 1 ? "página" : "páginas"} em {r.menuNome}</h2>

          <Secao nome="Entraram" n={n}>
            {r.entraram.map((e) => (
              <div key={e.id} className="og-rel-l">
                <Check size={15} strokeWidth={2.5} color="var(--og-ok)" aria-hidden="true" />
                <span className="og-rel-t"><b>{e.titulo}</b><small> · {e.arquivo}</small></span>
                <span className="og-rel-m">{e.blocos} {e.blocos === 1 ? "bloco" : "blocos"}</span>
                <button type="button" className="og-rel-a" onClick={() => onAbrir(e.id)}>Abrir</button>
              </div>
            ))}
          </Secao>

          {r.mencoes.length > 0 && (
            <Secao nome="Menções que ficaram como texto" n={r.mencoes.length}>
              {r.mencoes.map((m, i) => (
                <div key={i} className="og-rel-l">
                  <Link2Off size={15} color="var(--og-am)" aria-hidden="true" />
                  <span className="og-rel-t"><b className="og-rel-mono">[[{m.nome}]]</b><small>{m.motivo} · em {m.pagina}</small></span>
                  <button type="button" className="og-rel-a" onClick={() => onAbrir(m.paginaId)}>Abrir</button>
                </div>
              ))}
            </Secao>
          )}

          {r.imagens.length > 0 && (
            <Secao nome="Imagens para subir" n={r.imagens.length}>
              {r.imagens.map((m, i) => (
                <div key={i} className="og-rel-l">
                  <ImageUp size={15} color="var(--og-am)" aria-hidden="true" />
                  <span className="og-rel-t"><b className="og-rel-mono">{m.arquivo}</b><small>em {m.pagina}</small></span>
                  <button type="button" className="og-rel-a" onClick={() => onAbrir(m.paginaId)}>Subir imagem</button>
                </div>
              ))}
            </Secao>
          )}

          {r.recusados.length > 0 && (
            <Secao nome="Não entrou" n={r.recusados.length}>
              {r.recusados.map((m, i) => (
                <div key={i} className="og-rel-l">
                  <FileWarning size={15} color="var(--og-perigo)" aria-hidden="true" />
                  <span className="og-rel-t"><b className="og-rel-mono">{m.arquivo}</b><small>{m.motivo}</small></span>
                </div>
              ))}
            </Secao>
          )}
        </div>
      </div>
    </article>
  );
}

function Secao({ nome, n, children }: { nome: string; n: number; children: React.ReactNode }) {
  return (
    <section className="og-rel-s">
      <div className="og-grupo"><b style={{ background: "var(--og-cy)" }} /><span>{nome}</span><i /><span>{n}</span></div>
      {children}
    </section>
  );
}
