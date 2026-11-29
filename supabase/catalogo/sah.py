"""Conteúdo para jogadores do suplemento Sobrevivendo ao Horror. Dados de regra + resumos com palavras próprias."""

CUSTO = {1: 1, 2: 3, 3: 6, 4: 10}
C, E, O, S = "Combatente", "Especialista", "Ocultista", "Sobrevivente"


def _f(pag):
    return f"Sobrevivendo ao Horror, p. {pag}"


def origem(pag, nome, pericias, poder, resumo):
    return {"tipo": "origem", "nome": nome, "pericias": pericias, "subtipo": f"Poder: {poder}", "resumo": resumo, "fonte": _f(pag)}


def poder_classe(pag, classe, nome, resumo, pre=None):
    return {"tipo": "poder_classe", "nome": nome, "classe": classe, "prerequisitos": pre, "resumo": resumo, "fonte": _f(pag)}


def poder_geral(pag, nome, resumo, pre=None):
    return {"tipo": "poder_geral", "nome": nome, "prerequisitos": pre, "resumo": resumo, "fonte": _f(pag)}


def poder_par(pag, nome, elemento, resumo, afinidade=None, pre=None):
    return {"tipo": "poder_paranormal", "nome": nome, "elemento": elemento, "resumo": resumo, "afinidade": afinidade,
            "prerequisitos": pre, "fonte": _f(pag)}


def trilha(pag, classe, nome_trilha, nex, nome, resumo):
    return {"tipo": "habilidade_trilha", "nome": nome, "classe": classe, "trilha": nome_trilha, "nex": nex, "resumo": resumo, "fonte": _f(pag)}


def hab_classe(pag, classe, nex, nome, resumo):
    return {"tipo": "habilidade_classe", "nome": nome, "classe": classe, "nex": nex, "resumo": resumo, "fonte": _f(pag)}


def ritual(pag, nome, elemento, circulo, execucao, alcance, alvo, duracao, resistencia, resumo, discente=None, verdadeiro=None):
    return {"tipo": "ritual", "nome": nome, "elemento": elemento, "circulo": circulo, "custo_pe": CUSTO[circulo],
            "execucao": execucao, "alcance": alcance, "alvo": alvo, "duracao": duracao, "resistencia": resistencia,
            "resumo": resumo, "discente": discente, "verdadeiro": verdadeiro, "fonte": _f(pag)}


def item(pag, tipo, nome, resumo, categoria=None, espacos=None, elemento=None, subtipo=None, **extra):
    d = {"tipo": tipo, "nome": nome, "resumo": resumo, "categoria": categoria, "espacos": espacos, "elemento": elemento,
         "subtipo": subtipo, "fonte": _f(pag)}
    d.update(extra)
    return d


ORIGENS = [
    origem(7, "Amigo dos Animais", "Adestramento e Percepção", "Companheiro Animal",
           "Entende animais e muda a atitude deles com Adestramento. Tem um animal aliado (+2 numa perícia; bônus de um tipo de aliado em NEX 35% e a habilidade em NEX 70%). Se ele morrer, perde 10 SAN permanentes."),
    origem(8, "Astronauta", "Ciências e Fortitude", "Acostumado ao Extremo",
           "1 PE reduz em 5 um dano de fogo, frio ou mental; cada novo uso na cena custa +1 PE."),
    origem(8, "Chef do Outro Lado", "Ocultismo e Profissão (cozinheiro)", "Fome do Outro Lado",
           "Cozinha partes de criaturas no interlúdio (Profissão DT 15+1d20 oculta): sucesso dá RD 10 contra o elemento da criatura até o fim da próxima cena, falha dá vulnerabilidade. Cada refeição custa 1 SAN permanente."),
    origem(9, "Colegial", "Atualidades e Tecnologia", "Poder da Amizade",
           "Escolhe um melhor amigo: com ele em alcance médio e à vista, +2 em perícias. Se ele morrer, perde 1 PE máximo para cada 5% de NEX até o fim da missão."),
    origem(9, "Cosplayer", "Artes e Vontade", "Não É Fantasia, É Cosplay!",
           "Usa Artes para se disfarçar e recebe +2 em testes ligados ao cosplay que está vestindo."),
    origem(9, "Diplomata", "Atualidades e Diplomacia", "Conexões",
           "+2 em Diplomacia. Contatando um NPC que saiba do assunto, 10 minutos e 2 PE trocam um teste de perícia da cena por Diplomacia."),
    origem(9, "Explorador", "Fortitude e Sobrevivência", "Manual do Sobrevivente",
           "2 PE para +5 contra armadilhas, clima, doença, fome, sede, fumaça, sono, sufocamento ou veneno. Dorme bem em condições precárias."),
    origem(9, "Experimento", "Atletismo e Fortitude", "Mutação",
           "Resistência a dano 2 e +2 numa perícia de For, Agi ou Vig, mas –1d20 em Diplomacia."),
    origem(10, "Fanático por Criaturas", "Investigação e Ocultismo", "Conhecimento Oculto",
           "Identifica criaturas por imagens, rastros ou pistas; ao identificar uma, +2 em testes contra ela até o fim da missão."),
    origem(10, "Fotógrafo", "Artes e Percepção", "Através da Lente",
           "2 PE para +5 em Investigação ou Percepção olhando por uma câmera ou analisando fotos (andando à metade do deslocamento)."),
    origem(10, "Inventor Paranormal", "Profissão (engenheiro) e Vontade", "Invenção Paranormal",
           "Invento que reproduz um ritual de 1º círculo sem custo de PE: Profissão DT 15 (+5 por uso na missão) ou enguiça; o conserto no interlúdio zera a DT."),
    origem(11, "Jovem Místico", "Ocultismo e Religião", "A Culpa é das Estrelas",
           "Escolhe um número da sorte; no início da cena, 1 PE e 1d6: se tirar um número da sorte, +2 em perícias na cena. Cada falha soma mais um número da sorte."),
    origem(11, "Legista do Turno da Noite", "Ciências e Medicina", "Luto Habitual",
           "Metade do dano mental de cenas ligadas à rotina de legista; 2 PE para +5 em Medicina para primeiros socorros ou necropsia."),
    origem(12, "Mateiro", "Percepção e Sobrevivência", "Mapa Celeste",
           "Vendo o céu, sabe os pontos cardeais e não se perde onde já esteve; 2 PE para rolar Sobrevivência de novo. Dorme bem em condições precárias."),
    origem(12, "Mergulhador", "Atletismo e Fortitude", "Fôlego de Nadador",
           "+5 PV, prende a respiração pelo dobro do Vigor em rodadas e nada no deslocamento normal."),
    origem(13, "Motorista", "Pilotagem e Reflexos", "Mãos no Volante",
           "Sem penalidade para atacar de veículo em movimento; pilotando, 2 PE para +5 em Pilotagem ou resistência."),
    origem(13, "Nerd Entusiasta", "Ciências e Tecnologia", "O Inteligentão",
           "A ação de interlúdio ler dá +2d6 em vez de +1d6."),
    origem(13, "Psicólogo", "Intuição e Profissão (psicólogo)", "Terapia",
           "Usa Profissão (psicólogo) como Diplomacia; uma vez por rodada, 2 PE para trocar um teste de resistência falho contra dano mental (seu ou de aliado perto) por um teste de Profissão."),
    origem(13, "Profetizado", "Vontade e mais uma ligada à premonição", "Luta ou Fuga",
           "Sabe como vai morrer. +2 em Vontade e, quando surge algo ligado à premonição, +2 PE temporários até o fim da cena."),
    origem(13, "Repórter Investigativo", "Atualidades e Investigação", "Encontrar a Verdade",
           "Usa Investigação no lugar de Diplomacia para persuadir; 2 PE para +5 em Investigação."),
]

