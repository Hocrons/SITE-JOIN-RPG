-- =====================================================================
--  EDITAR ITEM/HABILIDADE CRIADO PELA MESA
--  Quando um item do catálogo da mesa é editado (nome, tipo, categoria,
--  espaços, resumo), as cópias que já estão nas fichas acompanham.
--  Modificações e maldições aplicadas, quantidade, anotações e "vestido"
--  continuam como estavam. Pode rodar de novo.
-- =====================================================================

create or replace function public.tg_catalogo_sincronizar_itens() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.mesa_id is null then
    return new;
  end if;
  update public.personagem_itens i
     set nome      = new.nome,
         tipo      = new.tipo,
         resumo    = coalesce(new.resumo, ''),
         categoria = nullif(new.dados ->> 'categoria', ''),
         espacos   = case when (new.dados ->> 'espacos') ~ '^[0-9]+([.][0-9]+)?$'
                          then (new.dados ->> 'espacos')::numeric end,
         secao     = case
                       when new.tipo = 'ritual' then 'rituais'
                       when new.tipo in ('arma', 'protecao', 'item', 'municao', 'modificacao', 'item_amaldicoado', 'maldicao', 'regalia')
                         then 'inventario'
                       else 'habilidades'
                     end
   where i.catalogo_id = new.id
     and i.mesa_id = new.mesa_id;
  return new;
end $$;

revoke all on function public.tg_catalogo_sincronizar_itens() from public, anon, authenticated;

drop trigger if exists catalogo_sincronizar_itens on public.catalogo;
create trigger catalogo_sincronizar_itens
  after update of nome, tipo, resumo, dados on public.catalogo
  for each row execute function public.tg_catalogo_sincronizar_itens();
