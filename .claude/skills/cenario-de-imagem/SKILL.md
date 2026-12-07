---
name: cenario-de-imagem
description: Cria cenários e personagens para o mapa 3D do Paratus a partir de imagens 2D ou descrições — planta baixa/mapa/ilustração de um lugar vira cena com paredes, cômodos, portas, janelas, escadas, luzes e terreno difícil (peças do editor); personagens de jogador, NPCs, animais e monstros viram tokens com tamanho e visão do livro; e, opcionalmente, móveis, personagens e criaturas modelados no Blender (GLB). Use quando o usuário pedir um cenário, cena, mapa 3D, planta, casa, personagem, NPC, animal, monstro, criatura, miniatura ou token para o mapa 3D, ou pedir para usar o Blender para isso.
---

# Cenários e personagens 3D a partir de imagens

Fale com o usuário em pt-BR. Ele não é necessariamente da área de tecnologia: explique o resultado em termos de
mesa (cômodos, portas, o que está oculto), não de código.

## Princípio: estrutura no editor, decoração no Blender

- **Paredes, cômodos, portas, janelas, escadas** saem do gerador `scene:plan`, que usa as mesmas funções do editor.
  Só assim as regras funcionam: parede bloqueia movimento e dá cobertura, cômodo oculto fica escondido **no
  servidor**, escada troca de andar. Nunca modele a estrutura no Blender (um GLB é só enfeite para as regras).
- **Móveis e objetos** podem virar modelos 3D no Blender (etapa 5, opcional). Até lá ficam como caixas do tamanho
  certo, que já ocupam espaço no mapa.
- **Personagens, NPCs, animais e monstros** são **tokens**: andam pelas regras (deslocamento, tamanho, visão no
  escuro, turno de combate) e podem ser vinculados a uma ficha do site. Na planta viram miniaturas provisórias do
  tamanho certo; com o Blender (etapa 6) ganham modelo próprio, que continua sendo token.

Pedidos possíveis — escolha as etapas:
- "Faça este cenário" (imagem de lugar) → etapas 1–4 (+5/6 se pedir modelos).
- "Coloque estes personagens/monstros na cena" → etapa 2 (seção tokens) + 3–4.
- "Faça um modelo 3D deste monstro/personagem/animal" (imagem ou descrição, sem cenário) → só a etapa 6.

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
privado; nunca faça commit dela). Copie a imagem para lá se ajudar. **Essa pasta é o que o mestre importa de uma
vez** no editor ("Importar pasta do cenário"), então mantenha sempre esta organização:

```
vtt/cenarios/<nome>/
  planta.json               a planta (esta etapa)
  <nome>.scene.json         a cena gerada (etapa 3) — UMA só na raiz da pasta
  assets/<id>/asset.json    cada modelo 3D (etapas 5 e 6), com model.glb ao lado
  assets/<id>/model.glb     (thumb.png opcional, PNG até 256 KiB)
  blender/…                 scripts e prévias (o editor ignora)
```

Coordenadas em **metros**, vistas de cima, como na imagem: **x para a direita, z para baixo**. Pode usar a origem no
canto superior esquerdo; o gerador centraliza tudo sozinho (`"center": false` desliga).

```jsonc
{
  "name": "Mansão Valença",            // nome da cena
  "lighting": "night",                 // outdoor | indoor | night
  "structureConfidential": true,       // jogadores só recebem a planta das regiões reveladas
  "surfaces": { "style": "necroterio", "dir": "assets" },   // opcional: piso/parede com modelo 3D (ver "Pisos e paredes")
  "floors": [                           // de baixo para cima; cada um tem a altura "height" (padrão 3 m)
    {
      "name": "Térreo",
      "rooms": [ { "name": "Sala", "rect": [x0, z0, x1, z1], "hidden": false } ],   // hidden padrão = true
      "walls": [ { "points": [[x,z], [x,z], ...], "closed": true, "exterior": true } ],
      "doors":   [[x, z]],              // ponto SOBRE uma parede; vão de 0,9 × 2,1 m
      "windows": [[x, z]],              // vão de 1,0 m, peitoril 0,9 m
      "stairs":  [ { "from": [x,z], "to": [x,z] } ],   // pé → direção da subida; sobe a altura do andar
      "lights":  [[x, z]],              // luminária que os jogadores podem ligar/desligar
      "ceilingLights": [[x, z]],        // lâmpada pendurada no teto (liga/desliga); prefira em interiores
      "difficultTerrain": [ { "rect": [x0, z0, x1, z1] } ],
      "props": [ { "name": "Mesa", "at": [x,z], "size": [larg, alt, prof], "rotationDeg": 0, "hidden": false } ],
      "characters": [ { "at": [x,z], "name": "Agente" } ],   // jogadores e NPCs (visíveis por padrão)
      "creatures":  [ { "at": [x,z], "name": "Vulto" } ]     // animais e monstros (ocultos por padrão)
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
- **Tokens** (`characters` e `creatures`), campos opcionais além de `at`/`name`:
  `size` (`minusculo` | `pequeno` | `medio` | `grande` | `enorme` | `colossal`, tabela 7.1 do livro, padrão
  `medio`), `sense` (`normal` | `penumbra` | `escuro`), `color` (`#rrggbb`), `rotationDeg` (para onde olha),
  `hidden`, `notes` (anotação só do mestre, ex.: "ataca se a luz apagar").
  - Personagem de jogador → `characters`; depois o mestre vincula a ficha no inspetor e o jogador passa a controlar.
  - NPC → `characters` (sem ficha, só o mestre move); NPC secreto → `"hidden": true`.
  - Animal comum → `creatures` com `"hidden": false` se já estiver à vista (ex.: cachorro `pequeno`, cavalo `grande`).
  - Monstro/paranormal → `creatures` (oculto até aparecer), com `size` e `sense` coerentes com a descrição.
  - Tamanho por referência: rato/gato `minusculo`; criança/cachorro `pequeno`; pessoa `medio`; cavalo/urso `grande`
    (2×2 quadrados); elefante/carro `enorme` (3×3); prédio vivo `colossal` (6×6). Em dúvida, diga a escolha.
  - Não invente estatísticas (PV, Defesa, ataques): isso fica na ficha/ameaça do site.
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
1. Onde está a pasta do cenário (`vtt/cenarios/<nome>`, caminho completo).
2. Como usar: no mapa 3D, entrar como mestre → **Nova cena** → **Editar cena** → **Importar pasta do cenário** →
   escolher a pasta `<nome>` → esperar "Pasta importada… N de N modelos 3D enviados" → conferir → **Publicar**.
   Um clique envia todos os modelos 3D e coloca tudo no lugar; importar de novo a mesma pasta não duplica modelos.
   (Importar substitui o rascunho da cena aberta: por isso a **Nova cena** antes.) Sem modelos 3D, também dá para
   usar **Importar JSON** com o `.scene.json`.
