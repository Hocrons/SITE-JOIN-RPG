\set ON_ERROR_STOP 0
select id as mesa from mesas where codigo='PARATUS' \gset
select id as diego from personagens where nome='Diego' \gset
select id as rafael from personagens where nome='Rafael Orleans' \gset
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false) \g /dev/null
select entrar_mesa('PARATUS','1111',:'diego') ->> 'papel';
insert into avisos_inscricoes (mesa_id, personagem_id, endpoint, p256dh, auth) values (:'mesa', :'diego', 'https://push/1', 'k', 'a');
\echo '== não inscreve pelo Rafael (erro)'
insert into avisos_inscricoes (mesa_id, personagem_id, endpoint, p256dh, auth) values (:'mesa', :'rafael', 'https://push/2', 'k', 'a');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',false) \g /dev/null
select entrar_mesa('PARATUS','2222',:'rafael') ->> 'papel';
\echo '== outro jogador não lê (0)'
select count(*) from avisos_inscricoes;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false) \g /dev/null
\echo '== mestre lê (1)'
select count(*) from avisos_inscricoes where personagem_id = :'diego';
reset role;
delete from avisos_inscricoes;
