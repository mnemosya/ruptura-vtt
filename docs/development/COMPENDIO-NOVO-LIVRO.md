# Integração do Novo Livro

O checkout parte da main. Compêndio, Forja e ficha preservam os componentes e o CSS. Dossiês, textos de Vertente e magias obtêm a revisão publicada pela biblioteca. Os JSONs históricos de Classes e Vertentes continuam como reserva para o acervo anterior. A ficha mantém os contratos, efeitos, slugs e progressão existentes.

## Rodada de implementação posterior à auditoria

A primeira comparação identificou 79 casos sem adaptação na biblioteca oficial. A rodada posterior preparou os vínculos revisados ou retirou a oferta legada quando a estrutura do Novo Livro comprovava a substituição. Continuam disponíveis as referências de itens equipados, runas instaladas, carteiras e magias aprendidas. A ficha e o comércio consultam disponibilidade de aquisição separadamente da identidade histórica.

- Classes e Subclasses conservam os slugs das características. Expertise Cognitiva é adquirida no Rank C, Leitura de Desgaste e Triagem de Combate no Rank E. Domador publica as cinco fichas de Rank E e as cinco de Rank C. A criação, os comandos e o limite de PV usam os mesmos modelos publicados. O Roboticista lê ações, sistemas e parâmetros de modelos publicados com o identificador da ficha. A Oficina obtém as CDs de fabricação da tabela de Projetos (7, 10 e 13), conservando o progresso já registrado.
- As magias que bloqueavam a rodada passaram a consumir opções reconhecidas na própria ficha canônica, mantendo os IDs das opções. Biorreator e Reconstruir preparam as rolagens avulsas. Rajada Elemental prepara os dados-base revisados. Anamnese, Ninho, Modular Emoção, Manada, Campo de Saturação e Arsenal apresentam as escolhas revisadas na resolução manual.
- Aba Ações e chat leem os verbetes publicados, incluindo os 31 registros de Investigação e Trama mapeados a seus comandos existentes. Os dois custos de Sacar, Guardar ou Trocar continuam com escolhas distintas. A ação antiga Acessar Trama deixa de executar o protocolo isolado como atalho de Combate. O Conectar canônico continua na Trama.
- As Condições exercitam os contratos existentes com Sangrando 3 em 1d10, Insaturado com CD recomendada 9 e Sufocando começando em CD 8. Saturado conserva a redução de Mana. O dano periódico de Queimando e o procedimento periódico de Envenenado e Saturado são resolvidos pela mesa com os respectivos verbetes.
- As linhas revisadas atualizaram flechas, células de energia, arcos, BB-6 Rotten, RPI e módulos de Escalpo. Algemas tem seu próprio ID, preço e ficha. Kit de Contenção, CDI Craqueada, armas ausentes da tabela revisada e runas antigas deixam de ser oferecidos para aquisição ou instalação. A identidade da CDI e os saldos existentes permanecem acessíveis.
- Depois da primeira ativação, uma magia retirada do Novo Livro deixa de aparecer no catálogo para novas aquisições. O registro se mantém consultável pelo slug aprendido. A retirada exige uma rodada completa e é aplicada conjuntamente com os demais documentos.

### Verificações reproduzidas

- Contra a cópia isolada da biblioteca oficial, a rotina do VTT preparou e ativou 767 documentos em uma transação. A base de comparação tinha 747 documentos. O ensaio verificou 55 páginas, 229 magias, 60 ações (31 registros de Investigação e Trama), 17 modelos de máquinas e os vínculos de Rank e de aquisição. A mídia usada no ensaio foi um substituto local.
- A retomada a partir de checkpoint preservou o progresso da coleta. Uma edição simulada chegou ao Compêndio pela mesma rotina. Uma rodada incompleta ou uma revisão obsoleta preservou a publicação anterior. A reversão devolveu os slugs, os dados de automação e a disponibilidade comercial anteriores.
- O build local registrou `maxDuration: 300` nas rotas `/mesas/[campaignId]` e `/mesas/compendio`. Esse é o limite declarado nos artefatos locais. O limite efetivo e uma execução com mídia e recursos reais ainda precisam ser observados no ambiente definitivo.
- As duas suítes de inventário passaram com a Mochila MK-I inicial e compra separada de Aljava. O teste de manifesto v1.2 de `test-compendio-converter.ts` continua falhando na asserção antiga de 13 entradas (arquivo com 12). A atualização do Novo Livro usa a própria configuração.