3. As suposições (escala, o que ficou oculto, o que foi interpretado) e o que revisar no editor (G move, E gira).
4. Depois de publicar: vincular os tokens às fichas no inspetor (seção "Regras do mapa"), revelar cômodos
   conforme a investigação avança e mostrar cada monstro (desmarcar "oculto") quando ele aparecer.

## Etapa 5 (opcional) — Móveis no Blender

Só quando o usuário pedir modelos 3D. Verifique `blender --version`; se não houver, diga como instalar
(Arch: `sudo pacman -S blender`; Windows: blender.org) e pare esta etapa (e a 6).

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
   Depois **otimize** (texturas no limite da categoria + geometria comprimida; o mapa fica mais leve em placa
   integrada): `pnpm asset optimize "$D/assets/<id>" /tmp/<id>-opt && rm -rf "$D/assets/<id>" && mv /tmp/<id>-opt "$D/assets/<id>"`.
   Exporte do Blender com texturas grandes à vontade: o optimize reduz só o que passa do limite.
5. **Sempre já posicionados na cena**: no `props` da planta, troque `size`/`color` por `"asset": "assets/<id>"`
   (pasta relativa à planta) e um `rotationDeg` que vire a frente (+Z do modelo = para baixo na imagem; 90 = frente
   para a esquerda, -90 = direita, 180 = para cima) para dentro do cômodo. Encoste pelo fundo: centro a meia
   profundidade da face interna da parede. Vários objetos podem usar o mesmo modelo (ex.: 6 cadeiras iguais = 1
   pasta em `assets/`). Gere de novo (etapa 3) e confira com os modelos na captura:
   `SCENE_ASSETS=<pasta assets> SCENE_PLAN=<planta> npx playwright test scene-from-plan --project=chromium`.
6. **Móveis que abrem e o que tem dentro.** Portas e gavetas são partes que abrem: em `parts`, `openable`
   (`hinge`: `axis [0,1,0]`, `openAmount` −1,9 com a dobradiça à esquerda de quem olha a frente, +1,9 à direita;
   `slide`: `axis [0,0,1]`, `openAmount` em m). Gaveta = parte oca com `container`. Armário com porta = o
   recipiente (da raiz ou de uma parte "fundo" separada, ex.: `Bay_1`) declara `"coveredBy": ["Door"]`, assim os
   jogadores só veem o conteúdo com a porta aberta (o servidor esconde). Itens = assets `"category": "item"` pequenos
   (orçamento 5k triângulos, `root.inspectable` com título e descrição). Na planta, o móvel recebe
   `"contents": [{ "asset": "assets/<item>", "in": "<nó da parte, ou omitido = o próprio móvel>", "at": [x, y, z],
   "rotationDeg": 0, "name": "…", "id": "…" }]` com `at` no referencial do modelo (m; x direita, y altura do chão
   até a base do item, z para a frente do móvel) e, para trancar, `"lock": { "part": "Door", "key": "<id de um
   conteúdo>" }` (a chave pode estar em outro móvel). Confira com tudo aberto (copie a cena com `isOpen: true`).
7. **Nunca peça ao usuário para importar modelo por modelo**: a entrega é a pasta inteira (etapa 4). Antes de
   entregar, confira que todo `"asset"` da planta tem `assets/<id>/asset.json` + `model.glb` válidos e que só há um
   `.scene.json` na raiz da pasta.

