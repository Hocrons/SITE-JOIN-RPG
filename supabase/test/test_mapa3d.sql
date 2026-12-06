\set ON_ERROR_STOP 0
select id as mesa from mesas where codigo='PARATUS' \gset
select id as diego from personagens where nome='Diego' \gset
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000b1') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false) \g /dev/null
select entrar_mesa('PARATUS','0000') \g /dev/null
\echo '== mestre grava o endereço (1 linha)'
update mesas set vtt_url='https://abc-def.trycloudflare.com', vtt_url_em=now() where id=:'mesa' returning vtt_url;
\echo '== endereço inválido é recusado (2 erros)'
update mesas set vtt_url='http://abc.example' where id=:'mesa';
update mesas set vtt_url='https://x.example/caminho' where id=:'mesa';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',false) \g /dev/null
select entrar_mesa('PARATUS','1111',:'diego') ->> 'papel';
\echo '== Diego lê o endereço'
select vtt_url from mesas;
\echo '== Diego não altera (0 linhas)'
update mesas set vtt_url='https://mal.example' returning vtt_url;
reset role;