### Captura atual e condição de publicação

A leitura pela integração do VTT confirmou que o botão da Forja foi removido na origem. A raiz, as duas galerias e as revisões da captura foram conferidas. O capítulo Criando seu Refratário foi relido na API. A preparação usou os blocos da captura sem ajustes manuais e extraiu 229 magias em 55 páginas, sem correspondências de catálogo pendentes na cópia da biblioteca oficial de 747 documentos.

A sincronização integral ativou 767 documentos, dos quais 87 são novos e 680 reaproveitam IDs da biblioteca oficial. A prova com mídia substituta confirmou 114 arquivos e verificou uma edição simulada, os vínculos por slug, as retiradas de oferta, a concorrência e a reversão. A função de ativação também foi exercitada como `service_role`. A conta autenticada comum foi impedida de chamar a reversão ou ler o histórico privado.

O gatilho existente foi exercitado em duas execuções locais de `after()` com a API real do Notion, PostgreSQL isolado e armazenamento em memória. A primeira parou após o checkpoint de Arsenal em 148 s e preservou a biblioteca anterior. A segunda retomou em 179 s, materializou 114 arquivos reais e ativou os mesmos 767 documentos. Cada execução ficou abaixo dos 300 s declarados nas duas rotas. A reversão devolveu os IDs, hashes, pacotes de origem e estados publicados da cópia oficial. A publicação ainda exige autorização para homologar no ambiente hospedado e ativar a revisão no destino.

O build e 27 testes de sincronização, extração, escolhas e contratos editoriais passaram. Também passaram as suítes de inventário, condições, Aba Ações, Domador e Classes da Forja. As duas regressões de inventário registradas na auditoria histórica já têm correção. A asserção antiga do manifesto v1.2 continua independente do Novo Livro.

### Capacidades ainda manuais

