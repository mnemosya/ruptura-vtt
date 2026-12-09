import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Espécime AO VIVO de uma variante: o HTML real capturado na mesa,
 * re-renderizado com as folhas de estilo de produção da rota onde ele
 * vive (cada sistema numa rota própria — `auth.css`, `app.css`,
 * `mesa.css` e `console.css` assumem que são donos do documento e se
 * atropelam quando carregados juntos; ver `dev/estilos/page.tsx`).
 *
 * Os ancestrais do elemento voltam como invólucros com as MESMAS
 * classes (pra os tokens `--rv-*` e os seletores descendentes casarem),
 * mas com `display: contents` — herdam variável, não herdam a casca.
 */
export function Especime({ id }: { id: string | undefined }) {
  const caminho = join(process.cwd(), "docs", "inventario-ui", "inventario.json");
  if (!id || !existsSync(caminho)) return <p style={{ color: "#7f95b3", font: "13px system-ui", padding: 16 }}>Sem variante.</p>;
  const inv = JSON.parse(readFileSync(caminho, "utf8"));
  const e = (inv.entradas ?? []).find((x: { id: string }) => x.id === id);
  const r = e?.capturaResultado;
  if (!r?.html) return <p style={{ color: "#7f95b3", font: "13px system-ui", padding: 16 }}>Esta variante não tem HTML capturado.</p>;
  const ancestrais: { tag: string; classe: string; dados?: Record<string, string> }[] = r.ancestrais ?? [];
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  let html: string = r.html;
  for (const a of ancestrais) {
    if (a.tag === "html" || a.tag === "body") continue; // as fontes já vêm do layout raiz
    const dados = Object.entries(a.dados ?? {}).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
    const tag = a.tag === "svg" || a.tag === "g" ? a.tag : "div";
    html = `<${tag} class="${esc(a.classe)}"${dados} style="display:contents">${html}</${tag}>`;
  }
  const largura = Math.max(24, r.caixa?.w ?? 0);
  return (
    <div style={{ padding: 16, minHeight: "100vh", background: "#060a12" }}>
      <style>{"nextjs-portal{display:none!important}"}</style>
      <div style={{ width: largura, position: "relative" }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
