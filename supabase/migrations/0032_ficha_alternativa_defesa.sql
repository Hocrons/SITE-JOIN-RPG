-- =====================================================================
--  FICHA ALTERNATIVA (50%), DEFESA/DESLOCAMENTO AUTOMÁTICOS E NOMES VISÍVEIS
--  * mesas.rotulos: nome que os jogadores veem para cada mecânica secreta
--    (ex.: {"ficha_alternativa": "Pressão da membrana"}). Só o mestre muda.
--  * personagem_itens.na_ficha_50: poder/habilidade/ritual também vale na
--    ficha de 50%. Sem marcar, fica bloqueado quando a mecânica está ativa.
--  * fichas_detalhes.defesa_ajuste / deslocamento_ajuste: a Defesa e o
--    deslocamento passam a ser calculados (10 + AGI + proteções...; 9m);
--    o ajuste guarda o que o cálculo não cobre. Na primeira vez, o valor
--    digitado antes vira ajuste, para nenhuma ficha mudar de número.
--  * catalogo de proteções: passam a contar como vestidas.
--  Colunas aceitam null (= 0/false) para backups antigos restaurarem.
--  Pode rodar de novo.
-- =====================================================================

alter table public.mesas add column if not exists rotulos jsonb default '{}'::jsonb;

alter table public.personagem_itens add column if not exists na_ficha_50 boolean default false;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'fichas_detalhes' and column_name = 'defesa_ajuste'
  ) then
    alter table public.fichas_detalhes add column defesa_ajuste integer default 0;
    alter table public.fichas_detalhes add column deslocamento_ajuste numeric default 0;

    -- proteções que já estavam na ficha passam a contar como vestidas
    update public.personagem_itens i
       set equipado = true
      from public.catalogo c
     where c.id = i.catalogo_id and c.tipo = 'protecao' and i.secao = 'inventario';

    -- Defesa digitada antes = 10 + AGI + proteções + ajuste
    update public.fichas_detalhes d
       set defesa_ajuste = d.defesa - 10 - coalesce((d.atributos ->> 'AGI')::int, 0)
         - coalesce((
             select sum((c.dados ->> 'defesa')::int)
               from public.personagem_itens i
               join public.catalogo c on c.id = i.catalogo_id
              where i.personagem_id = d.personagem_id and i.secao = 'inventario'
                and c.tipo = 'protecao' and (c.dados ->> 'defesa') ~ '^-?[0-9]+$'
           ), 0)
     where d.defesa is not null;

    -- deslocamento digitado antes ("12m") = 9m + ajuste
    update public.fichas_detalhes
       set deslocamento_ajuste = (substring(replace(deslocamento, ',', '.') from '[0-9]+[.]?[0-9]*'))::numeric - 9
     where deslocamento ~ '[0-9]';
  end if;
end $$;
