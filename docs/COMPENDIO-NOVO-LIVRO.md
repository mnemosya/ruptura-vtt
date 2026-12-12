# Integração do Novo Livro

O checkout desta integração parte da main. O Compêndio mantém os componentes, estilos e navegação existentes. A Forja usa o mesmo grimório e consulta as magias da revisão publicada, com o acervo anterior como reserva enquanto a revisão nova estiver indisponível. A ficha consulta a biblioteca de conteúdo como antes.

## Operação

A rotina existente preserva o disparo na abertura do Compêndio e a janela de 12 horas após uma rodada bem-sucedida. Com COMPENDIO_FONTE=novo-livro, coleta a raiz revisada e as galerias autorizadas de Classes e Vertentes. O servidor valida o livro e as fichas de magia em memória. O inventário de lançamento vale para a primeira ativação. Nas próximas rodadas, registros ausentes aparecem no manifesto e continuam disponíveis até que a remoção seja confirmada.

A publicação atualiza a biblioteca existente em uma transação. A rotina verifica a revisão e os hashes anteriores antes de gravar. A mídia já publicada permanece disponível, inclusive para reversão. A reversão restaura a revisão anterior, tira de circulação os documentos introduzidos pela rodada e pausa a sincronização. A pausa deve ser retirada explicitamente após a revisão do motivo da reversão.

## Testes locais

```sh
node --import tsx --test scripts/test-catalogos-v15.ts scripts/test-sincronizar-novo-livro.ts
./node_modules/.bin/tsc --noEmit --incremental false
git diff --check
```

A migração foi exercitada com PostgreSQL isolado via PGlite. Foram testados erro parcial na transação, rejeição de revisão obsoleta, duas reversões e privilégio de execução. Nenhuma instância remota recebeu a migração.

## Evidência e bloqueios

- O conector de leitura abriu a raiz, os sete dossiês de Classe e as seis Vertentes. O índice contém 42 capítulos em sete Partes. Nas Vertentes há 229 campos Nível e 1.146 campos editoriais ao contar os cinco rótulos obrigatórios e Aquisição. São contagens do conteúdo fornecido pelo conector.
- O token configurado para o VTT recebeu 404 no endpoint de blocos da raiz revisada. O conector entrega Markdown e metadados. A captura com identidades de bloco, data sources e mídia usada pelo servidor depende da API com a credencial do VTT.
- A rotina grava capítulos e pode publicar magias cujas identidades e contratos passem pela validação. Colisão de slug sem equivalência comprovada e conjuração nova fora do contrato validado bloqueiam a rodada. O transcritor ainda precisa de conferência da paridade dos blocos reais, incluindo tabelas, links e imagens.
- Classes/Subclasses e demais catálogos estruturados continuam nos contratos e fontes atuais da biblioteca. Falta verificar proveniência e equivalências de classes, ranks, ações, condições e equipamentos antes de conectá-los à publicação automática. Os dossiês da Forja ainda usam o acervo local para Classes e para a apresentação geral das Vertentes.
- Para substituir o conteúdo publicado, habilitar a integração de leitura do VTT no Novo Livro, validar uma captura com os mesmos endpoints do servidor em ambiente isolado, concluir as correspondências e medir a rodada integral no limite do processo que executa o after(). A migração e a ativação em produção ficam sujeitas a autorização separada.