| Entidade ou fluxo | Regra anterior e regra atual | Limite concreto e recomendação |
| --- | --- | --- |
| Anamnese | Uma opção antiga falava em +1d8. Agora a regra aplica +1 de vantagem ao novo teste de Resistir, ou remove Envenenado. | As opções estruturam seleção e rolagem avulsa, sem resolver a condição no alvo ou repetir automaticamente um teste alheio. Usar o texto atualizado e a resolução manual já existente. |
| Biorreator | A biblioteca tinha as rolagens de pessoas e tempo. Agora a ficha também explicita núcleo de 15 PD, duração de processamento e interrupção por destruição. | O contrato prepara 1d6 para Reciclar e Decompor. Criação, armazenamento e interrupção de um objeto de cena seguem resolução manual. |
| Ninho | Antes exibia ataque com 2d8 + 3 e dano 2d6. Agora os Caçadores atacam com 1d10 + 5 e dano 1d4 + Biótica. | O contrato da magia seleciona tamanho e forma. A ficha não cria organismos, controla seus turnos ou executa o comando coletivo. Usar a ficha revisada e resolver no fluxo da mesa. |
| Modular Emoção, Manada e Campo de Saturação | Os resumos antigos generalizavam movimento, PA e saturação. A regra revisada define gatilhos condicionais por rodada, percepção da fonte, posicionamento e saída da área. | O executor não distingue intenção ou topologia automaticamente. As escolhas e a descrição estão atualizadas e a mesa resolve gatilhos e efeitos. |
| Rajada Elemental | A manifestação ígnea tinha 2d6. A ficha revisada usa 2d8 mais Energética e explicita efeitos por crítico, contato sólido e conexão elétrica. | As rolagens de dano-base estão configuradas. Crítico, gelo rompível e dano condicionado aos alvos adjacentes continuam manuais. Preservar a resolução por alvo do VTT. |
| Arsenal e Reconstruir | Arsenal já selecionava forma e Reconstruir rolava 3d6 para MIT. A edição revisada traz propriedades, matéria-prima, requisitos da forma e distribuição regional. | Arsenal lê a tabela para escolha. Reconstruir informa a quantidade a distribuir. Produção temporária de equipamento e distribuição de MIT seguem às ferramentas de mesa existentes. |
| Queimando, Envenenado e Saturado | Queimando exige MIT da região atingida. Envenenado exige cadência por origem, incluindo intoxicação arcana, que pode permanecer após sair da área de Saturado. | O resolvedor de fim da rodada aplica dano direto e agrupa condições por slug. O dano periódico e os testes por origem ficam manuais. Interagir para apagar fogo, a penalidade de PA e a redução de Mana continuam disponíveis. |
| Módulos e operações de Artífice | Runas v1.2 utilizavam categorias mais amplas. Os módulos v1.5 ocupam Encaixes e têm compatibilidades específicas, como a exclusão do Chacal em Camuflagem. | O instalador legado não verifica toda essa matriz e os efeitos por gatilho. Manter os vínculos antigos, usar a referência do Compêndio e deixar a instalação automática revisada pendente. |
| Progressão e operações específicas de classe | As características e os ranks revisados são publicados com os mesmos identificadores. | Os executores dedicados de Classe ainda contêm comandos codificados. A troca de texto, Rank e dados dos companheiros não implica substituir esses executores. Validar as combinações específicas que dependem de estado e alvos antes da virada. |

## Operação

A rotina existente mantém o disparo em segundo plano na abertura do Compêndio e o botão administrativo. Com COMPENDIO_FONTE=novo-livro, lê a raiz e as galerias revisadas. A primeira ativação confere o inventário inicial. Rodadas posteriores aceitam novas páginas e registros com contratos reconhecidos. Registros ausentes ficam no manifesto. Magias anteriormente publicadas neste pacote preservam o vínculo histórico e saem da oferta após captura completa. A retirada de capítulos da navegação segue o índice revisado.

A captura real chegou a mais de mil solicitações mesmo reaproveitando leituras verificadas da mesma sessão. A rotina pode retomar a coleta por página entre execuções. O checkpoint é privado e invalidado quando a página muda ou quando muda a revisão do conversor. O registro de última verificação avança depois da ativação completa. Após essa ativação vale o intervalo existente de 12 horas.

A biblioteca é atualizada em uma transação com verificação da revisão ativa e dos hashes anteriores. A reversão restaura os documentos anteriores, tira de circulação os documentos novos e pausa a próxima sincronização. A mídia permanece disponível para a reversão.

## Verificação

- A API, credencial e versão usadas pelo VTT confirmaram o acesso a RUPTURA (1.5) e às duas fontes revisadas. A coleta terminou com 55 páginas. São 42 capítulos, sete Classes e seis Vertentes.
- Nas seis Vertentes, foram extraídas 229 magias e 1.146 campos. As 229 conservaram o slug legado no ensaio contra a biblioteca versionada local. Omissão utiliza o slug de Ponto Cego, cuja equivalência foi confirmada pelo corpo integral, campos e custos. Mergulho conserva o texto de aquisição. ÍNDICE e SONDA conservam os IDs de escolha e recebem os textos revisados.
- O ensaio da função de sincronização com dados reais ativou 617 registros em PostgreSQL local e materializou 43 arquivos de mídia em armazenamento em memória. Foram verificadas falha atômica, nova execução após edição simulada, rejeição de revisão obsoleta e reversão. A integração do Notion foi usada somente para leitura.
- Condições e uma tabela real de 11 colunas do Arsenal tiveram pixels iguais aos da main no Chromium em 390 e 1280 px com os mesmos blocos de entrada.
- Os testes abaixo podem ser executados sem credenciais. As três falhas históricas continuam registradas separadamente em compendio-converter, inventario-console e inventory.