PODERES_CLASSE = [
    poder_classe(14, C, "Apego Angustiado", "Não fica inconsciente por estar morrendo, mas perde 2 SAN em cada rodada que terminar assim."),
    poder_classe(14, C, "Caminho para Forca", "Na ação sacrifício (perseguição), 1 PE para dar +2d20 aos outros; em chamar atenção (furtividade), 1 PE para –2 na visibilidade dos aliados."),
    poder_classe(14, C, "Ciente das Cicatrizes", "Usa Luta ou Pontaria para achar pistas sobre armas ou ferimentos.", "Treinado em Luta ou Pontaria"),
    poder_classe(14, C, "Correria Desesperada", "+3m de deslocamento e +1d20 em perícias para fugir numa perseguição."),
    poder_classe(14, C, "Engolir o Choro", "Sem penalidades de condições em perícias para fugir e em Furtividade."),
    poder_classe(14, C, "Instinto de Fuga", "+2 em todas as perícias durante uma cena de perseguição.", "Treinado em Intuição"),
    poder_classe(14, C, "Mochileiro", "+5 espaços de carga e uma vestimenta a mais.", "Vig 2"),
    poder_classe(15, C, "Paranoia Defensiva", "Uma vez por cena, uma rodada e 3 PE: você e cada aliado escolhem +5 na Defesa contra o próximo ataque ou +5 num teste da cena."),
    poder_classe(15, C, "Sacrificar os Joelhos", "Uma vez por perseguição, 2 PE para passar automaticamente no esforço extra.", "Treinado em Atletismo"),
    poder_classe(15, C, "Sem Tempo, Irmão", "Uma vez por investigação, passa automaticamente ao facilitar investigação, mas gera uma rolagem extra de eventos."),
    poder_classe(15, C, "Valentão", "Usa Força no lugar de Presença em Intimidação; uma vez por cena, 1 PE para assustar como ação livre."),
]

TRILHAS = [
    trilha(15, C, "Agente Secreto", 10, "Carteirada", "Treinado em Diplomacia ou Enganação (ou +2). Recebe documentos a cada missão que dão acesso a locais restritos, porte de armas e jurisdição."),
    trilha(16, C, "Agente Secreto", 40, "O Sorriso", "+2 em Diplomacia e Enganação; 2 PE para repetir uma falha nelas. Uma vez por cena, Diplomacia para acalmar a si mesmo."),
    trilha(16, C, "Agente Secreto", 65, "Método Investigativo", "A urgência das investigações sobe 1 rodada; 2 PE (+2 por uso extra) transformam um evento de investigação em \"sem evento\"."),
    trilha(16, C, "Agente Secreto", 99, "Multifacetado", "Uma vez por cena, 5 SAN: ganha até o fim da cena as habilidades até NEX 65% de outra trilha de combatente ou especialista."),
    trilha(16, C, "Caçador", 10, "Rastrear o Paranormal", "Treinado em Sobrevivência (ou +2); usa Sobrevivência para identificar criaturas e para achar rastros e pistas paranormais."),
    trilha(16, C, "Caçador", 40, "Estudar Fraquezas", "Interlúdio com uma pista do ser: descobre uma informação útil e ganha +1 em perícias contra ele por pista, até o fim da missão."),
]
TRILHAS += [
    trilha(17, C, "Caçador", 65, "Atacar das Sombras", "Sem –1d20 em Furtividade por andar no deslocamento normal; atacar com arma silenciosa só dá –1d20; começa furtividades com visibilidade 1 abaixo."),
    trilha(17, C, "Caçador", 99, "Estudar a Presa", "Ao estudar fraquezas, faz do tipo do ser sua presa: +1d20 em perícias, +1 na margem e no multiplicador de crítico e RD 5 contra ele (uma presa por vez)."),
    trilha(17, C, "Monstruoso", 10, "Ser Amaldiçoado", "Treinado em Ocultismo (ou +2). Escolhe Sangue, Morte, Conhecimento ou Energia e faz uma etapa ritualística por dia para receber resistências e um bônus do elemento (com –1d20 em duas perícias); sem ela, passa fome e sede. Usa a progressão de NEX (p. 98)."),
    trilha(18, C, "Monstruoso", 40, "Ser Macabro", "Resistência do elemento sobe para 10 e a penalidade para –2d20. Ganha efeitos extras: Sangue cura com PE, Morte aguenta 4 turnos morrendo, Conhecimento dá +1 Int, Energia soma dano de Energia com PE. Pode usar outro atributo para calcular PE."),
    trilha(19, C, "Monstruoso", 65, "Ser Assustador", "Resistência sobe para 15 e Presença cai 1. Sangue ganha mordida e ignora 50% dos críticos; Morte pode sair do morrendo com Vigor DT 15; Conhecimento troca perícias por dados de bônus; Energia drena PE de fontes elétricas."),
    trilha(20, C, "Monstruoso", 99, "Ser Aterrorizante", "Os efeitos ficam permanentes, resistência 20 e você conta como criatura paranormal. Ganha a forma final do elemento (Forma Monstruosa, imortalidade da Morte, ritual de Conhecimento de 4º círculo ou corpo de Energia). Em NEX 75% fica perturbado e perde o apoio da Ordem."),
]

