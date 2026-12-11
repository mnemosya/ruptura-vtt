# Plano — porte do Organizador da campanha

**Base:** `PRD_ORGANIZADOR_DA_CAMPANHA.md` (Partes 1–6) e o canvas "Organizador — design" (etapas 1–7 aprovadas, 06/12/2026).
**Escopo:** só o narrador. O lado do jogador (Parte 7) fica fora, exceto o que a Parte 5 já pede: o handout aberto na tela, o pino no mapa e o aviso "Você recebeu".

## O que existe hoje

- `campaign_narrative_entries` (0142): uma tabela com `tipo`, `titulo`, `corpo` em texto, `etiquetas` e `estado` (rascunho/publicado/arquivado). Visibilidade por jogador (0143, 0145), relações, anexos e comentários.
- Registro automático da sessão (0146): a entrada `sessao` nasce ao iniciar a sessão online, com os participantes acumulados por batimento. **Isso fica**: é a Parte 1.
- Janela `_painel/janelas/organizador/` (CONT-03, ~600 linhas): lista com filtros e formulário. **Sai inteira.**
- Testes vivos: `scripts/dev/check-organizador-live.ts` e `check-registro-sessao-live.ts`.

O banco não tem usuários reais, então o schema pode ser trocado em vez de migrado.

## Fases

Cada fase fecha com migração, ações, tela, teste vivo e comparação com a prancheta (`scripts/dev/compare-board.mjs`), e vira um commit próprio.

| Fase | Entrega | Pranchetas | PRD |
|---|---|---|---|
| 1. Fundação | Schema novo (página por menu, corpo em blocos, Privada/Pública com escolhidos, página dentro de página até 3 níveis, fixar, ordem por menu, lixeira de 30 dias). Janela em três colunas: trilha, lista, página. Busca do menu e busca geral. Listas vazias e busca sem resultado. | E2-A, E4-3, E4-4, E7-1, E7-2 | 1.3, 6 |
| 2. Editor | Editor de blocos com menu `/`, barra de formatação, tabela, imagem, salvamento automático, sem conexão e conflito entre abas. | E3-1, E3-2, E7-3, E7-4 | 2.1–2.7 |
| 3. Markdown | Importar (com relatório) e exportar, página e menu inteiro. | E7-5 | 2.8 |
| 4. Menções | `@`, prévia, menção apagada, "Mencionada em", cenas do mapa, quem vê. | E3-3, E3-4, E3-5 | 3 |
| 5. Sessões e PN/PJs | Lista de sessões com a ao vivo, presentes e numeração sobre o 0146. Página de PN/PJ com cabeçalho ao vivo da ficha. | E4-1, E4-2 | 1, 4 |
| 6. Handouts no Organizador | As 12 peles, edição no documento, barra de aparência, famílias, seção Entregas, Entregar e Liberar. | E5-1 a E5-7 | 5.1–5.6 |
| 7. Handouts na mesa | Mostrar ao grupo, pino no mapa (K), "Você recebeu" e o aviso ao entrar. | E6-1 a E6-5, E6-7 K | 5.4 |

## Decisões técnicas

- **Editor: TipTap (ProseMirror).** Já resolve blocos, `/`, tabela, menções, colar e desfazer. A alternativa seria escrever um editor próprio, com meses de bordas para cobrir. O corpo é guardado como JSON de blocos, mais uma coluna de texto puro para a busca.
- **Busca:** `tsvector` sem acento (`unaccent`), por menu e geral.
- **Lixeira:** `excluida_em`, com limpeza diária. Excluir uma página leva as de dentro junto.
- **Sem conexão:** o rascunho fica em `localStorage` por página e é enviado quando a conexão volta.
- **Conflito entre abas:** a página tem uma versão; salvar com versão velha é recusado e abre a faixa da E7-4.

## Risco

**A Fase 7 depende do Realtime.** "Mostrar ao grupo" e "Você recebeu" chegam aos jogadores por canal privado, e os canais privados do VTT estão sendo recusados com Unauthorized desde 29/10. É preciso resolver isso antes da Fase 7, ou usar um canal que já funcione.