```sh
node --import tsx --test tests/unit/test-catalogos-editoriais.ts tests/unit/test-catalogos-v15.ts tests/integration/test-sincronizar-novo-livro.ts
./node_modules/.bin/tsc --noEmit --incremental false
git diff --check
```

## Auditoria original da biblioteca publicada em 12/12/2026

O CSV abaixo é o registro histórico da primeira auditoria. Os resultados da rodada de implementação estão no início deste documento. A [planilha das 134 correspondências](./COMPENDIO-CORRESPONDENCIAS-V15.csv) registra cada ID legado, trecho anterior, evidência do Novo Livro, classificação e consequência para a ficha. Quando há mais de um destino plausível, o link aponta para um candidato. A classificação descreve a evidência encontrada. A situação indica quais campos o adaptador prepara.

A cópia autorizada da biblioteca oficial continha 747 documentos publicados, em quatro pacotes. Foram lidos apenas metadados de pacote e documentos de conteúdo oficial pelo endpoint de leitura. A segunda leitura confirmou os mesmos hashes. A captura do Novo Livro contém 55 páginas e as 229 magias das seis Vertentes, com 1.146 campos extraídos. A comparação integral alertou para 15 magias publicadas com escolhas estruturadas. Corpo Feral, Germinar, Revestimento, Ressonância, Armadilha e Lastro passaram com o vínculo individual das opções narrativas aos textos do Novo Livro, mantendo os IDs. A preparação de uma rodada completa sobre os 747 documentos parou em Anamnese antes de acessar a mídia ou chamar a ativação.

| Catálogo | Registros publicados | O que a rodada de teste revelou |
| --- | ---: | --- |
| Capítulos | 67 | O Compêndio lê os capítulos do pacote ativo. O candidato do Novo Livro tem 55 páginas. A diferença de quantidade inclui diferenças no índice e nas subpáginas entre os livros. |
| Magias | 229 | 220 passaram individualmente contra a biblioteca oficial. Nove exigem validação do contrato de conjuração. O lote permanece inteiro. |
| Classes e Subclasses | 7 e 23 | Forja e ficha têm leitura de dossiês publicados. A progressão e as operações da ficha conservam os contratos legados. Três diferenças de Rank estão documentadas. |
| Condições e ações | 18 e 29 | O candidato pode vincular à fonte revisada quando a identidade é única. Condições usam a biblioteca e os contratos de efeitos existentes. A Aba Ações e os comandos de chat ainda usam o catálogo estático para regras operacionais e textos. |
| Itens, runas, escalpos e companheiros | 280, 38, 39 e 17 | Biblioteca e mercado leem os registros publicados. O adaptador atualiza preço e raridade nas linhas inequívocas. Contratos de compra, instalação, carga e companheiros permanecem vinculados aos modelos existentes. |

### Decisões que afetam personagens e mesas