PODERES_CLASSE += [
    poder_classe(22, E, "Esconderijo Desesperado", "Sem –1d20 em Furtividade por andar normal; ao se esconder com sucesso, a visibilidade cai 2."),
    poder_classe(22, E, "Especialista Diletante", "Aprende um poder de outra classe (não de trilha nem paranormal) cujos pré-requisitos cumpra.", "NEX 30%"),
    poder_classe(22, E, "Flashback", "Recebe o poder de uma origem que não é a sua."),
    poder_classe(22, E, "Leitura Fria", "Uma vez por interlúdio, observando um NPC, faz três perguntas pessoais sobre ele; cada uma sem resposta dá 2 PE temporários.", "Treinado em Intuição"),
    poder_classe(22, E, "Mãos Firmes", "2 PE para +1d20 em Furtividade ao se esconder ou mexer num objeto em silêncio.", "Treinado em Furtividade"),
    poder_classe(22, E, "Acolher o Terror", "Pode se entregar ao medo uma vez a mais por sessão."),
    poder_classe(22, E, "Contatos Oportunos", "Ação de interlúdio: aciona contatos e recebe um aliado à escolha até o fim da missão (um por vez).", "Treinado em Crime"),
    poder_classe(22, E, "Disfarce Sutil", "1 PE: disfarça-se com Enganação como ação completa e sem kit (com kit, +5).", "Pre 2, treinado em Enganação"),
    poder_classe(23, E, "Plano de Fuga", "Usa Intelecto para criar obstáculos numa perseguição; uma vez por cena, 2 PE para ter sucesso sem teste."),
    poder_classe(23, E, "Remoer Memórias", "Uma vez por cena, 2 PE: troca um teste de perícia de Int ou Pre por um teste de Intelecto DT 15.", "Int 1"),
    poder_classe(23, E, "Resistir à Pressão", "Uma vez por investigação, 5 PE: a urgência sobe 1 rodada e todos ganham +2 em perícias nela.", "Treinado em Investigação"),
]

TRILHAS += [
    trilha(23, E, "Bibliotecário", 10, "Conhecimento Prático", "2 PE: usa Intelecto como atributo de qualquer perícia (menos Luta e Pontaria)."),
    trilha(23, E, "Bibliotecário", 40, "Leitor Contumaz", "O bônus de ler vira 1d8 e vale para qualquer perícia; 2 PE para +1 dado ao usá-lo."),
    trilha(23, E, "Bibliotecário", 65, "Rato de Biblioteca", "Num lugar cheio de livros, minutos (ou 1 rodada de investigação) dão o efeito de ler ou revisar caso, uma vez por cena."),
    trilha(23, E, "Bibliotecário", 99, "A Força do Saber", "+1 Int, soma Int no total de PE e troca o atributo de uma perícia para Intelecto."),
    trilha(24, E, "Perseverante", 10, "Soluções Improvisadas", "2 PE: rola de novo um dos dados de um teste e fica com o melhor."),
    trilha(24, E, "Perseverante", 40, "Fuga Obstinada", "+1d20 para fugir de inimigos; como presa numa perseguição, aguenta 4 falhas."),
    trilha(24, E, "Perseverante", 65, "Determinação Inquestionável", "Uma vez por cena, padrão e 5 PE: remove uma condição de medo, mental ou de paralisia."),
    trilha(24, E, "Perseverante", 99, "Só Mais um Passo...", "Uma vez por rodada, 5 PE para ficar com 1 PV em vez de cair a 0 (não vale contra dano massivo)."),
]
TRILHAS += [
    trilha(25, E, "Muambeiro", 10, "Mascate", "Treinado em Profissão (armeiro, engenheiro ou químico), +5 de carga e itens improvisados com DT –10."),
    trilha(25, E, "Muambeiro", 40, "Fabricação Própria", "Fabrica itens mundanos na metade do tempo (dois consumíveis por ação de manutenção)."),
    trilha(25, E, "Muambeiro", 65, "Laboratório de Campo", "Mais uma Profissão (ou +5) e pode fabricar e consertar itens paranormais em campo."),
    trilha(25, E, "Muambeiro", 99, "Achado Conveniente", "Completa e 5 PE: \"produz\" um item de até categoria III (não paranormal) que funciona até o fim da cena."),
]

PODERES_CLASSE += [
    poder_classe(26, O, "Minha Dor me Impulsiona", "Com 5+ de dano nos PV, 1 PE para +1d6 em Acrobacia, Atletismo ou Furtividade.", "Vig 2"),
    poder_classe(26, O, "Nos Olhos do Monstro", "Uma rodada e 3 PE encarando uma criatura: +5 em testes contra ela (menos ataques) até o fim da cena."),
    poder_classe(26, O, "Olhar Sinistro", "Usa Presença em Ocultismo e pode usar Ocultismo para coagir.", "Pre 1"),
    poder_classe(26, O, "Sentido Premonitório", "3 PE (+1 por rodada): vê uma rodada à frente em investigações, perseguições e furtividade (não em combate)."),
    poder_classe(26, O, "Sincronia Paranormal", "Padrão e 2 PE (+1 por rodada): a cada rodada distribui dados de bônus iguais à sua Presença entre aliados que sobreviveram ao paranormal com você, para perícias de Int ou Pre.", "Pre 2"),
    poder_classe(26, O, "Deixe os Sussurros Guiarem", "Uma vez por cena, uma rodada e 2 PE: +2 em perícias de investigação, mas cada falha custa 1 SAN."),
    poder_classe(26, O, "Domínio Esotérico", "Combina dois catalisadores ritualísticos diferentes num mesmo ritual.", "Int 3"),
    poder_classe(26, O, "Estalos Macabros", "1 PE: usa Ocultismo para distrair ou fintar (+5 contra pessoas ou animais)."),
    poder_classe(27, O, "Traçado Conjuratório", "Completa e 1 PE: símbolo de 1,5m no chão; dentro dele, +2 em Ocultismo e resistências e +2 na DT dos seus rituais, até o fim da cena."),
]

TRILHAS += [
    trilha(27, O, "Exorcista", 10, "Revelação do Mal", "Treinado em Religião (ou +2); usa Religião para achar seres, rastros e pistas paranormais e no lugar de Ocultismo."),
    trilha(27, O, "Exorcista", 40, "Poder da Fé", "Veterano em Religião (ou +1d20); 2 PE para repetir um teste de resistência falho usando Religião."),
    trilha(27, O, "Exorcista", 65, "Parareligiosidade", "+2 PE ao conjurar: o ritual ganha o efeito de um catalisador ritualístico à escolha."),
    trilha(28, O, "Exorcista", 99, "Chagas da Resistência", "Quando a SAN chega a 0, pode gastar 10 PV para ficar com SAN 1."),
    trilha(28, O, "Possuído", 10, "Poder Não Desejado", "Novos poderes de ocultista viram Transcender. Tem pontos de possessão (3 + 2 por Transcender); cada PP recupera 10 PV ou 2 PE (limite por turno = Presença); recupera 1 PP ao dormir."),
    trilha(28, O, "Possuído", 40, "As Sombras Dentro de Mim", "Recupera 2 PP ao dormir; 2 PE: +1d20 em Acrobacia, Atletismo e Furtividade por uma rodada e menos visibilidade em furtividade."),
    trilha(28, O, "Possuído", 65, "Ele Me Ensina", "Escolhe entre Transcender ou o primeiro poder de outra trilha de ocultista."),
]
TRILHAS += [
    trilha(28, O, "Possuído", 99, "Tornamo-nos Um", "Ganha um presente pelo elemento de afinidade (6 PE): Sangue cura 50 PV e turbina perícias físicas; Morte dá um turno extra; Conhecimento dá um poder qualquer na cena (custa Vontade e SAN); Energia teleporta em alcance médio."),
    trilha(29, O, "Parapsicólogo", 10, "Terapia (Parapsicólogo)", "Exige treino em Profissão (psicólogo). Usa-a como Diplomacia; uma vez por rodada, 2 PE para trocar uma resistência falha contra dano mental (sua ou de aliado perto) por um teste de Profissão."),
    trilha(29, O, "Parapsicólogo", 40, "Palavras-chave", "Ao acalmar alguém com sucesso, cada PE gasto (até o seu limite) devolve 1 SAN à pessoa."),
    trilha(29, O, "Parapsicólogo", 65, "Reprogramação Mental", "Interlúdio e 5 PE: uma pessoa voluntária ganha um poder geral, de classe ou de primeira trilha até o próximo interlúdio."),
    trilha(29, O, "Parapsicólogo", 99, "A Sanidade Está Lá Fora", "Movimento e 5 PE: remove todas as condições de medo e mentais de alguém adjacente (ou de você)."),
]

