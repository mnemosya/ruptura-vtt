/** Miniatura do handout (56×40) nos avisos e no pino, como nas pranchetas E6. */

import { MiniItem } from "../_painel/janelas/organizador/handout/PeleItem";

const i = (s: React.CSSProperties) => <i style={{ position: "absolute", ...s }} />;

export function MiniPele({ pele }: { pele: string }) {
  if (pele === "terminal" || pele === "transcricao") {
    return (
      <span className="mini"><span style={{ position: "absolute", inset: 0, background: "#03100f" }}>
        {i({ left: 0, top: "18%", width: "100%", height: 1, background: "rgba(125,255,176,.35)" })}
        {i({ left: "8%", top: "34%", width: "62%", height: 2, background: "#7dffb0" })}
        {i({ left: "8%", top: "50%", width: "48%", height: 2, background: "#7dffb0" })}
        {i({ left: "8%", top: "66%", width: "70%", height: 2, background: "#7dffb0" })}
        {i({ left: "8%", top: "80%", width: "8%", height: 4, background: "#7dffb0" })}
      </span></span>
    );
  }
  if (pele === "item") {
    return <span className="mini"><MiniItem /></span>;
  }
  if (pele === "imagem" || pele === "credencial" || pele === "cartaz") {
    return (
      <span className="mini"><span style={{ position: "absolute", inset: 0, background: "linear-gradient(#0b1626, #1c2b3c)" }}>
        {i({ left: 0, bottom: 0, width: "30%", height: "64%", background: "#111a22" })}
        {i({ right: 0, bottom: 0, width: "34%", height: "72%", background: "#111a22" })}
        {i({ left: "44%", top: "30%", width: 22, height: 22, borderRadius: "50%", background: "radial-gradient(rgba(255,200,120,.6), transparent 70%)" })}
        {i({ left: 0, right: 0, bottom: 0, height: "12%", background: "#0a1117" })}
      </span></span>
    );
  }
  return (
    <span className="mini"><span style={{ position: "absolute", inset: "10% 16%", background: "#ece3cc", transform: "rotate(-2deg)" }}>
      {i({ left: "12%", top: "20%", width: "70%", height: 2, background: "rgba(34,48,74,.55)" })}
      {i({ left: "12%", top: "38%", width: "58%", height: 2, background: "rgba(34,48,74,.55)" })}
      {i({ left: "12%", top: "56%", width: "66%", height: 2, background: "rgba(34,48,74,.55)" })}
      {i({ left: "58%", top: "76%", width: "30%", height: 2, background: "rgba(34,48,74,.7)" })}
    </span></span>
  );
}