## Etapa 6 (opcional) — Personagens, animais e monstros no Blender

Mesmo fluxo da etapa 5 (script `bpy` → GLB → `asset.json` → `pnpm asset validate`), com estas diferenças:

1. **Referência**: se houver imagem (ilustração, foto do próprio jogador desenhando o agente, conceito do monstro),
   leia-a e descreva silhueta, proporções, roupas/cores e detalhes marcantes antes de modelar. Sem imagem, use a
   descrição do usuário. **Não recrie personagens/monstros de obras protegidas** (filmes, jogos, livros, a arte
   oficial do sistema): crie versões originais inspiradas no conceito.
2. **Estilo**: miniatura de mesa — low-poly legível de cima e em isométrica, silhueta forte, 1–4 materiais de cor
   lisa (rosto/olhos podem ter emissão leve para monstros no escuro), sem texturas externas. Pose **estática** e
   expressiva (o mapa não anima esqueleto: nada de rig/animação). Base redonda opcional (disco fino de ~0,02 m) ajuda
   a ver o quadrado ocupado.
3. **Tamanho** (é o que define o tamanho no mapa): a largura/profundidade cabe no espaço do livro —
   `medio`/`pequeno`/`minusculo` até 1,5 m; `grande` até 3 m; `enorme` até 4,5 m; `colossal` até 9 m. Altura real
   (pessoa ≈ 1,7 m, criança ≈ 1,1 m, gato ≈ 0,3 m). Ao importar, o mapa deduz o tamanho pelas dimensões (altura < 0,6 m
   → minúsculo; < 1,2 m → pequeno; largura > 1,5 / 3 / 4,5 m → grande / enorme / colossal); o mestre ajusta no inspetor.
4. Origem no chão, centrada; **frente = +Z** (para onde o personagem olha); um único objeto ou vários com nomes
   ASCII (sem `parts` articuladas, salvo algo como uma tampa de baú que ele carregue).
5. `asset.json`: `"category": "character"` para jogadores e NPCs, `"creature"` para animais e monstros;
   `dimensions` = medidas reais do modelo. Licença `LicenseRef-own` (ou a da referência, se o usuário indicar).
6. **Confira o modelo**: renderize uma imagem de prévia no próprio script (câmera isométrica, fundo neutro,
   `bpy.ops.render.render(write_still=True)` para `"$D/assets/<id>/previa.png"`), leia a imagem e ajuste até
   ficar fiel à referência e legível em tamanho pequeno.
7. **Na planta**: em `characters`/`creatures`, acrescente `"asset": "assets/<id>"` ao token. Ele continua com o
   que a planta decidiu (nome, posição, para onde olha, tamanho do livro, visão, oculto, anotação) e ganha a
   aparência do modelo. Gere de novo e entregue a pasta inteira (etapa 4). O token anda pelas regras, aparece no
   painel "Regras do mapa" e pode ser vinculado a uma ficha no inspetor; **criaturas entram ocultas**.
8. **Modelos avulsos** (sem cenário): entregue uma pasta `vtt/cenarios/<nome>/assets/<id>/…` **sem** `.scene.json`.
   O mestre usa **Importar pasta do cenário** e escolhe essa pasta: todos os modelos vão de uma vez para a
   biblioteca (Assets 3D), sem mexer na cena aberta; depois ele usa "Colocar" em cada um no painel Assets 3D.

## Pisos e paredes com textura (opcional)

Piso e parede continuam peças do editor (regras, cômodo oculto, corte perto da câmera); só o **visual** vira GLB.
1. Na planta, `"surfaces": { "style": "<nome>", "dir": "assets" }`. Gere a cena: o gerador escreve
   `<nome>.surfaces.json` com cada peça (`<style>-piso-LxAxP` / `<style>-parede-LxAxP`, em cm, + cômodo).
2. Para cada `id` da lista, gere `assets/<id>/` no Blender com o tamanho exato (`size`, ordem glTF): base em Y=0,
   centrado; piso = placa de 10 cm (o mapa põe o topo no nível do chão); parede = comprimento em X, espessura em Z.
   Exemplo completo (azulejo sujo, rejunte, ralos, manchas, reboco úmido): `vtt/cenarios/necroterio/hd/blender/superficies.py`
   (fora do git; peça ao dono se precisar).
3. Gere a cena de novo: as peças com modelo trocam de visual ("pisos/paredes com modelo: N de N").
Limite: aberturas novas numa parede "vestida" não funcionam no editor; mude a planta e gere de novo.

## Não faça

- Não commite `vtt/cenarios/`, imagens do usuário nem cenas geradas; não publique nada na internet.
- Não grave direto no banco nem use endpoints de desenvolvimento para substituir cenas: o caminho é o
  "Importar pasta do cenário" (ou "Importar JSON") do editor, feito pelo mestre.
- Não invente regras do jogo nem dados de ficha (PV, Defesa, ataques); criaturas e personagens são só tokens.
- Não copie personagens, monstros ou mapas de obras protegidas; nada de pessoas reais sem o pedido do próprio usuário
  sobre ele mesmo.
