"""Gera supabase/migrations/0005_catalogo_livro.sql a partir dos módulos deste diretório.

Uso: python3 supabase/catalogo/gerar_sql.py /caminho/para/equip.txt
(equip.txt = Capítulo 3 do Livro de Regras extraído com `pdftotext -layout`, só para ler a Tabela 3.3.)
Se armas.json já existir ao lado deste arquivo, ele é usado no lugar.
"""
import json, os, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)

import amaldicoados, arquivos_secretos, classes, equipamento, origens, poderes_paranormais, rituais, sah  # noqa: E402

CAMPOS_TOPO = {"tipo", "nome", "resumo", "fonte"}


def armas():
    cache = os.path.join(AQUI, "armas.json")
    if os.path.exists(cache):
        return json.load(open(cache, encoding="utf-8"))
    import armas as mod
    dados = mod.ler(sys.argv[1])
    json.dump(dados, open(cache, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return dados


def q(s):
    return "null" if s is None else "'" + str(s).replace("'", "''") + "'"


def escrever(nome, titulo, prefixo_fonte, todos, extra=None):
    """extra: lista de (prefixo, entradas) a mais no mesmo arquivo."""
    blocos = [(prefixo_fonte, todos)] + (extra or [])
    destino = os.path.join(AQUI, "..", "migrations", nome)
    with open(destino, "w", encoding="utf-8") as f:
        f.write("-- =====================================================================\n")
        f.write(f"--  CATÁLOGO BASE — {titulo}\n")
        f.write("--  Dados de regra + resumos escritos para este site (não é o texto dos livros).\n")
        f.write("--  Gerado por supabase/catalogo/gerar_sql.py. Pode rodar de novo: substitui estas entradas.\n")
        f.write("-- =====================================================================\n")
        for prefixo, lista in blocos:
            f.write(_bloco(prefixo, lista))
    for prefixo, lista in blocos:
        contagem = {}
        for x in lista:
            contagem[x["tipo"]] = contagem.get(x["tipo"], 0) + 1
        print(f"{prefixo}: {len(lista)} entradas →", os.path.relpath(destino))
        for k, v in sorted(contagem.items()):
            print(f"  {k}: {v}")


def _bloco(prefixo_fonte, todos):
    linhas = []
    for x in todos:
        dados = {k: v for k, v in x.items() if k not in CAMPOS_TOPO and v is not None}
        linhas.append(
            f"({q(x['tipo'])}, {q(x['nome'])}, {q(json.dumps(dados, ensure_ascii=False))}::jsonb, "
            f"{q(x.get('resumo') or '')}, {q(x.get('fonte'))})"
        )
    return (f"\ndelete from public.catalogo where mesa_id is null and fonte like '{prefixo_fonte}%';\n\n"
            "insert into public.catalogo (tipo, nome, dados, resumo, fonte) values\n" + ",\n".join(linhas) + ";\n")


def main():
    livro = (armas() + equipamento.TODOS + poderes_paranormais.TODOS + rituais.TODOS
             + amaldicoados.TODOS + origens.TODOS + classes.TODOS)
    escrever("0005_catalogo_livro.sql", "Livro de Regras de Ordem Paranormal", "Livro de Regras", livro)
    escrever("0006_catalogo_arquivos_secretos.sql", "Arquivos Secretos 1 a 9", "Arquivos Secretos", arquivos_secretos.TODOS)
    escrever("0030_catalogo_completo.sql", "Arquivos Secretos (revisado) + Sobrevivendo ao Horror", "Arquivos Secretos", arquivos_secretos.TODOS,
             [("Sobrevivendo ao Horror", sah.TODOS)])


if __name__ == "__main__":
    main()
