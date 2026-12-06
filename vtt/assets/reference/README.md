# Assets de referência (VTT-045)

Modelos de exemplo do pipeline de assets 3D, gerados por script (trabalho próprio, licença **CC0-1.0**).
Cada pasta é um pacote `asset.v1`: `asset.json` + `model.glb`.

| Pasta | Categoria | Peças móveis |
|---|---|---|
| `gaveteiro-antigo` | móvel | porta (dobradiça) e gaveta (desliza, guarda itens) |
| `bau-antigo` | móvel | tampa (dobradiça no eixo X, começa trancada); o baú guarda itens |
| `porta-de-madeira` | arquitetura | folha da porta (dobradiça) |
| `mesa-de-jantar` | móvel | nenhuma; o tampo guarda itens |
| `caderno-de-notas` | item coletável | nenhuma |

- Regerar: `pnpm --filter @vtt/server assets:reference` (saída determinística).
- Validar: `pnpm asset validate assets/reference/<pasta>`.
- Importar no VTT: editor → "Assets 3D" → "Importar asset (GLB + asset.json)".
