# Catálogos candidatos da Fase D

A entrada é um arquivo local no formato `CapturaCompendioV15`. O comando abaixo produz um documento JSON em stdout. O argumento opcional após a captura é um array JSON de pareceres. Para reproduzir a amostra, passe `--fixture` no lugar do caminho. O código de saída é 0 para inventário estrutural conforme, 2 para diagnóstico de inventário divergente e 1 para erro de entrada ou parecer conflitante.

```sh
npm run --silent compendio:catalogos-v15 -- /caminho/captura.json
```

## Extração e conferência

A preparação de B valida raiz, proveniência das galerias, identidade das 42 páginas numeradas, sete Classes e seis Vertentes, relações e conversão completa. O extrator cruza a semântica de C com os blocos originais pelos IDs. Cada Vertente tem um H2 LISTA DE MAGIAS, cinco H3 de nível e, em Sináptica, um H4 de Trama por nível. Entrar numa ficha encerra a descoberta de magias naquele ramo. A posição de cada ficha no array preserva a ordem no corpo da Vertente.

O JSON reúne o manifesto da captura, a matriz esperada e encontrada por página, os diagnósticos, as fichas, as Classes, as referências editoriais de ação/condição/classe e o inventário de seções e tabelas dos capítulos estruturados. Cada magia carrega a chave página#bloco, os IDs dos grupos ancestrais, o título, o nome, o nível do grupo, os custos literais e estruturados, os campos em ordem com ID de bloco e valor, uma projeção Markdown da descrição e o bloco Notion original com todos os descendentes. Este último conserva marcas, links, tabelas, listas, opções e propriedades sem depender da fidelidade do Markdown. Acesso ao relatório real deve considerar que uma captura pode conter URLs temporárias de mídia.

Verificações incluem nível declarado, campos repetidos, ausentes, fora de ordem ou vazios, duplicidade de ficha, cabeçalhos desconhecidos, cinco campos por ficha e Aquisição em Mergulho. A matriz inteira e os 1.146 campos são requisitos simultâneos. Um diagnóstico conserva as fichas observadas para inspeção. A aprovação da automação e a homologação do conteúdo exigem revisão própria.

## Correspondências e compatibilidade

A base de comparação é o arquivo local que o seed usa, `content/v12/db_magias_vertentes_v1_2.json`. Seu conteúdo publicado em infraestrutura pode divergir desse snapshot. Os snapshots históricos de 211 e 233 têm testes separados. Nenhum dos três alimenta a extração revisada.

O relatório guarda linhas da versão nova e uma relação das antigas ainda sem pareamento. A confirmação exige mesma página e mesmo bloco, ou um parecer um-para-um com `idAnterior`, `idAtual`, `hashAnterior`, `hashFicha` e `evidencia`. Ambos os hashes são SHA-256 do JSON canônico dos registros integrais. Um parecer pode registrar `contratoConferido: true` após conferência humana do contrato completo, inclusive opções, efeitos e corpo original. O código valida as identidades e hashes. A qualidade da evidência é responsabilidade da revisão. Um parecer envelhecido precisa de nova conferência.

O relatório distingue pareamento de identidade, conteúdo e autorização de automação. Expõe valores antes/depois, descrições, estatísticas e payload de automação anterior. Diferenças com repercussão incerta na prosa exigem revisão. Mudanças de fim de linha ou normalização Unicode podem ser classificadas como editoriais. Omissão de uma magia em captura parcial permanece inconclusiva. “Adicionado” e “removido” no relatório descrevem presença por identidade de origem e podem exigir investigação de renomeação. O slug legado aparece como candidato de compatibilidade; nenhum caminho de execução consome esse mapa.

## Fontes, consumidores e trabalho pendente