CLASSE_SOBREVIVENTE = [
    {"tipo": "classe", "nome": "Sobrevivente", "classe": S, "fonte": _f(30),
     "resumo": "Pessoa comum diante do horror (mais fraca que as outras classes, de propósito). PV 8+Vig (+2 por estágio), PE 2+Pre (+1), SAN 8 (+2); 1+Int perícias; armas simples. Sobe por estágios (1 a 5) e o limite de PE é sempre 1. Pode virar combatente, especialista ou ocultista com treinamento da Ordem."},
    hab_classe(31, S, None, "Empenho", "Estágio 1: 1 PE para +2 num teste de perícia."),
    hab_classe(31, S, None, "Trilha de Sobrevivente", "Estágios 2 e 4: escolhe Durão, Esperto ou Esotérico e recebe o 1º e depois o 2º poder."),
    hab_classe(31, S, None, "Aumento de Atributo (Sobrevivente)", "Estágio 3: +1 num atributo (máximo 3)."),
    hab_classe(31, S, None, "Cicatrizado", "Estágio 5: –1d20 em resistências contra um perigo que te traumatizou; uma vez por sessão, sacrifica 1 PV permanente para ignorar dano mental ou gasto de PE, ou 1 PE permanente para reduzir dano físico à metade."),
    trilha(31, S, "Durão", None, "Durão", "Estágio 2: +4 PV (e +2 PV no 3º estágio)."),
    trilha(31, S, "Durão", None, "Pancada Forte", "Estágio 4: 1 PE para +1d20 num ataque."),
    trilha(32, S, "Esperto", None, "Esperto", "Estágio 2: treinado em mais uma perícia."),
    trilha(32, S, "Esperto", None, "Entendido", "Estágio 4: em duas perícias treinadas (exceto Luta e Pontaria), 1 PE para +1d4."),
    trilha(32, S, "Esotérico", None, "Esotérico", "Estágio 2: padrão e 1 PE para sentir energias paranormais em alcance curto."),
    trilha(32, S, "Esotérico", None, "Iniciado", "Estágio 4: aprende um ritual de 1º círculo."),
]

GT = "Treinado na perícia (ou +2 se já for). "
PODERES_GERAIS = [
    poder_geral(33, "Acrobático", GT + "Acrobacia; terreno difícil não reduz seu deslocamento nem impede investidas.", "Agi 2"),
    poder_geral(33, "Ás do Volante", GT + "Pilotagem; uma vez por rodada, Pilotagem contra o ataque para o veículo evitar o dano.", "Agi 2"),
    poder_geral(33, "Atlético", GT + "Atletismo; +3m de deslocamento.", "For 2"),
    poder_geral(33, "Atraente", "+5 em Artes, Diplomacia, Enganação e Intimidação com quem se sente atraído por você.", "Pre 2"),
    poder_geral(33, "Dedos Ágeis", GT + "Crime; arromba com ação padrão, furta com ação livre (uma vez por rodada) e sabota com ação completa.", "Agi 2"),
    poder_geral(33, "Detector de Mentiras", GT + "Intuição; outros sofrem –10 em Enganação para mentir para você.", "Pre 2"),
    poder_geral(33, "Especialista em Emergências", GT + "Medicina; aplica cicatrizantes e medicamentos com movimento e saca um deles como ação livre.", "Int 2"),
    poder_geral(33, "Estigmado", "Pode converter dano mental de medo em perda de PV."),
    poder_geral(33, "Foco em Perícia", "Escolhe uma perícia (menos Luta e Pontaria) e rola +1d20 nela. Pode pegar de novo para outra.", "Treinado na perícia"),
    poder_geral(33, "Inventário Organizado", "Soma Intelecto na carga; itens de 0,5 espaço ocupam 0,25.", "Int 2"),
    poder_geral(34, "Informado", GT + "Atualidades; usa-a no lugar de outras perícias para informações (com aval do mestre).", "Int 2"),
    poder_geral(34, "Interrogador", GT + "Intimidação; coage com ação padrão (uma vez por cena por pessoa).", "For 2"),
    poder_geral(34, "Mentiroso Nato", GT + "Enganação; mentiras muito implausíveis só dão –1d20.", "Pre 2"),
    poder_geral(34, "Observador", GT + "Investigação; soma Intelecto em Intuição.", "Int 2"),
    poder_geral(34, "Pai de Pet", GT + "Adestramento; tem um pet aliado que dá +2 em duas perícias (menos Luta e Pontaria).", "Pre 2"),
    poder_geral(35, "Palavras de Devoção", GT + "Religião; uma vez por cena, completa e 3 PE: oração dá resistência a dano mental 5 a até o dobro da sua Presença em pessoas.", "Pre 2"),
    poder_geral(35, "Parceiro", "Tem um parceiro aliado de um tipo à escolha; se o perder, uma folga da Ordem traz outro.", "Treinado em Diplomacia, NEX 30%"),
    poder_geral(35, "Pensamento Tático", GT + "Tática; ao analisar terreno com sucesso, você e aliados ganham uma ação de movimento na 1ª rodada do próximo combate ali.", "Int 2"),
    poder_geral(35, "Personalidade Esotérica", "+3 PE e treinado em Ocultismo (ou +2).", "Int 2"),
    poder_geral(35, "Persuasivo", GT + "Diplomacia; a penalidade por pedir coisas custosas ou perigosas cai 5.", "Pre 2"),
    poder_geral(35, "Pesquisador Científico", GT + "Ciências; usa-a para identificar criaturas e animais.", "Int 2"),
    poder_geral(35, "Proativo", GT + "Iniciativa; um 19 ou 20 na Iniciativa dá uma ação padrão extra no primeiro turno.", "Agi 2"),
    poder_geral(35, "Provisões de Emergência", "Uma vez por missão, ação de interlúdio: recupera um esconderijo com equipamento igual à sua patente."),
    poder_geral(35, "Racionalidade Inflexível", "Usa Intelecto no lugar de Presença em Vontade e para calcular PE.", "Int 3"),
    poder_geral(36, "Rato de Computador", GT + "Tecnologia; hackear, localizar arquivo ou operar dispositivo com ação completa; uma vez por investigação, procura pistas no computador sem gastar rodada.", "Int 2"),
    poder_geral(36, "Resposta Rápida", GT + "Reflexos; 2 PE para refazer com Reflexos uma Percepção falha contra ficar desprevenido.", "Agi 2"),
    poder_geral(36, "Talentoso", GT + "Artes; ao impressionar, +1 no bônus a cada 5 pontos acima da DT.", "Pre 2"),
    poder_geral(36, "Teimosia Obstinada", GT + "Vontade; 2 PE para +5 contra condições mentais ou mudança de atitude.", "Pre 2"),
    poder_geral(36, "Tenacidade", GT + "Fortitude; morrendo mas consciente, Fortitude DT 20 (+10 por tentativa) como ação livre encerra o morrendo.", "Vig 2"),
    poder_geral(36, "Sentidos Aguçados", GT + "Percepção; não fica desprevenido contra quem não vê e rola de novo a chance de falha por camuflagem.", "Pre 2"),
    poder_geral(36, "Sobrevivencialista", GT + "Sobrevivência; +2 contra clima e terreno difícil natural não te atrasa.", "Int 2"),
    poder_geral(36, "Sorrateiro", GT + "Furtividade; sem penalidade por andar normal furtivo ou seguir alguém sem esconderijos.", "Agi 2"),
    poder_geral(36, "Vitalidade Reforçada", "+1 PV a cada 5% de NEX e +2 em Fortitude.", "Vig 2"),
    poder_geral(36, "Vontade Inabalável", "+1 PE a cada 10% de NEX e +2 em Vontade.", "Pre 2"),
]


