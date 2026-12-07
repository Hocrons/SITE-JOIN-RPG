---
name: cenario-de-imagem
description: Cria um cenário (cena) do mapa 3D do Paratus a partir de uma imagem 2D — planta baixa, mapa desenhado ou ilustração de um lugar — com paredes, cômodos, portas, janelas, escadas, luzes, terreno difícil e criaturas usando as peças do próprio editor, e opcionalmente os móveis modelados no Blender (GLB). Use quando o usuário mandar uma imagem e pedir um cenário, cena, mapa 3D, planta ou casa no mapa 3D, ou pedir para usar o Blender para isso.
---

# Cenário 3D a partir de uma imagem

Fale com o usuário em pt-BR. Ele não é necessariamente da área de tecnologia: explique o resultado em termos de
mesa (cômodos, portas, o que está oculto), não de código.

## Princípio: estrutura no editor, decoração no Blender

- **Paredes, cômodos, portas, janelas, escadas** saem do gerador `scene:plan`, que usa as mesmas funções do editor.
  Só assim as regras funcionam: parede bloqueia movimento e dá cobertura, cômodo oculto fica escondido **no
  servidor**, escada troca de andar. Nunca modele a estrutura no Blender (um GLB é só enfeite para as regras).
- **Móveis e objetos** podem virar modelos 3D no Blender (etapa 5, opcional). Até lá ficam como caixas do tamanho
  certo, que já ocupam espaço no mapa.

## Etapa 1 — Ler a imagem e combinar a escala

1. Abra a imagem com a ferramenta Read (o usuário pode arrastar o arquivo, colar ou dar o caminho).
2. Descreva em 3–6 linhas o que entendeu: cômodos, ligações, andares, o que parece secreto.
3. **Escala**: use a que o usuário disser ("cada quadrado = 1,5 m", "a casa tem 12 × 8 m"). Se ele não disse,
   estime por referências (porta ≈ 0,9 m, cama ≈ 2 m, quadrado de grid de RPG = 1,5 m) e **diga a estimativa**.
   Arredonde medidas para 0,25 m.
4. Só pergunte antes de seguir se algo essencial for ambíguo (ex.: não dá para saber quantos andares). Caso
   contrário, siga e liste as suposições no final.
5. Recuse copiar mapas de produtos oficiais/comerciais protegidos; imagens próprias ou livres, sim.

## Etapa 2 — Escrever a planta (`planta.json`)

Pasta de trabalho: `vtt/cenarios/<nome-curto>/` (está no `.gitignore`: o repositório é público e o mapa pode ser
privado; nunca faça commit dela). Copie a imagem para lá se ajudar.

Coordenadas em **metros**, vistas de cima, como na imagem: **x para a direita, z para baixo**. Pode usar a origem no
canto superior esquerdo; o gerador centraliza tudo sozinho (`"center": false` desliga).

```jsonc
{
  "name": "Mansão Valença",            // nome da cena
  "lighting": "night",                 // outdoor | indoor | night
  "structureConfidential": true,       // jogadores só recebem a planta das regiões reveladas
  "floors": [                           // de baixo para cima; cada um tem a altura "height" (padrão 3 m)
    {
      "name": "Térreo",
      "rooms": [ { "name": "Sala", "rect": [x0, z0, x1, z1], "hidden": false } ],   // hidden padrão = true
      "walls": [ { "points": [[x,z], [x,z], ...], "closed": true, "exterior": true } ],
      "doors":   [[x, z]],              // ponto SOBRE uma parede; vão de 0,9 × 2,1 m
      "windows": [[x, z]],              // vão de 1,0 m, peitoril 0,9 m
      "stairs":  [ { "from": [x,z], "to": [x,z] } ],   // pé → direção da subida; sobe a altura do andar
      "lights":  [[x, z]],              // luminária que os jogadores podem ligar/desligar
      "difficultTerrain": [ { "rect": [x0, z0, x1, z1] } ],
      "props": [ { "name": "Mesa", "at": [x,z], "size": [larg, alt, prof], "rotationDeg": 0, "hidden": false } ],
      "characters": [ { "at": [x,z], "name": "Agente" } ],   // tokens de jogador (vincular a ficha depois)
      "creatures":  [ { "at": [x,z], "name": "Vulto" } ]     // sempre começam ocultas
    }
  ]
}
```

Regras para a planta sair boa:
- **Paredes**: trace cada parede **uma vez**. Contorno externo = uma polilinha `closed` com `exterior: true`;
  paredes internas = polilinhas separadas. Não duplique o trecho comum de dois cômodos. Pontas a menos de 0,2 m
  de outra ponta são unidas sozinhas.
- **Portas/janelas**: o ponto precisa estar a menos de 0,3 m da linha da parede e a pelo menos ~0,5 m das pontas.
  As portas são **vãos** (passagem livre); porta que abre e tranca é um objeto 3D com parte articulada (etapa 5).
