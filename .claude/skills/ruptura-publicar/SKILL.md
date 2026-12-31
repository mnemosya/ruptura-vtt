---
name: ruptura-publicar
description: Processo de commit, branch, versão, migração, publicação e volta atrás do Ruptura VTT, que é responsabilidade do Claude e não da autora. Use sempre que ela pedir "commita", "faz push", "publica", "sobe", "manda pra main", "lança versão", perguntar se falta commitar ou se já está no ar, ou quando o site publicado quebrar. Use também ao terminar qualquer mudança no código, porque o commit local é automático, antes de começar mudança grande ou arriscada, para decidir onde trabalhar, e antes de qualquer git push, npm run versao ou ação na Vercel.
---

# Publicar o Ruptura

**`git push` na `main` publica o site.** A Vercel começa sozinha, sem outra confirmação, e hoje não há conferência automática no GitHub: o que você não rodar, ninguém roda.

## Quem decide o quê

A autora decide **publicar, gastar dinheiro e apagar dados**. O resto é seu: nome de branch, ordem dos passos, testes, versão, conferência. Não entregue uma lista de comandos para ela rodar. Conte o resultado em linguagem simples: o que mudou para quem joga, se está no ar e o que ficou de fora.

O commit local é seu: faça sem perguntar, nos casos da seção "Commit". Push, versão, migração e apagar coisas pedem o sim dela. "Commita" não inclui push; "faz push" na `main` inclui publicar.

## Onde trabalhar

| Mudança | Lugar |
|---|---|
| Ajuste de tela, correção pequena | direto no checkout principal, onde o localhost dela roda |
| Grande, demorada ou que pode quebrar a mesa | branch curta, `feat/assunto` ou `fix/assunto` |

O endereço de teste da Vercel usa **o mesmo banco** do site publicado: branch protege o código, não os dados. Avise antes de testar ali algo que grava. Não troque de branch no checkout principal com trabalho de outra sessão aberto.

## Commit

**Commite sozinho quando:**
- a correção ou o ajuste que ela pediu terminou e passou na conferência;
- uma fase de trabalho grande fechou e a mesa funciona;
- ela aprovou o que viu, ou passou para outro assunto sem recusar;
- você vai começar algo arriscado e o que já está pronto merece um ponto de volta.

**Não commite quando:**
- o trabalho está pela metade, ou um teste falhou por causa da mudança;
- a mudança é visual e ela ainda não viu;
- ela disse para esperar, ou que é só um teste;
- o arquivo mistura mudanças de outra sessão e não dá para separar com segurança.

Conte em uma linha no fim da resposta o que entrou. Se ela não gostar, desfaça com `git revert`, sem reescrever o histórico.

Como fazer:

1. `git status` e `git diff`. Várias sessões trabalham na mesma pasta ao mesmo tempo.
2. "Commit de tudo" quer dizer tudo **desta conversa**. Adicione arquivo por arquivo, nunca `git add -A` nem `git add src`. Num arquivo com mudanças de duas sessões, separe os trechos. Diga o que ficou de fora.
3. O repositório é público. Nada de `.env`, chave, e-mail, dado de jogador ou caminho pessoal.
4. Mensagem: `tipo(escopo): descrição` em português. O texto vai direto para o changelog, então escreva o que mudou para quem joga. Só `feat`, `fix`, `style` e `perf` contam para a versão.
5. Um assunto por commit. Se há migração, diga no corpo se já foi aplicada e quando.

## Conferir antes de publicar

Rode em paralelo o que não depende entre si:

```bash
npm run verify:structure
```
```bash
npx next typegen && npx tsc --noEmit
```
```bash
npm run lint
```

E ainda:
- Os testes `test:*` das partes alteradas, e no máximo um `check:*` de navegador por vez.
- `npm run build` quando mudar rota, configuração, dependência ou leitura de arquivo. Não rode com o `next dev` dela aberto na mesma pasta: os dois escrevem em `.next`. Use uma worktree.
- Retoque de estilo não pede tudo isso: estrutura, tipos e uma olhada na tela bastam.

Falhou: leia a causa. Se a falha já existia antes da mudança, prove e diga; não esconda.

## Publicar

1. `git fetch` e veja se a `main` remota andou. Nunca `push --force` na `main`.
2. **Banco primeiro.** Migração que o código novo usa é aplicada antes do push, com o sim dela (skill `ruptura-banco`). Ela só acrescenta, para o site antigo seguir de pé durante a troca.
3. Variável de ambiente nova: precisa existir na Vercel antes. Peça que ela cole o valor lá; não receba segredo pela conversa.
4. **Versão:** na `main`, `npm run versao` mostra a prévia. Mostre a ela o número e o que entra. Com o ok, `npm run versao -- --lancar`. Detalhes em `docs/development/VERSOES.md`; nunca edite o `CHANGELOG.md` à mão.
5. `git push origin main --follow-tags`.
6. Evite horário de sessão: quem está com a mesa aberta pode pegar a troca no meio.

Push sem versão nova é possível, quando ela pedir só o push. Diga que o número na tela continua o mesmo.

## Conferir depois

Só diga "está no ar" depois de ver:
- [ ] a publicação do **commit certo** terminou com sucesso na Vercel
- [ ] a página de entrada abre no endereço publicado
- [ ] os erros do servidor nos minutos seguintes não têm nada novo

Entrar com a conta dela é com ela. Se não deu para conferir alguma parte, diga qual.

## Se quebrar

1. Site fora ou mesa sem funcionar: proponha **voltar a publicação anterior** na Vercel. É o mais rápido e não mexe no código.
2. Voltar o site **não** volta o banco. Se houve migração, confira se a versão anterior funciona com ela. Desfazer dados é outra decisão, dela.
3. Depois, corrija com um commit novo ou `git revert`. Não reescreva o histórico da `main`.
4. Enquanto a volta estiver ativa, confira na Vercel se o próximo push vai mesmo para o ar.
5. Conte o que aconteceu, quem foi afetado e o que evita repetir.

## Limpeza

Antes de apagar branch ou worktree, compare com a `main` arquivo por arquivo e procure trabalho sem commit. Mostre o que há e espere o sim. Tags não se apagam: guardam versões e trabalho arquivado.
