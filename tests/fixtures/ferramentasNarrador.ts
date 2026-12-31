import type { Page } from "playwright";

/** Abre a fileira do narrador, acima da barra de ferramentas, se estiver recolhida. */
export async function abrirFerramentasNarrador(page: Page): Promise<void> {
  const chevron = page.locator('[data-testid="vtt-ferramentas-narrador"]');
  if (await chevron.getAttribute("aria-expanded") === "false") await chevron.click();
}
