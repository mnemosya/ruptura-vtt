# FARMÁCIA E VERTINAS · Rodada 1 · Cura e estabilização

Página no Notion: 28. FARMÁCIA E VERTINAS (https://app.notion.com/p/4310a136355281378b4acdc4c701bdf5)
Texto atual conferido com o Notion em 27/12/2026.
Situação: aprovada pela autora em 27/12/2026.

## Como aplicar

- Cada item traz o bloco ATUAL, copiado literalmente da página, e o bloco NOVO.
- Localize o bloco ATUAL e substitua pelo NOVO. Não reescreva nem "melhore" o texto.
- Preserve o que não aparece aqui: toggles, títulos, divisores, imagens, menções, as outras linhas da tabela e as fichas não listadas.
- Se um bloco ATUAL não for encontrado exatamente, pare e avise; não adapte por conta própria.

## ABERTURA DO CAPÍTULO

### 1. Segundo parágrafo

ATUAL

```
Esses recursos podem ser utilizados por qualquer pessoa, mas determinados procedimentos exigem conhecimento médico. Embora permitam intervenções rápidas, não substituem tratamentos especializados para lesões graves ou consequências permanentes.
```

NOVO

```
Qualquer pessoa pode usar esses itens, e só o Medkit pede um teste. Eles permitem intervenções rápidas, mas não substituem tratamentos especializados para lesões graves ou consequências permanentes.
```

## TABELA DA FARMÁCIA

### 2. Linha do Ansiolítico

ATUAL

```
| Ansiolítico | Recupera 1d6 PE. | 1 | Comum | 1 | 100 |
```

NOVO

```
| Ansiolítico | Recupera <b>1d6 PE</b>. | 1 | Comum | 1 (até 3 doses) | 100 |
```

### 3. Linha do Estabilizador de Humor

ATUAL

```
| Estabilizador de Humor | Recupera 3d6 PE ao final de um descanso curto. | 1 | Incomum | 1 | 200 |
```

NOVO

```
| Estabilizador de Humor | Recupera <b>3d6 PE</b> ao final de um descanso curto ou longo. | 1 | Incomum | 1 (até 3 doses) | 200 |
```

### 4. Linha do Injetor Nanocurativo

ATUAL

```
| Injetor Nanocurativo | Recupera 3d6 PV imediatamente. | 1 | Raro | 1 | 500 |
```

NOVO

```
| Injetor Nanocurativo | Recupera <b>3d6 PV</b> imediatamente. | 1 | Raro | 1 (até 3 doses) | 500 |
```

### 5. Linha do Medkit

ATUAL

```
| Medkit | Recupera 1d6 + 2 PV em sucesso, metade em falha. CD 10. | 3 | Comum | 1 | 200 |
```

NOVO

```
| Medkit | Recupera <b>1d6 + 2 PV</b> em sucesso, metade em falha. CD 10. | 3 | Comum | 1 | 200 |
```

## LISTA DA FARMÁCIA

### 6. ANSIOLÍTICO

ATUAL

```
<toggle>
<b>ANSIOLÍTICO</b>

<i>Comum</i>

Composto neuroquímico de ação rápida, utilizado para conter crises agudas de estresse e restaurar a estabilidade mental em situações extremas. É comercializado em cápsulas sublinguais ou ampolas injetáveis, formuladas para agir em poucos segundos.

<b>Efeito:</b> o alvo recupera imediatamente 1d6 PE.

<b>Uso:</b> <b><code>1 PA</code></b><br /><b>Alcance:</b> pessoal ou adjacente<br /><b>Usos:</b> 1<br /><b>Espaços:</b> 1<br /><b>Preço:</b> 100 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>ANSIOLÍTICO</b>

<i>Comum</i>

Composto neuroquímico de ação rápida, utilizado para conter crises agudas de estresse e restaurar a estabilidade mental em situações extremas. É comercializado em cápsulas sublinguais ou ampolas injetáveis, formuladas para agir em poucos segundos.

<b>Efeito:</b> o alvo recupera imediatamente <b>1d6 PE</b>.

<b>Uso:</b> <b><code>1 PA</code></b>

<b>Alcance:</b> pessoal ou adjacente

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 100 Ⱥ
</toggle>
```

### 7. ESTABILIZADOR DE HUMOR

ATUAL

```
<toggle>
<b>ESTABILIZADOR DE HUMOR</b>

<i>Incomum</i>

Composto neuroquímico associado a microcristais rúnicos que regulam a atividade límbica e reduzem respostas hormonais prolongadas ao estresse. Ao contrário de medicamentos emergenciais, sua ação depende de um período de repouso para produzir resultados consistentes.

<b>Efeito:</b> o alvo recupera 3d6 PE ao concluir um descanso curto. A dose deve ser administrada no início do descanso e é consumida mesmo que ele seja interrompido.

<b>Uso:</b> administração antes do descanso, sem custo de PA fora de cenas organizadas em rodadas<br /><b>Alcance:</b> pessoal ou adjacente<br /><b>Usos:</b> 1<br /><b>Espaços:</b> 1<br /><b>Preço:</b> 200 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>ESTABILIZADOR DE HUMOR</b>

<i>Incomum</i>

Composto neuroquímico associado a microcristais rúnicos que regulam a atividade límbica e reduzem respostas hormonais prolongadas ao estresse. Ao contrário de medicamentos emergenciais, sua ação depende de um período de repouso para produzir resultados consistentes.

<b>Efeito:</b> o alvo recupera <b>3d6 PE</b> ao concluir um descanso curto ou longo. Se o descanso for interrompido antes de 30 minutos, a dose se perde.

<b>Uso:</b> no início do descanso

<b>Alcance:</b> pessoal ou adjacente

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 200 Ⱥ
</toggle>
```

### 8. KIT DE ESTABILIZAÇÃO (PE)

ATUAL

```
<toggle>
<b>KIT DE ESTABILIZAÇÃO (PE)</b>

<i>Comum</i>

Conjunto de emergência equipado com microeletrodos, sensores cerebrais e estabilizadores neuroquímicos. Sua função é manter a atividade neural de um paciente em Colapso mental dentro de parâmetros mínimos até que seja possível realizar um tratamento mais completo.

<b>Efeito:</b> estabiliza automaticamente uma criatura adjacente em Colapso mental, conforme as regras de estabilização de <b><mention url="https://app.notion.com/p/4310a13635528190b074d03af41b9825">13. VIDA, ESTRESSE E MANA</mention></b>.

<b>Uso:</b> <b><code>2 PA</code></b><br /><b>Alcance:</b> adjacente<br /><b>Usos:</b> 1<br /><b>Espaços:</b> 1<br /><b>Preço:</b> 50 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>KIT DE ESTABILIZAÇÃO (PE)</b>

<i>Comum</i>

Conjunto de emergência equipado com microeletrodos, sensores cerebrais e estabilizadores neuroquímicos. Sua função é manter a atividade neural de um paciente em Colapso mental dentro de parâmetros mínimos até que seja possível realizar um tratamento mais completo.

<b>Efeito:</b> estabiliza, sem teste, uma criatura em Colapso mental. O Marcador de Colapso para de avançar, mas a criatura não recupera PE nem deixa de estar <b><code>Delirando</code></b>.

<b>Uso:</b> <b><code>1 PA</code></b>

<b>Alcance:</b> adjacente

<b>Usos:</b> 1

<b>Espaços:</b> 1

<b>Preço:</b> 50 Ⱥ
</toggle>
```

### 9. KIT DE ESTABILIZAÇÃO (PV)

ATUAL

```
<toggle>
<b>KIT DE ESTABILIZAÇÃO (PV)</b>

<i>Comum</i>

Estojo portátil de emergência contendo agentes hemostáticos, selantes vasculares e dispositivos de suporte circulatório. É utilizado para impedir que um paciente em estado crítico sucumba antes de receber tratamento adequado.

<b>Efeito:</b> estabiliza automaticamente uma criatura adjacente em Colapso físico, conforme as regras de estabilização de <b><mention url="https://app.notion.com/p/4310a13635528190b074d03af41b9825">13. VIDA, ESTRESSE E MANA</mention></b>.

<b>Uso:</b> <b><code>2 PA</code></b><br /><b>Alcance:</b> adjacente<br /><b>Usos:</b> 1<br /><b>Espaços:</b> 1<br /><b>Preço:</b> 25 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>KIT DE ESTABILIZAÇÃO (PV)</b>

<i>Comum</i>

Estojo portátil de emergência contendo agentes hemostáticos, selantes vasculares e dispositivos de suporte circulatório. É utilizado para impedir que um paciente em estado crítico sucumba antes de receber tratamento adequado.

<b>Efeito:</b> estabiliza, sem teste, uma criatura em Colapso físico. O Marcador de Colapso para de avançar, mas a criatura não recupera PV nem deixa de estar <b><code>Morrendo</code></b>.

<b>Uso:</b> <b><code>1 PA</code></b>

<b>Alcance:</b> adjacente

<b>Usos:</b> 1

<b>Espaços:</b> 1

<b>Preço:</b> 25 Ⱥ
</toggle>
```

### 10. INJETOR NANOCURATIVO

ATUAL

```
<toggle>
<b>INJETOR NANOCURATIVO</b>

<i>Raro</i>

Seringa contendo nanorrobôs rúnicos programados para identificar danos celulares e iniciar a reparação acelerada dos tecidos. Após a aplicação, os nanorrobôs selam vasos comprometidos, estimulam a regeneração e recompõem estruturas lesionadas em poucos segundos.

O processo é doloroso e provoca aquecimento localizado, mas permite recuperar rapidamente pacientes que sofreram ferimentos graves.

<b>Efeito:</b> o alvo recupera imediatamente 3d6 PV.

<b>Uso:</b> <b><code>1 PA</code></b><br /><b>Alcance:</b> pessoal ou adjacente<br /><b>Usos:</b> 1<br /><b>Espaços:</b> 1<br /><b>Preço:</b> 500 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>INJETOR NANOCURATIVO</b>

<i>Raro</i>

Seringa contendo nanorrobôs rúnicos programados para identificar danos celulares e iniciar a reparação acelerada dos tecidos. Após a aplicação, os nanorrobôs selam vasos comprometidos, estimulam a regeneração e recompõem estruturas lesionadas em poucos segundos.

O processo é doloroso e provoca aquecimento localizado, mas permite recuperar rapidamente pacientes que sofreram ferimentos graves.

<b>Efeito:</b> o alvo recupera imediatamente <b>3d6 PV</b>.

<b>Uso:</b> <b><code>1 PA</code></b>

<b>Alcance:</b> pessoal ou adjacente

<b>Usos:</b> 1

<b>Espaços:</b> 1 (até 3 doses)

<b>Preço:</b> 500 Ⱥ
</toggle>
```

### 11. MEDKIT

ATUAL

```
<toggle>
<b>MEDKIT</b>

<i>Comum</i>

Estojo portátil para atendimento de ferimentos em campo. Contém curativos, selantes de pele, sprays antissépticos, analgésicos, material de sutura e instrumentos médicos descartáveis.

<b>Efeito:</b> faça um teste de <b><code>Medicina</code></b>, CD 10, para tratar um alvo adjacente ou a si mesmo.

- <b>Sucesso:</b> o alvo recupera 1d6 + 2 PV.
- <b>Falha:</b> o alvo recupera metade de 1d6 + 2 PV, arredondada para baixo após somar o modificador.

Cada tentativa consome um uso, independentemente do resultado. Essas regras também se aplicam aos Medkits integrados em Máquinas Autônomas.

<b>Uso:</b> <b><code>2 PA</code></b><br /><b>Alcance:</b> pessoal ou adjacente<br /><b>Usos:</b> 3<br /><b>Espaços:</b> 1<br /><b>Preço:</b> 200 Ⱥ

<image source="notion-file-block://4350a136-3552-812a-95a8-e2ba85cbe985/7209cd46-0a5a-4df6-a644-e8a2430bfefa?space_id=e889e2ac-7b73-49a4-a5c4-728471ebe7f4&name=image.png" />
</toggle>
```

NOVO

```
<toggle>
<b>MEDKIT</b>

<i>Comum</i>

Estojo portátil para atendimento de ferimentos em campo. Contém curativos, selantes de pele, sprays antissépticos, analgésicos, material de sutura e instrumentos médicos descartáveis.

<b>Efeito:</b> gaste 1 uso e faça um teste de <b><code>Medicina</code></b> contra CD 10 para tratar um alvo adjacente ou a si mesmo.

- <b>Sucesso:</b> o alvo recupera <b>1d6 + 2 PV</b>.
- <b>Falha:</b> o alvo recupera metade do total, arredondada para baixo.

<b>Uso:</b> <b><code>2 PA</code></b>

<b>Alcance:</b> pessoal ou adjacente

<b>Usos:</b> 3

<b>Espaços:</b> 1

<b>Preço:</b> 200 Ⱥ

<image source="notion-file-block://4350a136-3552-812a-95a8-e2ba85cbe985/7209cd46-0a5a-4df6-a644-e8a2430bfefa?space_id=e889e2ac-7b73-49a4-a5c4-728471ebe7f4&name=image.png" />
</toggle>
```

## Sem alteração

- **Preços da rodada:** todos mantidos.
- **CD do Medkit:** continua fixa em 10. Pelo 11, a CD própria do item vale, e o narrador ajusta a situação com vantagem ou desvantagem de 1 ou 2.
- **Raridade no topo da ficha:** mantida, como no 25 e no 27.

## Mudanças de regra aprovadas

- **Itens 7 e 8, Kits de Estabilização:** o uso passa de `2 PA` para `1 PA`.
- **Itens 2, 3, 4, 5, 6 e 9, doses:** Ansiolítico, Estabilizador de Humor e Injetor Nanocurativo ocupam 1 Espaço a cada 3 doses do mesmo item.
- **Itens 3 e 6, Estabilizador de Humor:** funciona em descanso curto ou longo, e a dose só se perde se o descanso parar antes de 30 minutos.

## Para outros capítulos

- **27. MÁQUINAS AUTÔNOMAS, Socorrista (rodada 3):** a ação `Estabilizar` passa de `2 PA` para `1 PA`, e "conforme 13. VIDA, ESTRESSE E MANA" pode sair do fim dela, como nos kits. Os números do Medkit continuam iguais.
- **VTT, carga:** `src/lib/character/carga.ts` precisa contar 1 Espaço a cada 3 doses, como no ajuste já anotado para Chip de Dados, Escuta e Rastreador.
- **VTT, Kits de Estabilização:** o custo vem da ficha do item. Com `1 PA`, sacar do Acesso Rápido e usar passam a caber na mesma ação.
