# Integração do Novo Livro

O checkout parte da main. Compêndio, Forja e ficha preservam os componentes e o CSS. Dossiês, textos de Vertente e magias obtêm a revisão publicada pela biblioteca. Os JSONs históricos de Classes e Vertentes continuam como reserva para o acervo anterior. A ficha mantém os contratos, efeitos, slugs e progressão existentes.

## Operação

A rotina existente mantém o disparo em segundo plano na abertura do Compêndio e o botão administrativo. Com COMPENDIO_FONTE=novo-livro, lê a raiz e as galerias revisadas. A primeira ativação confere o inventário inicial. Rodadas posteriores aceitam novas páginas e registros com contratos reconhecidos. Registros ausentes ficam no manifesto e permanecem disponíveis até que sua remoção possa ser verificada.

A captura real chegou a mais de mil solicitações mesmo reaproveitando leituras verificadas da mesma sessão. A rotina pode retomar a coleta por página entre execuções. O checkpoint é privado e invalidado quando a página muda ou quando muda a revisão do conversor. O registro de última verificação avança depois da ativação completa. Após essa ativação vale o intervalo existente de 12 horas.

A biblioteca é atualizada em uma transação com verificação da revisão ativa e dos hashes anteriores. A reversão restaura os documentos anteriores, tira de circulação os documentos novos e pausa a próxima sincronização. A mídia permanece disponível para a reversão.

## Verificação

- A API, credencial e versão usadas pelo VTT confirmaram o acesso a RUPTURA (1.5) e às duas fontes revisadas. A coleta terminou com 55 páginas. São 42 capítulos, sete Classes e seis Vertentes.
- Nas seis Vertentes, foram extraídas 229 magias e 1.146 campos. As 229 conservaram o slug legado no ensaio contra a biblioteca versionada local. Omissão utiliza o slug de Ponto Cego, cuja equivalência foi confirmada pelo corpo integral, campos e custos. Mergulho conserva o texto de aquisição. ÍNDICE e SONDA conservam os IDs de escolha e recebem os textos revisados.
- O ensaio da função de sincronização com dados reais ativou 617 registros em PostgreSQL local e materializou 43 arquivos de mídia em armazenamento em memória. Foram verificadas falha atômica, nova execução após edição simulada, rejeição de revisão obsoleta e reversão. A integração do Notion foi usada somente para leitura.
- Condições e uma tabela real de 11 colunas do Arsenal tiveram pixels iguais aos da main no Chromium em 390 e 1280 px com os mesmos blocos de entrada.
- Os testes abaixo podem ser executados sem credenciais. As três falhas históricas continuam registradas separadamente em compendio-converter, inventario-console e inventory.

```sh
node --import tsx --test scripts/test-catalogos-editoriais.ts scripts/test-catalogos-v15.ts scripts/test-sincronizar-novo-livro.ts
./node_modules/.bin/tsc --noEmit --incremental false
git diff --check
```

## Auditoria da biblioteca publicada em 12/12/2026

A [planilha das 134 correspondências](COMPENDIO-CORRESPONDENCIAS-V15.csv) registra cada ID legado, trecho anterior, evidência do Novo Livro, classificação e consequência para a ficha. Quando há mais de um destino plausível, o link aponta para um candidato. A classificação descreve a evidência encontrada. A situação indica quais campos o adaptador prepara.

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

1. Resolver os contratos bloqueadores e as decisões de identidade, instalação e progressão do CSV. Em ambiente isolado, montar a biblioteca novamente a partir de uma leitura oficial atualizada. Comparar por tipo, ID, slug, hash e campos mecânicos. Conferir que todos os destinos do índice e links de chat permanecem resolvíveis e que os consumidores com conteúdo legado não escondem uma divergência conhecida.
2. Validar a compilação e a abertura do Compêndio no ambiente que executará a tarefa em segundo plano. Medir o limite efetivo da função e o tempo de páginas, mídia e preparação final. Interromper uma rodada após um checkpoint, repetir em outra instância e verificar que a aprovação final ocorre dentro do limite. `after()` dura até o limite da função e não agenda novas tentativas sozinho. O gatilho atual volta na próxima abertura elegível do Compêndio ou no botão de administração.
3. Antes da primeira ativação autorizada, guardar os hashes e a revisão do acervo ativo. Em uma cópia isolada, usar fichas e mesas de teste com magias aprendidas, efeitos, itens equipados, runas instaladas, companheiros, escopos de mesa e cartões antigos. Verificar os vínculos por slug e a leitura do novo conteúdo. Uma validação sobre vínculos reais de produção exigirá autorização de leitura própria.
4. Com autorização específica de publicação, aplicar a migração versionada do Novo Livro, habilitar `COMPENDIO_FONTE=novo-livro` no ambiente autorizado e usar o botão existente para acompanhar a primeira rodada. Registrar revisão, manifesto e hashes antes e depois. Validar os consumidores do passo 3 e observar uma rodada automática após uma edição autorizada no ambiente de origem. Nenhuma alteração do Notion foi executada nesta auditoria.
5. Se os documentos, vínculos ou contratos divergirem, pausar o Novo Livro. Executar `reverter_livro_ruptura(revisao_atual)` com a revisão ativa e verificar o acervo restituído. A reversão só aceita a revisão ativa e rejeita documentos alterados após ela. Mantém mídia para recuperação e marca o manifesto como pausado. Confirmar a revisão anterior no Compêndio, Forja e fichas antes de voltar a rodar.

## Evidência da última verificação

- No PostgreSQL local, a cópia com 747 docs atravessou uma falha de coleta, retomou de um checkpoint persistente e completou 53 checkpoints (raiz e páginas das galerias são relidas). A validação parou antes do RPC e todos os hashes da biblioteca permaneceram iguais.
- Em um ensaio separado sobre o catálogo de referência local, o PostgreSQL executou a transação com 617 candidatos e 681 registros-base, rejeitou gravação parcial e revisão concorrente, e restaurou o acervo anterior. Também foi confirmado o slug aprendido anterior de Omissão. A cópia da biblioteca oficial ainda não chegou ao ponto de ativação por causa dos contratos descritos acima.
- O ensaio de preparação verifica edição, duas adições e uma ausência sem aplicar contagem fixa após a ativação inicial. Também verifica que mudança durante a preparação de mídia e mudança na ordem da galeria invalidam a rodada. A detecção é conservadora, baseada nas revisões fornecidas pelo Notion e na lista revisada das galerias. A API não oferece uma transação de leitura entre páginas.
- As três falhas históricas foram reproduzidas. `test-compendio-converter.ts:145` espera pelo menos 13 entradas em um manifesto legado com 12. A avaliação de mudanças sintéticas passou antes da asserção do manifesto; o publicador do Novo Livro usa outra configuração. `test-inventario-console.ts:69` compara capacidade 0 com 10, e `test-inventory.ts:73` compara capacidade 2 com 1. São relevantes à homologação de equipamentos e fichas, embora não acionem a coleta nem a transação. O ensaio isolado não confirmou a compatibilidade integral dessas operações.

A publicação permanece bloqueada pelos contratos das nove magias, pelos casos de catálogo com impacto mecânico e pela falta de verificação do tempo da função no ambiente de execução. A validação de remoção termina em detecção segura; a retirada coordenada, preservando vínculos históricos, ainda está pendente.