- **Seis características preparadas.** Os Focos de Coordenador nos Ranks E, C e A têm a mesma progressão. Os três grupos FUNÇÕES de Técnico mantêm os IDs de Rank distintos e recebem os textos revisados. Ao lado das características, 48 vínculos comerciais foram preparados. Os módulos que ainda usam contratos legados aparecem separadamente no manifesto em `modulosComContratoLegado`.
- **79 identificadores ainda sem adaptação na cópia publicada.** Incluem as mudanças de Rank de Terapeuta e Vitalista, ações que mudaram de organização, runas candidatas a módulos, células de energia e itens com alteração de atributos. Apagar fogo já estava ausente da biblioteca publicada, com registro local arquivado. O CSV também explicita as divergências dos vínculos parcialmente preparados.
- **Progressão.** Expertise Cognitiva passa de E para C. Leitura de Desgaste e Triagem de Combate passam de C para E. Definir como fichas já progredidas conservam ou adquirem essas características antes de alterar os contratos.
- **Ações.** Sacar, Guardar ou Trocar agora tem um verbete único, com Acesso Rápido de 1 PA e Mochila de 2 PA. Preservar ambos os IDs. Acessar Trama deixa de se descrever como execução direta de Conectar. Conferir comandos e cartões da sessão.
- **Equipamentos.** BB-6 Claws e BB-6 Rotten compartilham identificação e dados comerciais. Rotten explicita um padrão de disparo em cone e dois encaixes. Véu de Malha deixa de impedir rastros digitais básicos durante a Sessão e passa a reduzir Rastro em 2 ao encerrá-la. Travas Inerciais perde, no resumo, a indicação de +2. Esses casos requerem uma decisão sobre o valor executado e os itens já instalados.
- **Runas.** Camuflagem de Máquinas Autônomas passa de –2 para –1, com restrição de instalação no Chacal. Autorreparo de máquina passa de recuperação integral de PD em descanso curto a 1d6 no curto e recuperação integral no longo. Interferência explicita exceção para conexões por cabo e efeito possível sobre o próprio vínculo. A equivalência do tipo de encaixe entre runa e módulo continua em aberto. Carcereiro segue descontinuado e Ameaças e Encontros permanece no backlog.

### Magias que bloqueiam a ativação

| Magia | Catálogo publicado | Evidência no Novo Livro e impacto |
| --- | --- | --- |
| Anamnese | Opções Remover Envenenado e Repetir Resistir. | As duas opções agora estão em prosa, com teste, vantagem e efeitos por resultado. Validar seleção e resultados sem renumerar IDs. |
| Biorreator | Filtrar, Reciclar e Decompor. Reciclar e Decompor executam efeitos estruturados. | O corpo descreve as três funções e um núcleo de 15 PD com interrupção por destruição. Conferir efeitos e conclusão do processamento. |
| Ninho | Dois grupos, tamanho e forma, com cinco opções ao todo. | Corpo descreve até três organismos, separa tamanhos e funções e inclui atributos e restrições. Validar as duas seleções e os textos vinculados. |
| Modular Emoção | Escolhas Amplificar e Reduzir. | O Novo Livro descreve teste de Vontade e diferencia efeito dominante, com +1 PA, de emoção reduzida. Validar correspondência e resumo das opções. |
| Manada | Escolhas Medo e Atração. | O texto trata a fonte, até três alvos e o teste de Vontade. Confirmar as duas opções e os efeitos de movimento. |
| Campo de Saturação | Baixa ou Alta. | A escolha aplica Insaturado ou Saturado enquanto a criatura estiver na área. Confirmar a correspondência e o encerramento individual. |
| Rajada Elemental | Três manifestações, cada uma com efeito estruturado. | A ficha revisada descreve ataque com Energética, defesa e resultados por manifestação. Conferir dados, condições e momento de aplicação efetivamente executados. |
| Arsenal | Oito formas, incluindo munição. | Formas agora em tabela de matéria-prima, dano, propriedades, PD e mãos. Validar cada chave da escolha e a quantidade de munição. |
| Reconstruir | Restaurar PD, Restaurar MIT (com efeito estruturado) e Reincorporar. | Novo Livro prevê até 30 PD, 3d6 MIT distribuídos pelas Regiões ou reincorporação a até 15 m. Validar destino e distribuição da restauração. |

### Consumidores que ainda limitam a atualização automática

