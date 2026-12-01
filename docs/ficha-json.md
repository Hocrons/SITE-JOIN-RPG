# Ficha em JSON (formato `paratus-ficha`, versão 1)

O site importa e exporta fichas neste formato: **Ficha → Importar ou exportar ficha (JSON)**.

- Esquema formal (JSON Schema): [`/ficha-paratus.schema.json`](../public/ficha-paratus.schema.json)
- Arquivo de exemplo completo: [`/modelo-ficha-paratus.json`](../public/modelo-ficha-paratus.json)

## Regras

1. **O site calcula, o arquivo não manda**: Defesa, deslocamento, carga e categoria/espaços de itens do catálogo. Se vierem no arquivo, são ignorados (com aviso). O ajuste manual de Defesa/deslocamento continua no "Editar ficha".
2. **Seções que vêm no arquivo substituem as da ficha**: se o arquivo tem `inventario`, o inventário da ficha vira exatamente o do arquivo. Seção ausente = fica como está. Para mudar só os atributos, mande só `fichas`.
3. **Cada ficha é opcional**: `"99"` (normal) e `"50"` (alternativa). Campo ausente = fica como está.
4. **Valores atuais não mudam**: PV, SAN, PE e PD atuais ficam como estão (só os máximos vêm do arquivo).
5. **Nomes são conferidos com o catálogo** (acentos e maiúsculas não importam). O que não existir aparece na prévia como **fora do catálogo**, com sugestão quando houver um nome parecido ("Katanna" → "Katana"). Dá para trocar pela sugestão ou importar como item livre (sem efeitos automáticos).
6. **Patente**: se o inventário passar do limite de categoria, o jogador não consegue importar; o mestre pode importar mesmo assim.

## Estrutura

```json
{
  "formato": "paratus-ficha",
  "versao": 1,
  "personagem": { "nome": "…", "classe": "Combatente", "trilha": "Aniquilador", "origem": "Militar" },
  "fichas": {
    "99": {
      "nex": 35, "pv_max": 44, "san_max": 24, "pe_max": 9,
      "pd_max": null,
      "atributos": { "AGI": 3, "FOR": 2, "INT": 1, "PRE": 1, "VIG": 2 },
      "pericias": [
        { "nome": "Luta", "grau": "veterano" },
        { "nome": "Pontaria", "grau": "treinado", "bonus": 2 },
        { "nome": "Profissão (mecânico)", "atributo": "INT", "grau": "treinado" }
      ]
    },
    "50": { "nex": 35, "pv_max": 30, "atributos": { "AGI": 2, "FOR": 1, "INT": 1, "PRE": 1, "VIG": 1 } }
  },
  "inventario": [
    { "nome": "Katana", "modificacoes": ["Certeira"], "maldicoes": [] },
    { "nome": "Proteção leve", "vestido": true },
    { "nome": "Granada de fragmentação", "quantidade": 2 },
    { "nome": "Relógio do avô", "categoria": "I", "espacos": 0.5, "descricao": "…", "paranormal": true }
  ],
  "habilidades": [
    { "nome": "A Favorita", "alvo": "Katana", "na_ficha_50": true },
    "Técnica Letal"
  ],
  "rituais": ["Amaldiçoar Arma"]
}
```

### Campos

| Onde | Campo | O que é |
|---|---|---|
| `fichas.*` | `nex` | 0 a 99 |
| | `pv_max`, `san_max`, `pe_max`, `pd_max` | máximos (`pd_max` só para quem usa Determinação) |
| | `atributos` | `AGI`, `FOR`, `INT`, `PRE`, `VIG` (inteiros) |
| | `pericias[]` | `nome`; `grau` (`destreinado` 0, `treinado` +5, `veterano` +10, `expert` +15); `bonus` (sem grau = total; com grau = extra); `atributo` (opcional, padrão do livro) |
| `inventario[]` | `nome` | nome do catálogo (ou só o nome como texto) |
| | `quantidade`, `nota`, `vestido` | `vestido` só para proteções (padrão `true`) |
| | `modificacoes`, `maldicoes` | listas de nomes do catálogo |
| | `categoria`, `espacos`, `descricao`, `paranormal`, `tipo` | **só para itens fora do catálogo** |
| `habilidades[]`, `rituais[]` | `nome` | nome do catálogo (ou só o nome como texto) |
| | `na_ficha_50` | também vale na ficha de 50% (padrão `false`) |
| | `alvo` | nome de um item do inventário (ex.: A Favorita) |
| | `nota`, `descricao`, `tipo` | `descricao`/`tipo` só para o que está fora do catálogo |

Perícias do livro (atributo padrão): Acrobacia AGI, Adestramento PRE, Artes PRE, Atletismo FOR, Atualidades INT, Ciências INT, Crime AGI, Diplomacia PRE, Enganação PRE, Fortitude VIG, Furtividade AGI, Iniciativa AGI, Intimidação PRE, Intuição PRE, Investigação INT, Luta FOR, Medicina INT, Ocultismo INT, Percepção PRE, Pilotagem AGI, Pontaria AGI, Profissão INT, Reflexos AGI, Religião PRE, Sobrevivência INT, Tática INT, Tecnologia INT, Vontade PRE.

## Dica

O jeito mais seguro de começar é **Exportar a ficha atual**: o arquivo sai neste formato, com os nomes exatamente como o site conhece. Edite e importe de volta.