- **Cômodos**: retângulos que cobrem o piso; formas em L = dois retângulos com o mesmo nome. Comece **ocultos**
  (padrão) tudo que os jogadores ainda não devem ver; só a área inicial com `"hidden": false`.
- **Segredos** (passagem secreta, porão, criatura): cômodo oculto ou `hidden: true` — o servidor não envia isso
  aos jogadores. Nunca dependa de "esconder na tela".
- Andar superior: repita o contorno do que existe em cima; a escada fica no andar de baixo.
- Exemplo completo e testado: `vtt/apps/server/scripts/examples/planta-exemplo.json`. O formato exato (zod) está
  em `vtt/apps/server/scripts/scene-from-plan.ts`.

## Etapa 3 — Gerar e conferir

```bash
D="$(git rev-parse --show-toplevel)/vtt/cenarios/<nome>"   # sempre caminhos absolutos (o script roda em apps/server)
cd vtt && pnpm --filter @vtt/server scene:plan "$D/planta.json" "$D/<nome>.scene.json"
```

- Erro aponta o item ("Porta 3 em [x, z]: nenhuma parede inteira…"): corrija a planta e rode de novo.
- **Confira visualmente** (recomendado, ~10 s): gera capturas de cima e isométrica da cena importada no editor.
  ```bash
  cd vtt/e2e && SCENE_PLAN=<caminho absoluto da planta.json> npx playwright test scene-from-plan --project=chromium
  ```
  Leia `vtt/e2e/test-results/scene-from-plan.png` e `scene-from-plan-iso.png` e compare com a imagem original
  (cômodos no lugar, portas onde deveriam, escala plausível). Ajuste e repita até ficar fiel. Usa portas próprias
  de teste (8797/5183 e 8798/5184), não mexe no `pnpm dev` do usuário.

## Etapa 4 — Entregar ao usuário

Explique em poucas linhas:
1. Onde está o arquivo `.scene.json`.
2. Como usar: no mapa 3D, entrar como mestre → **Editar cena** → **Importar JSON** → conferir → **Publicar**.
   (Importar substitui o rascunho da cena aberta: use uma cena nova — botão **Nova cena** — para não perder outra.)
3. As suposições (escala, o que ficou oculto, o que foi interpretado) e o que revisar no editor (G move, E gira).
4. Depois de publicar: vincular os tokens às fichas no inspetor (seção "Regras do mapa") e revelar cômodos
   conforme a investigação avança.

## Etapa 5 (opcional) — Móveis no Blender

Só quando o usuário pedir modelos 3D. Verifique `blender --version`; se não houver, diga como instalar
(Arch: `sudo pacman -S blender`; Windows: blender.org) e pare esta etapa.

1. Para cada objeto da lista de `props`, escreva **um script Python** em `vtt/cenarios/<nome>/blender/` que crie o
   modelo com `bpy` (low-poly, estilo sóbrio de investigação/horror, poucos materiais, sem texturas externas).
2. Convenções obrigatórias (docs/specs/ASSET_PIPELINE.md): metros; base no chão (Y = 0 no glTF) e centrado em X/Z;
   frente = +Z; partes móveis como **objetos separados com nome** (ex.: `Door`, `Drawer`) e origem na dobradiça /
   posição fechada; nomes ASCII únicos.
3. Exporte sem janela:
   ```bash
   blender -b --factory-startup -P "$D/blender/<objeto>.py" -- "$D/assets/<id>/model.glb"
   ```
   No script: `bpy.ops.export_scene.gltf(filepath=..., export_format='GLB', export_yup=True, export_apply=True)`.
   Para converter um FBX/OBJ pronto: `blender -b -P tools/blender/convert_to_glb.py -- in.fbx out.glb --origin-floor`.
4. Ao lado do GLB, escreva `asset.json` (`format: "asset.v1"`, `id` em `[a-z0-9-]`, `dimensions` = `size` do
   prop, `license: { "id": "LicenseRef-own", "author": "<pergunte ou deixe 'Mesa Paratus'>", "generator": "Blender" }`,
   `parts` para portas/gavetas). Valide: `cd vtt && pnpm asset validate "$D/assets/<id>"`.
5. Para o usuário: no editor, **Assets 3D → Importar asset (GLB + asset.json)**, colocar o objeto e apagar a
   caixa provisória de mesmo nome.

## Não faça

- Não commite `vtt/cenarios/`, imagens do usuário nem cenas geradas; não publique nada na internet.
- Não grave direto no banco nem use endpoints de desenvolvimento para substituir cenas: o caminho é o
  "Importar JSON" do editor, feito pelo mestre.
- Não invente regras do jogo nem dados de ficha; criaturas e personagens são só tokens.