- `src/app/mesas/[campaignId]/vtt/_compendio` usa a biblioteca ativa. Fallback e links históricos permitem abrir registros antigos. Remoções são reportadas em `ausentes`; documentos e magias com vínculos persistentes ainda não são retirados automaticamente da oferta ou da navegação.
- `_forja/acervo/classes.ts`, `_forja/acervo/vertentes.ts` e `useClassePublicada.ts` utilizam dados publicados quando existem. Dossiês, progressão e práticas legadas utilizadas como reserva ainda podem divergir quando o candidato não cobre um campo. As rotas de desenvolvimento carregam fixtures estáticas.
- `AcoesPanel.tsx`, `abaAcoes.ts`, `_painel/acoes/comandosChat.ts` e `chatPainel.ts` usam o JSON v1.2. `identidadeComando.ts` também mantém o índice de magias de reserva para cartões históricos. Ações atualizadas no Notion chegam ao capítulo de Combate, mas ainda não atualizam todos os textos e comportamentos desses consumidores.
- `ClassPanel.tsx`, `IdentityPanel.tsx`, `panels/classe` e `character/huntingCompanion.ts` conservam referências do motor ou leiautes de dados do catálogo legado. Os modelos de companheiros da biblioteca alimentam o acervo de máquinas. A fonte revisada de cada característica e os contratos de companheiros precisam ser cotejados antes de substituir os dados fixos usados para execução.
- A rotina aceita capítulos e magias novas com contratos simples suportados. O adaptador dos demais catálogos parte dos registros vigentes. Novas Classes, Subclasses, ações, runas, módulos e demais modelos fora do contrato reconhecido exigem mapeamento antes de alimentar todos os consumidores.

## Sequência de ativação e rollback

1. Com autorização para homologação, executar o build da branch em ambiente dedicado com banco e bucket isolados, a integração do Novo Livro e limite de 300 s nas duas rotas. Usar `COMPENDIO_AMBIENTE=normal` em um ambiente isolado em que a guarda permita sincronizar. Prévia permanece bloqueada. Aplicar a migração versionada somente ao banco autorizado.
2. Ativar `COMPENDIO_FONTE=novo-livro` e abrir o Compêndio para acionar a rotina existente. Acompanhar o tempo das execuções, a persistência dos checkpoints e o manifesto. Quando a janela de leitura terminar sem concluir, abrir o Compêndio novamente ou usar o botão administrativo existente. Após uma rodada íntegra, uma nova abertura só dispara verificação se a última tiver mais de 12 horas.
3. Conferir a revisão ativada, os hashes e os vínculos por slug no ambiente isolado. Usar fichas de teste com magias aprendidas, itens equipados, runas instaladas, progressão, companheiros e cartões anteriores. Conferir que entradas descontinuadas saíram da oferta e que cada fluxo manual continua acessível. Durante a virada, conferir com as mesas se há testes de condição legados ainda abertos e resolver esses testes pelo procedimento aplicável antes de retomar a sessão.
4. Com autorização específica para publicar, guardar os IDs, hashes e a revisão atual da biblioteca oficial. Aplicar a migração no destino autorizado e liberar a configuração de fonte no ambiente da publicação. Acompanhar a primeira rodada pelo botão administrativo. Verificar o novo manifesto, o Compêndio, a Forja e os vínculos históricos. Usar a próxima edição autoral regular para confirmar a propagação automática, sem editar o Notion para forçar o teste.
5. Para reverter, executar `reverter_livro_ruptura(revisao_atual)` com a revisão ativa e a função administrativa. A transação restaura a revisão anterior, arquiva documentos novos e pausa a fonte revisada. Uma execução concorrente que já havia começado é barrada mesmo se o hash voltar ao valor que ela leu. Conferir os hashes restaurados e os vínculos. Se houver edições posteriores, a reversão recusa a operação e exige reconciliação. A mídia é mantida. Somente retirar a pausa do manifesto após corrigir a causa e conferir a revisão restaurada.


### Publicação com a infraestrutura existente

A validação local com o Notion real, a biblioteca oficial isolada e rollback comprovado serve de base. A prévia do projeto Vercel está configurada com as mesmas variáveis Supabase de produção e a guarda do VTT desabilita sincronização em Preview. O projeto Supabase acessível não tem outro banco de homologação. O push dispara uma prévia nesse projeto. Para publicar sem custo adicional, manter o push pendente até autorizar a publicação e garantir que a branch não acione um deploy com essas credenciais compartilhadas.

