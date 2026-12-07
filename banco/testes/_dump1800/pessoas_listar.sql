CREATE OR REPLACE FUNCTION multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  camp uuid;
  raiz ltree;
  reg uuid;
  eu uuid;
  ver boolean;
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  total bigint;
begin
  if c.organizacao_id is not null then
    -- Organização: todas as pessoas da campanha ligada, sem depender de consentimento.
    -- O perfil "Organização (só números)" não recebe a lista.
    camp := (f ->> 'campanha')::uuid;
    perform exigir_campanha_da_organizacao(c, camp);
    perform exigir(c, 'dados');
    f := f - 'campanha';
    ver := true;
  else
    camp := c.campanha_id;
    raiz := c.raiz;
    reg := ctx_regiao(c);
    eu := c.pessoa_id;
    ver := c.ver_dados;
    f := f - 'campanha';
  end if;
  select count(*) into total from pessoas_filtradas(camp, raiz, reg, eu, f);
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(
                 pessoa_json(x, ver)
                 order by x.entrada_em desc, x.id), '[]')
                 from (select * from pessoas_filtradas(camp, raiz, reg, eu, f) y
                        order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50) x));
end $function$
;
