# Compêndio v1.5 — Identidade e limites da prévia

O leitor aceita payloads sem `versaoLivro` e os trata como v1.2. Esses capítulos conservam os IDs de página e as âncoras de título já usados nos cartões. O conversor da candidata v1.5 usa o ID de origem para blocos renderizados, itens de lista e linhas de tabela. O papel editorial, o nível, o recolhimento e o nome sem custo têm campos próprios. Headings abertos carregam conteúdo subordinado em `corpo`.

## Correspondências pendentes

A captura pode fornecer `correspondencias` com o destino anterior (página e, quando houver, fragmento), o destino atual e a evidência da associação. A preparação valida que o destino atual existe e recusa conflitos ou sobreposição com uma identidade que ainda existe. A comprovação documental da associação deve vir dos snapshots comparados. Os testes usam mapeamentos sintéticos.

| Referência | Evidência ainda necessária |
|---|---|
| **SERPENTES**, espécies e ranks de **Domador** | Confrontar os IDs de origem e os cartões ou links históricos usados para abrir cada espécie. O índice da candidata já admite o mesmo rótulo com destinos diferentes. |
| **FUNÇÕES**, **PROTOCOLO REATIVO**, **NÚCLEO DE IA**, **MODIFICAÇÕES DO ARTÍFICE** e ranks de Técnico | Conferir caminho, papel dos blocos abertos e rótulos locais na captura. Comparar as âncoras históricas e preservar a ressalva I-01 do Técnico. |
| **Precisão**, **Clarão**, **Compartimento Oculto**, **Contra-Ataque**, **Operação Sincronizada** | Confirmar os destinos antigos efetivamente usados, suas categorias e contextos antes de registrar correspondências. |
| **INVESTIGAÇÃO**, **EXPLORAÇÃO** e ajustes históricos de **Braxus** | Confirmar vínculos por ID e evidência de origem. Ajustes de capa e galeria da v1.2 aplicam-se somente à versão anterior. |

O manifesto de cada candidata traz `referenciasPendentes` com página de origem e destino explícito ausente. Remissões a Ameaças e Encontros permanecem no backlog autoral. A posição delas é preservada no texto.

## Limites da Fase B e da Fase C

A candidata continua restrita a arquivo local. A validação offline cobre inventário e atomicidade do arquivo. Verificar permissões e conteúdo efetivo do Notion, ordem das views, mídia, banco e storage descartáveis, importação e restauração em ambiente isolado depende de autorização posterior. As gravações legadas de documento e changelog seguem separadas. A sync manual e automática continua bloqueada na prévia. O estado inicial dos H2 e a homologação visual desktop/mobile dependem de avaliação posterior.

Três regressões históricas já falhavam no baseline limpo da Fase B. As expectativas foram preservadas.

- `test:compendio-converter` falha na validação do manifesto de revisão.
- `test:inventario-console` falha em `0 !== 10`.
- `test:inventory` falha em `2 !== 1`.