1. **Backup.** Antes da janela autorizada, exportar a biblioteca oficial publicada com pacotes, revisões, IDs, slugs, estado, versões, hashes e payloads completos. Conferir que o export pode ser lido e registrar o deploy Vercel ativo. Preservar a mídia existente e os objetos associados. Durante a janela, suspender importações administrativas concorrentes.
2. **Preparação.** Conferir a ponta da main e preservar suas alterações posteriores ao checkout aprovado. Depois das autorizações explícitas, aplicar a migração versionada e usar a pausa existente para manter o pacote Novo Livro em `draft` até a virada. Se ele ainda não existir, criar somente a linha `notion-ruptura-v1-5` com hash nulo e `{"sincronizacaoPausada":true}` no manifesto. Se existir, confirmar o status e o hash antes de alterar o manifesto. Fazer o deploy autorizado com `COMPENDIO_FONTE=novo-livro`. Enquanto o pacote estiver em rascunho, o Compêndio continua lendo a biblioteca anterior.
3. **Ativação.** Na janela autorizada, retirar a pausa somente do pacote e da revisão previamente conferidos. Usar o botão administrativo para acompanhar a primeira rodada. Se houver checkpoint parcial, retomar pelo mesmo botão ou por uma abertura autenticada do Compêndio. Conferir a revisão completa, os hashes e o manifesto. Usar Compêndio, Forja e fichas de teste para confirmar os vínculos e a oferta. Observar a próxima edição regular percebida pelo gatilho automático.
4. **Reversão.** Se a primeira ativação falhar antes do RPC, preservar o acervo ativo e voltar a pausar a coleta. Se já houver revisão publicada, executar `reverter_livro_ruptura` com o hash ativo, comparar com o backup e verificar a leitura da biblioteca anterior. Preservar o histórico de revisão e a mídia. Se o problema também afetar a aplicação, retornar ao deploy registrado após restaurar o acervo. Se o RPC identificar edições posteriores, manter a operação suspensa e reconciliar essas edições antes de restaurar.

## Evidência da última verificação

- No PostgreSQL local, a cópia com 747 docs atravessou uma falha de coleta, retomou de um checkpoint persistente e completou 53 checkpoints (raiz e páginas das galerias são relidas). A validação parou antes do RPC e todos os hashes da biblioteca permaneceram iguais.
- Em um ensaio separado sobre o catálogo de referência local, o PostgreSQL executou a transação com 617 candidatos e 681 registros-base, rejeitou gravação parcial e revisão concorrente, e restaurou o acervo anterior. Também foi confirmado o slug aprendido anterior de Omissão. A cópia da biblioteca oficial ainda não chegou ao ponto de ativação por causa dos contratos descritos acima.
- O ensaio de preparação verifica edição, duas adições e uma ausência sem aplicar contagem fixa após a ativação inicial. Também verifica que mudança durante a preparação de mídia e mudança na ordem da galeria invalidam a rodada. A detecção é conservadora, baseada nas revisões fornecidas pelo Notion e na lista revisada das galerias. A API não oferece uma transação de leitura entre páginas.
- As três falhas históricas foram reproduzidas. `test-compendio-converter.ts:145` espera pelo menos 13 entradas em um manifesto legado com 12. A avaliação de mudanças sintéticas passou antes da asserção do manifesto; o publicador do Novo Livro usa outra configuração. `test-inventario-console.ts:69` compara capacidade 0 com 10, e `test-inventory.ts:73` compara capacidade 2 com 1. São relevantes à homologação de equipamentos e fichas, embora não acionem a coleta nem a transação. O ensaio isolado não confirmou a compatibilidade integral dessas operações.

O resultado acima descreve a primeira auditoria. Consulte a rodada de implementação no início do documento para o estado atual.
