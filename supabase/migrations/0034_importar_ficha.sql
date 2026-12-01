-- =====================================================================
--  IMPORTAR FICHA (JSON)
--  O site lê o arquivo, confere com o catálogo e manda um pacote já
--  normalizado para esta função, que grava tudo de uma vez (ou nada).
--  Só o dono do personagem ou o mestre da mesa podem importar.
--  Defesa e deslocamento não vêm do arquivo: o site calcula.
--
--  p_dados:
--  {
--    "personagem": {"nome","classe","trilha","origem"}        (opcional)
--    "fichas": {"99": {...}, "50": {...}}                      (cada uma opcional)
--       nex, pv_max, san_max, pe_max, pd_max, atributos, pericias
--    "secoes": ["inventario","habilidades","rituais"]          (as que o arquivo trouxe:
--                                                               são substituídas por inteiro)
--    "itens": [{chave, secao, catalogo_id, tipo, nome, resumo, categoria, espacos,
--               quantidade, nota, equipado, na_ficha_50, melhorias, alvo}]
--  }
--  Pode rodar de novo.
-- =====================================================================

create or replace function public.importar_ficha(p_personagem uuid, p_dados jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_mesa uuid;
  v text;
  f jsonb;
  pe jsonb := p_dados -> 'personagem';
  it jsonb;
  ids jsonb := '{}'::jsonb;
  novo uuid;
  n_itens int := 0;
  ordem_secao jsonb := '{}'::jsonb;
  o int;
begin
  select mesa_id into v_mesa from personagens where id = p_personagem;
  if v_mesa is null then
    raise exception 'Personagem não encontrado.';
  end if;
  if not (eh_mestre(v_mesa) or eh_dono(p_personagem)) then
    raise exception 'Só o dono da ficha ou o mestre podem importar.';
  end if;

  -- identidade
  if pe is not null and jsonb_typeof(pe) = 'object' then
    update personagens set
      nome   = coalesce(nullif(trim(pe ->> 'nome'), ''), nome),
      classe = case when pe ? 'classe' then nullif(trim(pe ->> 'classe'), '') else classe end,
      trilha = case when pe ? 'trilha' then nullif(trim(pe ->> 'trilha'), '') else trilha end,
      origem = case when pe ? 'origem' then nullif(trim(pe ->> 'origem'), '') else origem end
    where id = p_personagem;
  end if;

  -- fichas 99% e 50%
  foreach v in array array['99', '50'] loop
    f := p_dados -> 'fichas' -> v;
    continue when f is null or jsonb_typeof(f) <> 'object';

    insert into fichas (personagem_id, variante, mesa_id, nex)
    values (p_personagem, v, v_mesa, coalesce((f ->> 'nex')::int, 0))
    on conflict (personagem_id, variante) do nothing;
    update fichas set
      nex     = coalesce((f ->> 'nex')::int, nex),
      pv_max  = coalesce((f ->> 'pv_max')::int, pv_max),
      san_max = coalesce((f ->> 'san_max')::int, san_max),
      pe_max  = coalesce((f ->> 'pe_max')::int, pe_max),
      pd_max  = case when f ? 'pd_max' then (f ->> 'pd_max')::int else pd_max end
    where personagem_id = p_personagem and variante = v;

    insert into fichas_detalhes (personagem_id, variante, mesa_id)
    values (p_personagem, v, v_mesa)
    on conflict (personagem_id, variante) do nothing;
    update fichas_detalhes set
      atributos = case when f ? 'atributos' then atributos || (f -> 'atributos') else atributos end,
      pericias  = case when f ? 'pericias' then f -> 'pericias' else pericias end
    where personagem_id = p_personagem and variante = v;
  end loop;

  -- seções que o arquivo trouxe são substituídas por inteiro
  if jsonb_typeof(p_dados -> 'secoes') = 'array' and jsonb_array_length(p_dados -> 'secoes') > 0 then
    delete from personagem_itens
     where personagem_id = p_personagem
       and secao in (select jsonb_array_elements_text(p_dados -> 'secoes'));

    -- primeiro sem alvo, para os alvos (ex.: A Favorita → arma) já existirem
    for it in select * from jsonb_array_elements(coalesce(p_dados -> 'itens', '[]'::jsonb)) loop
      o := coalesce((ordem_secao ->> (it ->> 'secao'))::int, 0);
      ordem_secao := ordem_secao || jsonb_build_object(it ->> 'secao', o + 1);
      insert into personagem_itens (
        personagem_id, mesa_id, catalogo_id, secao, tipo, nome, resumo, categoria, espacos,
        quantidade, nota, equipado, ordem, melhorias, na_ficha_50
      ) values (
        p_personagem, v_mesa,
        nullif(it ->> 'catalogo_id', '')::uuid,
        it ->> 'secao',
        nullif(it ->> 'tipo', ''),
        it ->> 'nome',
        coalesce(it ->> 'resumo', ''),
        nullif(it ->> 'categoria', ''),
        (it ->> 'espacos')::numeric,
        greatest(1, coalesce((it ->> 'quantidade')::int, 1)),
        coalesce(it ->> 'nota', ''),
        coalesce((it ->> 'equipado')::boolean, false),
        o,
        coalesce(it -> 'melhorias', '[]'::jsonb),
        coalesce((it ->> 'na_ficha_50')::boolean, false)
      ) returning id into novo;
      ids := ids || jsonb_build_object(it ->> 'chave', novo);
      n_itens := n_itens + 1;
    end loop;

    -- depois liga os alvos
    for it in select * from jsonb_array_elements(coalesce(p_dados -> 'itens', '[]'::jsonb)) loop
      continue when coalesce(it ->> 'alvo', '') = '' or not ids ? (it ->> 'alvo');
      update personagem_itens set alvo_id = (ids ->> (it ->> 'alvo'))::uuid
       where id = (ids ->> (it ->> 'chave'))::uuid;
    end loop;
  end if;

  return jsonb_build_object('itens', n_itens);
end $$;

revoke all on function public.importar_ficha(uuid, jsonb) from public, anon;
grant execute on function public.importar_ficha(uuid, jsonb) to authenticated;
