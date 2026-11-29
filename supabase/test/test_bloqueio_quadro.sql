\set ON_ERROR_STOP 0
select id as mesa from mesas where codigo='PARATUS' \gset
select id as diego from personagens where nome='Diego' \gset
select id as rafael from personagens where nome='Rafael Orleans' \gset
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000b1'),('00000000-0000-0000-0000-0000000000c1') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false) \g /dev/null
select entrar_mesa('PARATUS','0000') ->> 'papel';
delete from cenas;
insert into cenas (mesa_id, nome, bloqueios) values (:'mesa','Porto','{3:3,4:3}');
select id as cena from cenas \gset
select cena_ativar(:'mesa', :'cena') \g /dev/null
insert into tokens (mesa_id, cena_id, personagem_id, nome) values (:'mesa', :'cena', :'diego', 'Diego');
select id as tok from tokens where nome='Diego' \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false) \g /dev/null
select entrar_mesa('PARATUS','1111',:'diego') ->> 'papel';
\echo '== jogador: livre ok, bloqueado erro'
select coluna, linha from token_mover(:'tok', 2, 3);
select token_mover(:'tok', 3, 3);
\echo '== quadro pessoal do Diego'
insert into quadro_cartoes (mesa_id, tipo, texto, personagem_id) values (:'mesa','nota','minha pista', :'diego');
insert into quadro_cartoes (mesa_id, tipo, texto, personagem_id) values (:'mesa','nota','pista do rafael', :'rafael');
select texto from quadro_cartoes where personagem_id is not null;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',false) \g /dev/null
select entrar_mesa('PARATUS','2222',:'rafael') ->> 'papel';
\echo '== Rafael não vê o quadro do Diego'
select count(*) as ve_do_diego from quadro_cartoes where personagem_id = :'diego';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false) \g /dev/null
\echo '== mestre move no bloqueado e vê o quadro pessoal'
select coluna, linha from token_mover(:'tok', 3, 3);
select count(*) as mestre_ve from quadro_cartoes where personagem_id = :'diego';
reset role;
delete from quadro_cartoes where personagem_id is not null;
delete from cenas;
