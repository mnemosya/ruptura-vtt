/** Passou disto, a mesa abre e a imagem que faltou entra depois. */
const TETO_MS = 4000;

/**
 * Espera o navegador ter na mão as imagens que já estão no mapa (fundo da
 * cena e retratos dos tokens). Sem isto a cortina de entrada saía antes
 * delas, e o mapa aparecia vazio e se completava aos pedaços.
 */
export function imagensDoMapaProntas(svg: SVGSVGElement): Promise<void> {
  const enderecos = new Set([...svg.querySelectorAll("image")].map((i) => i.getAttribute("href")).filter((h): h is string => !!h));
  if (enderecos.size === 0) return Promise.resolve();
  const uma = (src: string) => { const img = new Image(); img.src = src; return img.decode().catch(() => undefined); };
  return Promise.race([
    Promise.all([...enderecos].map(uma)).then(() => undefined),
    new Promise<void>((ok) => window.setTimeout(ok, TETO_MS)),
  ]);
}
