CREATE OR REPLACE FUNCTION multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  alvo uuid := coalesce(p_pessoa, c.pessoa_id);
  p pessoa;
  reg uuid := ctx_regiao(c);
begin
  perform exigir(c, 'campanha');
  if alvo is null then
    return jsonb_build_object('pessoa', null,
      'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                    'rede', (n ->> 'rede')::bigint, 'novos_14d', (n ->> 'novos_14d')::bigint) order by x.entrada_em), '[]')
                    from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                    cross join lateral rede_numeros(c.campanha_id, x.caminho, reg, x.id) n
                   where x.nivel = 0));
  end if;
  perform exigir_escopo(c, alvo);
  select * into p from pessoa where id = alvo;
  return jsonb_build_object(
    'pessoa', pessoa_json(p, c.ver_dados),
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'numeros', rede_numeros(c.campanha_id, p.caminho, reg, p.id),
    'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                  'rede', s.rede, 'novos_14d', s.novos_14d) order by x.entrada_em), '[]')
                  from pessoa x
                  cross join lateral (
                    select count(*) as rede, count(*) filter (where d.entrada_em >= now() - interval '14 days') as novos_14d
                      from pessoa d where d.campanha_id = x.campanha_id and d.caminho <@ x.caminho
                       and d.id <> x.id and d.removido_em is null
                       and (reg is null or d.municipio_cod in (select regiao_municipios(reg)))) s
                 where x.indicado_por = p.id and x.removido_em is null
                   and (reg is null or x.municipio_cod in (select regiao_municipios(reg)))),
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $function$
;
