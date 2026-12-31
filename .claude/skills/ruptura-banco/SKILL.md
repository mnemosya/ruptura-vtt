---
name: ruptura-banco
description: Como mudar o banco do Ruptura VTT (Supabase/Postgres) sem quebrar a mesa - migração, tabela, coluna, função RPC, RLS, grant, storage, conflito de revisão e correção de dados. Use sempre que a tarefa criar ou editar arquivo em supabase/migrations, escrever SQL, chamar uma RPC nova, mexer em permissão de jogador ou narrador, usar service role, ou investigar "permission denied", gravação que não acontece, exclusão que falha ou consulta lenta. Leia antes de escrever a primeira linha de SQL. Para gravação e atualização em tempo real no app, leia também ruptura-mesa-ao-vivo.
---

# Banco do Ruptura

Há **um banco só**: o computador, os endereços de teste da Vercel e o site publicado usam o mesmo. Uma branch isola código, nunca dados. Toda escrita de teste e toda migração valem para todos na hora.

## O que precisa do sim da autora

- **Aplicar uma migração.** Escrever o arquivo é parte da tarefa; aplicar, não. Diga em uma frase o que muda para quem joga e se dá para voltar.
- **Apagar ou reescrever dados.** Mostre antes quantas linhas e de quem.
- Se ela não autorizar agora, termine o código, diga que a migração está escrita e **não aplicada**, e o que fica sem funcionar até lá.

Se a ferramenta bloquear o comando, não tente por outro caminho (script, MCP, SQL avulso): conte e peça.

## Escrever a migração

1. Leia a **última** definição do que vai mudar. Funções são reescritas em várias migrações: `grep -lniE "function (public\.)?<nome>" supabase/migrations/*.sql | tail -1`. Partir de uma versão antiga desfaz correções em silêncio.
2. Crie `supabase/migrations/AAAAMMDDHHMMSS_assunto_em_portugues.sql`, com número maior que o último. Migração aplicada não se edita: faça outra.
3. Comece com um comentário dizendo qual tela precisa disso, o que falhava e o que a migração deixa como estava. É a documentação que a próxima pessoa lê.
4. Acrescente antes de remover. O site publicado continua com o código anterior enquanto a migração já vale, então a versão antiga precisa seguir funcionando. Remoção vai numa migração posterior.
5. Coluna nova tem padrão igual ao comportamento de hoje, para campanha antiga não mudar sozinha.
6. Faça poder rodar duas vezes: `if not exists`, `create or replace`, `drop policy if exists`.

### Função RPC

Modelo curto e atual: `supabase/migrations/20261231001000_excluir_campanha.sql`.

- `security definer` exige `set search_path = public, pg_temp` e conferência de quem chama **dentro** da função. Ela passa por cima da RLS, então a conferência é a única proteção.
- Feche e abra na ordem: `revoke all … from public, anon;` e depois `grant execute … to authenticated;`. O Postgres dá execução a todos por padrão.
- Trocar os parâmetros cria outra função ao lado da antiga. Remova a antiga quando nenhum código publicado a usar.
- A mensagem de `raise exception` pode chegar à tela: português, com o fato.

### Conflito de revisão

Use `errcode = 'check_violation'`. **Nunca `'40001'` nem `'serialization_failure'`:** o PostgREST deste projeto repete sem limite a transação que falha com esse código. O app reconhece o conflito pela **mensagem**, então mudar o texto quebra a tela: procure quem o compara (`grep -rn "mudou em outra tela" src`).

### Permissão

- RLS decide **linhas**, não colunas. Esconder um campo do jogador pede grant por coluna ou função que devolva só o permitido.
- `vtt_scenes` já é assim: coluna nova precisa de `grant select (<coluna>) on public.vtt_scenes to authenticated;`, senão a leitura inteira falha com "permission denied". O nome da cena sai por `vtt_nome_da_cena`.
- O que o jogador não pode saber não sai do banco. Esconder só na tela não esconde: ele chega pela rede e pelo tempo real.
- Reaproveite as funções de acesso (`is_campaign_member`, `is_campaign_owner`, `vtt_pode_ver_cena`, `can_move_vtt_token`) em vez de repetir a regra.
- Tabela que a tela acompanha ao vivo entra na publicação `supabase_realtime`. Tabela com campo secreto não: avise por um evento sem conteúdo e releia pela função.

### Consulta

- Permissão por item vira função **em lote** (`20261231010000_assets_assinaveis_em_lote.sql`), não uma chamada por linha.
- Liste as colunas que a tela mostra. Ler a ficha inteira para desenhar um cartão já deixou telas lentas.

## No servidor do app

- Tudo passa pelo cliente com escopo da pessoa (`src/lib/auth/scopedClient.ts`), e quem decide o acesso é o banco.
- Service role (`src/lib/supabase/adminClient.ts`) é exceção, com os casos listados no topo do arquivo. Caso novo pede motivo escrito ali.
- Jogada de jogador que muda a ficha de outro passa por `comoMesa` (`src/lib/vtt/comoMesa.ts`): o servidor confere e a mesa grava, por lista fechada de funções. Nada vindo do navegador entra sem conferência.

## Aplicar, depois do sim

1. Confira no banco se já não foi aplicada: procure a tabela, coluna ou função que ela cria. O registro de migrações do Supabase **não** acompanha esta pasta.
2. Um arquivo de cada vez, na ordem: `npm run db:migrate:generic -- <arquivo.sql>`.
3. Nunca `supabase db push` nem `supabase migration up`: eles tentariam reaplicar quase tudo.
4. Confira que valeu: chame a função ou leia a coluna com conta de jogador **e** de narrador.
5. `npm run db:drift` compara as funções do repositório com as vivas.
6. Diga no commit que a migração foi aplicada e em que data.

## Antes de entregar

- [ ] `npm run verify:structure`, que barra o 40001 em migração nova
- [ ] testado como narrador, como jogador da campanha e como alguém de fora
- [ ] excluir a campanha, a cena ou o personagem ainda funciona com a tabela nova (`on delete`)
- [ ] dados de teste em campanha descartável, apagados no fim (`npm run check:residuo-de-fixtures`)
- [ ] nenhum segredo, e-mail ou identificador de pessoa no SQL: o repositório é público

Testes de integração gravam no banco de verdade. O plano é pequeno e já parou por excesso de pedidos: rode só os da parte alterada, um de cada vez.