def arma(pag, nome, cat, dano, critico, alcance, tipo_dano, espacos, subtipo, resumo):
    m = critico.split("/")
    margem = int(m[0]) if m[0].isdigit() else 20
    mult = int(m[-1][1:]) if m[-1].startswith("x") else 2
    return {"tipo": "arma", "nome": nome, "categoria": cat, "dano": dano, "critico": critico, "margem": margem, "multiplicador": mult,
            "alcance": alcance, "tipo_dano": tipo_dano, "espacos": espacos, "subtipo": subtipo, "resumo": resumo, "fonte": _f(pag)}


ARMAS = [
    arma(37, "Pregador Pneumático", "0", "1d4", "x4", "Curto", "perfuração", 1, "Simples, Armas de Disparo – Uma Mão", "Ferramenta que dispara pregos; conta como arma de fogo para poderes. Dura a missão inteira."),
    arma(37, "Estilingue", "0", "1d4", "x2", "Curto", "impacto", 1, "Simples, Armas de Disparo – Duas Mãos", "Soma Força no dano; bolinhas reaproveitáveis. Arremessa granadas em alcance longo."),
    arma(37, "Revólver Compacto", "I", "2d4", "19/x3", "Curto", "perfuração", 1, "Simples, Armas de Fogo – Leves", "Fácil de esconder: treinado em Crime, não ocupa espaço. Cabe 5 balas."),
    arma(37, "Baioneta", "0", "1d4", "19", None, "perfuração", 1, "Táticas, Corpo a Corpo – Leves", "Movimento para fixar numa arma de fogo de duas mãos: vira arma ágil de 1d6 (–1d20 para atirar com ela)."),
    arma(37, "Faca Tática", "I", "1d6", "19", "Curto", "corte", 1, "Táticas, Corpo a Corpo – Leves", "Ágil e arremessável; +2 ao contra-atacar; num bloqueio, 2 PE e sacrificar a faca dão +20 de RD."),
    arma(37, "Gancho de Carne", "0", "1d4", "x4", None, "perfuração", 1, "Táticas, Corpo a Corpo – Leves", "Com corda ou corrente alcança 4,5m e ocupa 2 espaços."),
    arma(37, "Bastão Policial", "I", "1d6", "x2", "Curto", "impacto", 1, "Táticas, Corpo a Corpo – Uma Mão", "Arma ágil; ao se esquivar com ele, +1 extra na Defesa."),
    arma(37, "Picareta", "0", "1d6", "x4", None, "perfuração", 1, "Táticas, Corpo a Corpo – Uma Mão", "Ferramenta de mineração usada como arma."),
    arma(37, "Shuriken", "I", "1d4", "x2", "Curto", "perfuração", 0.5, "Táticas, Armas de Arremesso", "Veterano em Pontaria: uma vez por rodada, 1 PE para outro ataque de shuriken no mesmo alvo. Um pacote dura duas cenas."),
    arma(37, "Pistola Pesada", "I", "2d8", "18", "Curto", "balístico", 1, "Táticas, Armas de Fogo – Uma Mão", "–1d20 para atacar com uma mão (some com as duas). Cabe 10 balas."),
    arma(37, "Espingarda de Cano Duplo", "II", "4d6", "x3", "Curto", "balístico", 2, "Táticas, Armas de Fogo – Duas Mãos", "Recarrega com movimento após os dois tiros; disparar os dois canos juntos dá 6d6 com –1d20 no ataque."),
]

