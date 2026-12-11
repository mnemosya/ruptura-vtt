import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assertDevRouteAllowed } from "../../../lib/dev/guard";
import "../../_design/vtt-chassi.css";
import "./inventario.css";
import { Inventario, type DadosInventario, type Entrada } from "./Inventario";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inventário de UI · Ruptura VTT" };

/**
 * INVENTÁRIO DE UI — mapa de todas as variantes de peça do VTT real.
 *
 * Não é galeria (as galerias ficam em /dev/estilos e continuam valendo):
 * é o MAPA que diz quantas variações existem, onde estão e quais
 * diferenças parecem intencionais. A fonte é
 * `docs/inventario-ui/inventario.json`, regerado por
 * `scripts/dev/inventario-ui.mjs`; esta página só lê.
 */
export default function InventarioPage() {
  assertDevRouteAllowed();
  const dir = join(process.cwd(), "docs", "inventario-ui");
  const caminho = join(dir, "inventario.json");
  if (!existsSync(caminho)) {
    return <main className="rv-mesa inv"><p className="inv-vazio">Ainda não há inventário. Rode <code>npx tsx scripts/dev/inventario-ui.mjs</code>.</p></main>;
  }
  const bruto = JSON.parse(readFileSync(caminho, "utf8"));
  const mudancas = existsSync(join(dir, "mudancas.json")) ? JSON.parse(readFileSync(join(dir, "mudancas.json"), "utf8")) : null;
  // O HTML capturado de cada variante é pesado e só serve ao espécime ao
  // vivo, que lê do disco por conta própria — não vai para o cliente.
  const entradas: Entrada[] = (bruto.entradas ?? []).map((e: Entrada & { capturaResultado?: { html?: string } }) => {
    const r = e.capturaResultado ? { ...e.capturaResultado, html: undefined, temHtml: !!e.capturaResultado.html } : undefined;
    return { ...e, capturaResultado: r };
  });
  const dados: DadosInventario = {
    raiz: process.cwd(),
    geradoEm: bruto.geradoEm ?? null,
    resumo: bruto.resumo ?? null,
    entradas,
    familias: bruto.familias ?? {},
    telas: bruto.telas ?? [],
    tokens: bruto.tokens ?? null,
    codigo: bruto.codigo ?? null,
    observacoes: bruto.observacoes ?? {},
    mudancas,
  };
  return <Inventario dados={dados} />;
}
