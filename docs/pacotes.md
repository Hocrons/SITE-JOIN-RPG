# Pacotes de tokens, mapas e ilustrações

O mestre importa cada pacote como um `.zip`. Reimportar o mesmo pacote atualizado troca as imagens e os dados sem duplicar (cada entrada é reconhecida pelo `id`).

## Tokens (Mesa → Biblioteca → Importar pacote)

`manifest.json` com uma lista `tokens`. Campos: `id` (o mesmo em todas as variantes do personagem), `nome`, `rotulo` (nome da variante), `variante`, `arquivo`, `faccao` (vira o grupo da biblioteca), `borda` (`agente`, `aliado`, `neutro`, `inimigo` ou `paranormal`), `ficha` (nome da ficha do jogador, para ligar), `altura_m`, `tamanho` (quadrados), `visivel_para_jogadores`, `nota`.

O `id` também liga o token a uma ficha do Bestiário (campo "Token" da ficha).

## Mapas (Mesa → Escolher cena → Importar mapas)

`mapas.json` com uma lista `mapas`. Campos: `id`, `nome`, `local` (vira a região), `andar` (entra antes do nome e define a ordem), `sessao`, `arquivo` (versão dos jogadores), `arquivo_mestre` (versão numerada, só o mestre vê), `visivel_para_jogadores` (falso marca o mapa como reservado), `legenda_mestre` (só o mestre vê).

Sem `mapas.json`, cada imagem vira um mapa e `x_mestre.png` é a versão do mestre de `x.png`.

## Ilustrações (Ilustrações → Importar pacote)

`cenas.json` com uma lista `cenas`. Campos: `id`, `nome` (é o título que os jogadores veem), `local`, `tipo` (`cena` ou `item`), `sessao`, `arquivo`, `visivel_para_jogadores` (falso marca como reservada), `nota` (só o mestre vê).

Sem `cenas.json`, cada imagem vira uma ilustração; arquivos que começam com `item_` viram itens.