EQUIP = [
    item(38, "modificacao", "Carregador Rápido", "Para armas de fogo, bestas e balestras (regra de contagem de munição): recarga como ação livre uma vez por rodada; bestas recarregam 5 vezes com uma mão.", subtipo="Armas"),
    item(39, "item", "Amuleto Sagrado", "Vestido: +2 em Religião e Vontade.", "0", 1, subtipo="Acessório"),
    item(39, "item", "Celular", "Fotos, gravação e internet: +2 em perícias para buscar informações; lanterna fraca (cone de 4,5m).", "0", 1, subtipo="Acessório"),
    item(39, "item", "Chave de Fenda Universal", "+2 em perícias para criar ou consertar objetos.", "0", 1, subtipo="Acessório"),
    item(39, "item", "Chaves", "Barulho para distrair: +2 em Furtividade na mesma rodada.", "0", 1, subtipo="Acessório"),
    item(39, "item", "Documentos Falsos", "+2 em Diplomacia, Enganação e Intimidação para se passar pela pessoa dos documentos.", "I", 1, subtipo="Acessório"),
    item(39, "item", "Manual Operacional", "Uma ação de interlúdio lendo: age como treinado na perícia até o próximo interlúdio (o aprimorado dá +5).", "I", 1, subtipo="Acessório"),
    item(39, "item", "Notebook", "+2 em perícias para buscar informações com internet; relaxar com ele recupera +1 SAN; tela ilumina cone de 4,5m.", "0", 2, subtipo="Acessório"),
    item(39, "modificacao", "Bateria Potente", "Dobra bateria e alcance de luz de lanternas, celulares e notebooks; num taser, dobra os usos, dano 1d8 e DT +5.", subtipo="Acessórios"),
]
EQUIP += [
    item(41, "item", "Dinamite", "Padrão: acende e arremessa em alcance médio; raio de 6m, 4d6 impacto + 4d6 fogo e em chamas (Reflexos reduz e evita).", "I", 1, subtipo="Explosivo"),
    item(41, "item", "Explosivo Plástico", "Duas rodadas para armar; detonador remoto: 16d6 impacto em raio de 3m (Reflexos reduz). Especialista causa dobro em estruturas.", "I", 1, subtipo="Explosivo"),
    item(41, "item", "Galão Vermelho", "Explode com fogo ou tiro: 12d6 de fogo em raio de 6m e em chamas (Reflexos DT 25 reduz); a área segue queimando.", "0", 2, subtipo="Explosivo"),
    item(41, "item", "Granada de Gás Sonífero", "Fumaça de 6m por 2 rodadas: quem começa o turno nela desmaia (ou fica exausto em combate); Fortitude reduz para fatigado.", "I", 1, subtipo="Explosivo"),
    item(41, "item", "Granada de PEM", "Desliga eletrônicos em 18m até o fim da cena; criaturas de Energia sofrem 6d6 e ficam atordoadas.", "I", 1, subtipo="Explosivo"),
    item(42, "item", "Alarme de Movimento", "Completa para instalar: avisa (em silêncio ou com sirene) movimentos num cone de 30m.", "0", 1, subtipo="Operacional"),
    item(42, "item", "Alimento Energético", "Padrão para consumir: recupera 1d4 PE.", "II", 1, subtipo="Operacional"),
    item(42, "item", "Aplicador de Medicamentos", "Preso ao braço: aplica cicatrizante ou remédio com movimento; guarda três doses.", "I", 1, subtipo="Operacional"),
    item(42, "item", "Braçadeira Reforçada", "+2 na RD de bloqueios.", "I", 1, subtipo="Operacional"),
    item(42, "item", "Cão Adestrado", "Aliado (exige Adestramento): +2 em Investigação e Percepção; 1 PE para +2 na Defesa por 1 rodada.", "I", None, subtipo="Operacional"),
    item(42, "item", "Coldre Saque Rápido", "Uma vez por rodada, saca ou guarda uma arma de fogo leve como ação livre.", "I", 1, subtipo="Operacional"),
    item(42, "item", "Equipamento de Escuta", "Receptor (90m) e três transmissores (ouvem 9m); instalar pede Crime DT 20.", "I", 1, subtipo="Operacional"),
    item(42, "item", "Estrepes", "Padrão cobre 1,5m: quem pisa sofre 1d4 e fica lento por um dia; numa perseguição, perseguidor sofre –1d20 (Reflexos evita).", "0", 1, subtipo="Operacional"),
    item(43, "item", "Faixa de Pregos", "Como estrepes numa linha de 9m; fura pneus e corta o deslocamento de veículos pela metade.", "I", 2, subtipo="Operacional"),
    item(43, "item", "Isqueiro", "Movimento: pequena chama que incendeia e ilumina 3m.", "0", 0.5, subtipo="Operacional"),
    item(43, "item", "Antibiótico", "+5 no próximo teste de Fortitude contra doença no dia.", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Antídoto", "+5 no próximo teste contra veneno no dia (o específico remove o veneno).", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Antiemético", "Remove enjoado e dá +5 para evitá-lo até o fim da cena.", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Antihistamínico", "+5 no próximo teste contra alergia no dia.", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Anti-inflamatório", "1d8+2 PV temporários.", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Antitérmico", "Novo teste contra uma condição mental (uma vez por cena).", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Broncodilatador", "+5 para evitar asfixiado ou fatigado até o fim do dia.", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Coagulante", "+5 para estabilizar sangrando no dia e +5 em Medicina para tirar alguém do morrendo.", "I", 0.5, subtipo="Medicamento"),
    item(43, "item", "Óculos Escuros", "Quem os veste não fica ofuscado.", "0", 1, subtipo="Operacional"),
    item(43, "item", "Óculos de Visão Noturna", "Visão no escuro, mas –1d20 contra ofuscar e efeitos de luz.", "I", 1, subtipo="Operacional"),
    item(43, "item", "Pá", "+5 em Força para cavar e mover entulho; serve de bastão.", "0", 2, subtipo="Operacional"),
    item(43, "item", "Paraquedas", "Anula dano de queda (sem treino veterano adequado, Reflexos DT 20 ou só reduz à metade).", "I", 2, subtipo="Operacional"),
    item(44, "item", "Traje de Mergulho", "Vestimenta com 1h de oxigênio: +5 contra efeitos ambientais e resistência química 5.", "I", 2, subtipo="Operacional"),
    item(44, "item", "Traje Espacial", "Vestimenta com 8h de oxigênio: +10 contra efeitos ambientais e resistência química 20.", "II", 5, subtipo="Operacional"),
    item(44, "item", "Catalisador Ampliador", "Consumível: aumenta o alcance do ritual em um passo ou dobra a área. Um catalisador por ritual.", "I", 0.5, subtipo="Paranormal"),
    item(44, "item", "Catalisador Perturbador", "Consumível: +2 na DT do ritual.", "I", 0.5, subtipo="Paranormal"),
    item(44, "item", "Catalisador Potencializador", "Consumível: +1 dado de dano do mesmo tipo no ritual.", "I", 0.5, subtipo="Paranormal"),
    item(44, "item", "Catalisador Prolongador", "Consumível: dobra a duração do ritual (não instantâneos nem sustentados).", "I", 0.5, subtipo="Paranormal"),
    item(44, "item", "Ligação Direta Infernal", "Completa: liga qualquer veículo; ele ganha RD 20 e imunidade a Sangue e você +5 em Pilotagem, mas as falhas viram desastres maiores.", "II", 1, subtipo="Paranormal"),
]
EQUIP += [
    item(44, "item", "Medidor de Condição Vertebral", "Vestimenta presa à coluna (completa, atordoa 1 rodada): +2 em Fortitude, mostra a saúde do usuário em cores e dá +5 em Medicina para tratá-lo.", "II", 1, subtipo="Paranormal"),
    item(45, "item", "Pé de Morto", "Botas de pele amaldiçoada: +5 em Furtividade; só se mover chamativamente aumenta a visibilidade em +1.", "II", 1, subtipo="Paranormal"),
    item(45, "item", "Pen Drive Selado", "Imune a rituais e efeitos de Energia; serve para invadir aparelhos sem ser contaminado.", "II", 0.5, subtipo="Paranormal"),
    item(45, "item", "Valete da Salvação", "Padrão: a carta voa até a melhor rota de fuga em alcance médio e some; numa perseguição, dá sucesso em cortar caminho.", "I", 0.5, subtipo="Paranormal"),
    item(45, "modificacao", "Lente de Revelação", "Câmera de aura vê seres invisíveis e incorpóreos; padrão e 1 PE para fotografar uma criatura e tirar sua camuflagem e invisibilidade até o fim da cena (Vontade evita).", subtipo="Câmera de aura"),
]

PODERES_PAR = [
    poder_par(46, "Espreitar da Besta", "Sangue", "+5 em Furtividade; como caçador numa perseguição usa Furtividade; em furtividade, ações discretas sem –1d20.", "O bônus vira +10."),
    poder_par(46, "Instintos Sanguinários", "Sangue", "Visão no escuro e faro.", "Não pode ser flanqueado, não fica desprevenido e +5 contra armadilhas."),
    poder_par(46, "Antecipar Vitalidade", "Morte", "Acumula cargas (até seu Vigor) para +1d20 em testes; cada carga faz o próximo dormir não curar PV.", "Limite +2 cargas, mas perde 2 por noite."),
    poder_par(46, "Aura de Pavor", "Morte", "Movimento e 2 PE: uma pessoa ou animal em alcance médio fica apavorado (Vontade reduz para abalado), uma vez por dia por alvo.", "DT +5 e afeta quantos alvos quiser."),
    poder_par(46, "Absorver Conhecimento", "Conhecimento", "Completa e 1 PE segurando um texto: faz uma pergunta e obtém a resposta, se estiver lá; ao ler no interlúdio, o dado sobe um passo.", "Rituais de Conhecimento num alvo que você toca custam –1 PE."),
    poder_par(46, "Apatia Herege", "Conhecimento", "2 PE para rolar de novo um teste contra condição de medo (fica com o segundo).", "Pode usar depois de saber o resultado e fica com o melhor.", "Conhecimento 1"),
    poder_par(47, "Conexão Empática", "Energia", "Completa e 2 PE tocando um aparelho ligado: conversa com ele até o fim da cena (persuadido com Diplomacia).", "+5 em perícias de Int e Pre com o aparelho.", "Energia 1"),
    poder_par(47, "Valer-se do Caos", "Energia", "Ganha +1d20 num teste, mas perde 1d4 SAN se falhar ou se esse dado extra der 5 ou menos.", "Só perde SAN se falhar ou se o dado extra der 1 ou 2."),
]

RITUAIS = [
    ritual(48, "Esfolar", "Sangue", 1, "padrão", "curto", "1 ser", "instantânea", "Reflexos parcial",
           "Agulhas de Sangue: 3d4+3 de corte e sangrando (Reflexos reduz à metade e evita a condição).",
           "+2 PE: alcance médio, 5d4+5 em explosão de 6m (2º círculo).", "+5 PE: alcance longo, 10d4+10 em 6m e a resistência não evita sangrar (3º círculo)."),
    ritual(49, "Sede de Adrenalina", "Sangue", 2, "reação", "pessoal", "você", "instantânea", None,
           "Ao falhar em Acrobacia ou Atletismo, repete usando Presença; ou reduz em 20 um dano de impacto (e fica atordoado 1 rodada). Uma vez por rodada.",
           "+3 PE: reduz 40 de impacto.", "+7 PE: reduz 70 de impacto (4º círculo e afinidade)."),
    ritual(49, "Odor da Caçada", "Sangue", 3, "padrão", "pessoal", "você", "cena", None,
           "Ganha faro; numa perseguição com cheiro no ar, +5 em Atletismo e esforço extra não custa PV. Na cena seguinte, sofre fome e sede.",
           "+4 PE: toque, 1 ser.", "+9 PE: curto, até 5 seres (afinidade)."),
    ritual(50, "Martírio de Sangue", "Sangue", 4, "padrão", "pessoal", "você", "veja texto", None,
           "Vira uma fera: faro, visão no escuro, cura acelerada 10, +10 em ataque, dano corpo a corpo e Defesa, 30 PV temporários e golpes desarmados letais. Sem rituais e –3d20 social. Ao fim da cena, vira criatura de Sangue para sempre.",
           "+5 PE: bônus +20 e 50 PV temporários (afinidade)."),
    ritual(50, "Apagar as Luzes", "Morte", 1, "padrão", "pessoal", "você", "instantânea", None,
           "Toda luz em alcance curto se apaga (e fica apagada até o fim da cena); você ganha visão no escuro na cena.",
           "+2 PE: apaga luzes em alcance longo (2º círculo).", "+5 PE: e até cinco seres também ganham visão no escuro (3º círculo)."),
    ritual(51, "Língua Morta", "Morte", 2, "padrão", "toque", "1 cadáver", "sustentada", None,
           "O cadáver responde uma pergunta por rodada, até três; depois vira um esqueleto de Lodo.",
           "+3 PE: quatro perguntas e vira um enraizado.", "+7 PE: cinco perguntas e vira uma marionete (4º círculo e afinidade)."),
    ritual(52, "Fedor Pútrido", "Morte", 3, "padrão", "pessoal", "você", "sustentada", None,
           "Cheira a cadáver: animais se afastam, +5 em Furtividade e +10 para se fingir de morto, –3d20 em Diplomacia; sofre 1d4 de Morte por rodada.",
           "+4 PE: toque, 1 ser voluntário.", "+9 PE: curto, até 5 voluntários (afinidade)."),
    ritual(52, "Singularidade Temporal", "Morte", 4, "padrão", "curto", "1 objeto não paranormal Médio", "instantânea", "veja texto",
           "Envelhece o objeto até a decomposição máxima: fica danificado (–5) ou destruído. Quem o segura pode protegê-lo com Fortitude.",
           "+5 PE: objeto Grande.", "+10 PE: objeto Enorme."),
]
RITUAIS += [
    ritual(53, "Desfazer Sinapses", "Conhecimento", 1, "padrão", "curto", "1 ser", "instantânea", "Vontade parcial",
           "Apaga neurônios: 2d6+2 de Conhecimento e frustrado 1 rodada (Vontade reduz e evita).",
           "+2 PE: alcance longo, 3d6+3 em até 5 seres (2º círculo).", "+5 PE: alcance extremo, 8d6+8 e esmorecido (3º círculo)."),
    ritual(53, "Aurora da Verdade", "Conhecimento", 2, "padrão", "curto", "esfera de 3m", "sustentada", "Vontade parcial",
           "Quem está na luz só fala a verdade (inclusive você) e não consegue se esconder nem ficar invisível.",
           "+3 PE: alcance médio, 9m e você não é afetado.", "+7 PE: alcance longo, dura a cena e você ouve tudo de longe (4º círculo e afinidade)."),
    ritual(54, "Relembrar Fragmento", "Conhecimento", 3, "padrão", "toque", "1 objeto", "instantânea", None,
           "Restaura um texto danificado enquanto você o toca (não funciona em objetos destruídos pelo paranormal).",
           "+4 PE: fica restaurado até o fim da missão.", "+9 PE: altera o texto como quiser, de forma imperceptível, até o fim da missão (afinidade)."),
    ritual(54, "Pronunciar Sigilo", "Conhecimento", 4, "padrão", "curto", "1 ser", "instantânea/veja texto", "Vontade parcial",
           "Escolhe: Esquecer (atordoado 1d4+1 rodadas, uma vez por cena), Cegar (cego) ou Inexistir (some da Realidade por 1d4+1 rodadas).",
           "+5 PE: alcance extremo.", "+10 PE: até cinco seres (afinidade)."),
    ritual(55, "Overclock", "Energia", 1, "reação", "pessoal", "você", "instantânea", None,
           "Depois de um teste de Tecnologia, força o aparelho a dar a informação num jogo de \"estátua\" com o mestre; depois o aparelho fica inutilizável.",
           "+2 PE: só falha com dois erros (2º círculo).", "+5 PE: só falha com três erros (3º círculo)."),
    ritual(55, "Tremeluzir", "Energia", 2, "padrão", "pessoal", "você", "sustentada", None,
           "Atravessa objetos sólidos (movimento por objeto, 25% de falha); sofre 1d4 de Energia por rodada. Numa perseguição, corta caminho sem penalidade.",
           "+3 PE: toque, 1 ser voluntário.", "+7 PE: curto, até 5 voluntários (4º círculo)."),
    ritual(56, "Mutar", "Energia", 3, "padrão", "pessoal", "você", "cena", None,
           "Você não emite nem ouve sons: +10 em Furtividade e menos visibilidade. O jogador só fala na mesa com permissão do mestre.",
           "+4 PE: toque, 1 ser.", "+9 PE: curto, até 5 seres (afinidade)."),
    ritual(56, "Milagre Ionizante", "Energia", 3, "completa", "toque", "1 ser", "instantânea", None,
           "Cura uma condição (abalado, cego, confuso, envenenado, paralisado etc.), doença ou veneno, inclusive paranormais (menos de Energia). Depois o alvo faz Fortitude DT 30 ou pega o infectcídio."),
]

AMALD = [
    item(57, "item_amaldicoado", "Conector de Membros", "Padrão: reconecta um membro ou cabeça decepados há até 3 rodadas (tira de morrendo/morto e deixa com 1 PV); 25% de a parte ganhar vontade própria.", "III", 1, "Sangue"),
    item(57, "item_amaldicoado", "Dose d'A Praga", "Padrão: você ou alguém adjacente ganha Arma de Sangue, Sangue de Ferro e Sangue Vivo na cena; depois Fortitude ou sofre dano mental e Ódio Incontrolável.", "III", 1, "Sangue"),
    item(57, "item_amaldicoado", "Mandíbula Agonizante", "Padrão: arremessada em alcance médio, grita e cobre todo som em 30m até o fim da cena; passa automático em distrair e atrai criaturas de Sangue.", "II", 1, "Sangue"),
    item(57, "item_amaldicoado", "Retalho Tenebroso", "Máscara de carne: faro, visão no escuro e +1 de dano por dia acumulado, mas vulnerável a Morte, –2d20 social e perde 1d6 PV por dia.", "II", 1, "Sangue"),
    item(58, "item_amaldicoado", "Ampulheta do Tempo Sofrido", "Empunhada, 5 PE: recebe na hora o benefício de uma ação de interlúdio; só reusa após devolver uma ação de interlúdio.", "II", 1, "Morte"),
    item(59, "item_amaldicoado", "Injeção de Lodo", "Padrão: até o fim da cena o ser fica vulnerável a balístico e Energia, mas a próxima queda a 0 PV o deixa com 1 PV.", "II", 0.5, "Morte"),
    item(59, "item_amaldicoado", "Instantâneo Mortal", "Foto de alguém prestes a morrer: 1 PE ao procurar pistas ligadas àquela morte dá +1d20.", "II", 0.5, "Morte"),
    item(59, "item_amaldicoado", "Projétil de Lodo (curto)", "Munição: todo o dano da arma vira Morte; a arma se desfaz no fim da cena.", "I", 1, "Morte"),
    item(59, "item_amaldicoado", "Projétil de Lodo (longo)", "Munição longa: todo o dano da arma vira Morte; a arma se desfaz no fim da cena.", "II", 1, "Morte"),
    item(59, "item_amaldicoado", "Rádio Chiador", "Ligado, chia mais alto conforme criaturas paranormais se aproximam (alcance extremo) — e as atrai.", "II", 1, "Morte"),
    item(59, "item_amaldicoado", "Câmera Obscura", "Câmera de aura com lente de revelação (DT +10); criaturas invisíveis ou incorpóreas que falham sofrem 6d6 de frio.", "III", 1, "Conhecimento"),
    item(60, "item_amaldicoado", "Enxame Fantasmagórico", "Manto de traças: você fica invisível, mas sofre 1 de dano mental no início de cada turno.", "III", 1, "Conhecimento"),
    item(60, "item_amaldicoado", "Repositório do Fracasso", "Guarda uma carga por 1 natural de criaturas em alcance médio (até 6); cada carga recupera 1d4 PE, com –1 cumulativo em Vontade.", "II", 1, "Conhecimento"),
    item(60, "item_amaldicoado", "Tábula do Saber Custoso", "Age como treinado numa perícia por um teste, perdendo SAN igual ao atributo dela.", "II", 1, "Conhecimento"),
    item(60, "item_amaldicoado", "Arreio Neural", "Ao sofrer 5+ de dano de eletricidade ou Energia, recupera 1 PE (até o dobro do Vigor por dia).", "II", 1, "Energia"),
    item(60, "item_amaldicoado", "Centrifugador Existencial", "Padrão e 3 PE: turno extra no fim da rodada; Ocultismo DT 15 (+5 por uso no dia) ou perde metade dos atributos.", "III", 1, "Energia"),
    item(61, "item_amaldicoado", "Espelho Refletor", "Movimento: vê pontos fora do ângulo em alcance médio (+1d20 em Percepção); sacrificá-lo reflete um dano de Energia.", "II", 1, "Energia"),
    item(61, "item_amaldicoado", "Fuzil Alheio", "Fuzil de precisão alienígena com mira telescópica e laser; causa dano de Energia e não precisa de munição.", "IV", 2, "Energia"),
    item(61, "item_amaldicoado", "A Primeira Adaga", "Como componente: o ritual ganha os quatro catalisadores e leva 1 rodada, mas custa metade dos seus PV totais.", "III", 1, "Medo"),
]

TODOS = (ORIGENS + PODERES_CLASSE + TRILHAS + CLASSE_SOBREVIVENTE + PODERES_GERAIS + ARMAS + EQUIP + PODERES_PAR + RITUAIS + AMALD)
