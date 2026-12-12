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

## Limites da revisão publicada

Classes e Subclasses recebem as descrições e características com correspondência inequívoca. Características sem correspondência mantêm o texto anterior. Condições e ações recebem vínculos de origem confirmados. As automações e descrições associadas que ainda carecem de auditoria mecânica preservam os dados da biblioteca. O adaptador comercial atualiza preço e raridade de itens, escalpos e máquinas com linha inequívoca. O ensaio registrou 134 pendências no manifesto, incluindo 15 características, sete ações, 70 itens, 38 runas e quatro escalpos. Algumas runas têm nomes semelhantes aos dos módulos revisados. A equivalência mecânica permanece aberta. A rotina não infere contratos para novos itens, Classes ou Subclasses.

A ativação em produção continua pendente. Antes da virada, conferir os itens pendentes do manifesto, comparar os hashes com uma cópia isolada da biblioteca hoje publicada e validar a retomada no ambiente que executa o after(). A aplicação da migração e a ativação em produção exigem autorização própria.