| Família | Origem usada hoje | Consumidores e referência persistente | Escopo candidato e pendência |
|---|---|---|---|
| Magias | JSON das Vertentes do seed, biblioteca publicada tipo spell. Forja importa o mesmo JSON diretamente em acervo/vertentes.ts e agrega vertentesTexto e vertentesPrimariasV12 | Adaptador spell, character/spells.ts, ficha, conjuração e chat da mesa. A ficha guarda magias_aprendidas[].spellSlug | Seis corpos revisados do capítulo 06. Conferir custos, escolhas, aquisição, conjuração manual, efeitos e identidade por ficha |
| Classes e Subclasses | Sete db_classe_*_v1_2.json. Seed publica class e subclass. A Forja importa os sete diretamente em acervo/classes.ts | rulesetV12/contracts, criação, progressão, classManagement e classAbilityLog. Escolhas de classe, subclasse, rank e características permanecem nas fichas | Sete páginas revisadas do capítulo 05, IDs e referências no candidato. Falta parear ranks, escolhas e gatilhos. Carcereiro permanece descontinuada |
| Condições | db_condicoes_normalizado_v1_5.json do core, biblioteca condition. O número no nome do JSON é a versão desse catálogo | Adaptador condition, conditionState, conditionEffectExecutor, endRoundConditions e efeitos ativos | Referências editoriais do capítulo 15; validar níveis, flexões, acúmulo e fim da rodada |
| Ações, protocolos e comandos | db_acoes_combate_normalizado_v1_1.json no seed e db_acoes_v1_2.json no conjunto v1.2 | actionConsole, regras de custo e log de mesa | Referências do capítulo 21 e seções de 17–20. Parear custos, ações abertas, gatilhos e respostas |
| Equipamentos, consumíveis e mercadorias | v12/db_mercado_itens_v1_2.json e propriedades do core; biblioteca item | Adaptador item, inventory, ammunition e itemUse; pilhas, instâncias, equipamento e usos | Localizar seções e tabelas nos capítulos 22–30. Capturar IDs, famílias, unidades e propriedades sem impor doze categorias |
| Runas | v12/db_mercado_runas_v1_2.json, biblioteca rune | Adaptador rune, biblioteca e montagem de inventário; encaixes e compatibilidades | Conferir slots, modificadores e item hospedeiro |
| Escalpos | v12/db_mercado_escalpos_v1_2.json, biblioteca escalpo | character/escalpos.ts, ficha e efeitos instalados | Conferir páginas e tabelas do capítulo 26, custos e efeitos |
| Companheiros e máquinas | v12/db_mercado_companheiros_v1_2.json, biblioteca companion_model | Adaptador companionModel, companionModels e huntingCompanion; vínculos de ficha e combatentes | Conferir capítulos 05, 27 e 30; separar fichas de companheiros de opções internas |
| Especialistas, QG e áreas | Capítulo revisado 10; não foi identificada coleção especializada no registro SOURCES do seed inspecionado | Verificar consumidor e vínculo com o bando/mesa na captura e no modelo de persistência antes de definir IDs | Inventário de seções/tabelas. Falta contrato de registro, recrutamento, acesso e evolução |
| Trajetórias, qualidades e complicações | db_trajetoria_v1_2.json, coleções background, quality e complication | Criação e escolhas persistentes de personagem | Mapear capítulo 04 e identificar opções e exceções |
| Talentos, perícias, propriedades e regras | db_talentos_normalizado_v1_3.json, db_regras_personagem_normalizado_v1_4.json e db_propriedades_normalizado_v1.json no seed | Biblioteca publicada, adaptadores e regras de criação, pré-requisitos e progressão | Conferir IDs e contratos nos capítulos 03, 09, 12 e nos capítulos de equipamento |

Pontos de inspeção comuns são scripts/content/seed-content.ts, src/lib/content/queries.ts, src/lib/contentSchema/adapters e src/lib/campaignContent/resolveEffectiveContent.ts. Overrides da mesa, cartões históricos e vínculos persistentes precisam ser considerados antes de uma futura migração. Ameaças e Encontros permanece no backlog autoral.

## Limites de aceite

A amostra demonstrativa contém seis fichas e 31 campos. Cinco nomes têm sugestões no catálogo local. Sustentação é exercitada como opção interna de ensaio; sua apresentação e seus destinos reais ainda precisam de captura. O teste separado de matriz usa dados artificiais para atingir cada célula do Anexo A. P05 e C08 dependem de uma captura integral revisada, comparação do corpo original por entidade, decisão sobre divergências e paridade observada na ficha e no Compêndio.

Permanecem as ressalvas de B/C sobre escrita legada não transacional, mídia, correspondências históricas e ausência de integração remota homologada. As três falhas históricas reproduzidas são test-compendio-converter.ts:145, test-inventario-console.ts:69 e test-inventory.ts:73. Um piloto visual offline da Fase E pode usar fixtures após autorização; a aprovação visual ou mecânica do conteúdo real depende das evidências acima.
