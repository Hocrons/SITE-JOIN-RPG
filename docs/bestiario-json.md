# Fichas do Bestiário em arquivo (paratus-bestiario)

Bestiário → **Importar** → escolher o `.json`. A janela mostra a prévia (o que entra, o que é atualizado, o token de cada ficha e avisos) e só grava ao confirmar. O modelo completo fica em `/modelo-bestiario-paratus.json` (botão "Baixar o modelo" na mesma janela); "Exportar" gera o arquivo das fichas atuais no mesmo formato.

## Estrutura

```json
{ "formato": "paratus-bestiario", "versao": 1, "fichas": [ { "nome": "Guarda Imperial", "...": "..." } ] }
```

Também aceita uma lista de fichas solta ou uma ficha só. **Nome + token + variante** identificam a ficha: importar de novo atualiza. Fichas de variantes diferentes podem ter o mesmo nome (ex.: seis "Guarda Imperial", uma por variante).

| Campo | O que é |
|---|---|
| `nome` | obrigatório |
| `tipo` | `ameaca` ou `npc` |
| `faccao` | `imperio`, `rebeliao`, `cidade`, `independentes`, `criaturas` (sem ela, vem do grupo do token) |
| `vd` | número |
| `token` | id do token no `manifest.json` do pacote de tokens (sem ele, procura um token com o mesmo nome) |
| `variante` | opcional: a variante do token (ex.: `recruta`). Com ela, a ficha vale só para aquela variante; sem ela, para todas. A da variante tem prioridade |
| `descritores`, `tamanho` | texto |
| `presenca` | `{ "dt": 20, "dano": "2d6 mental", "imunidade": "NEX 40%" }` |
| `sentidos` | `{ "percepcao": "2O+5", "iniciativa": "2O+10", "especiais": "Visão no escuro" }` |
| `defesa`, `pv`, `machucado` | números (machucado padrão: metade do PV) |
| `testes` | `{ "fortitude": "2O+5", "reflexos": "2O", "vontade": "1O" }` |
| `resistencias`, `vulnerabilidades`, `imunidades` | texto |
| `atributos` | `{ "AGI": 2, "FOR": 2, "INT": 1, "PRE": 1, "VIG": 2 }` |
| `pericias` | `[{ "nome": "Atletismo", "teste": "2O+5" }]` |
| `deslocamento` | texto, ex.: `"9m"` |
| `acoes` | `[{ "tipo": "padrao", "nome": "Lança", "alcance": "Corpo a corpo", "teste": "2O+10", "critico": "x3", "dano": "1d8+4", "tipo_dano": "perfuração", "descricao": "" }]` (tipo: `padrao`, `movimento`, `completa`, `livre`, `reacao`) |
| `habilidades` | `[{ "nome": "...", "descricao": "..." }]` |
| `nota` | nota do mestre |

Testes no formato do livro: `2O+12` (dois d20, fica com o maior, +12) ou `2d20+12`; `0O+3` rola dois e fica com o menor.

## Ligação com os tokens

A ficha guarda o `token`. Ao "Pôr no mapa", os tokens usam a imagem da biblioteca e o PV da ficha. Na importação, a opção "Ligar às fichas os tokens que já estão nos mapas" faz os tokens já colocados com aquela imagem passarem a usar a ficha (PV próprio; quem já levou dano mantém o PV atual). Tokens ligados a outra ficha não mudam.
