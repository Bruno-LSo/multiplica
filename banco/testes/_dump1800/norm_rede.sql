CREATE OR REPLACE FUNCTION multiplica.norm_rede(p_rede text, p_entrada text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  r rede_social;
  v text := btrim(coalesce(p_entrada, ''));
  m text[];
  host text;
begin
  select * into r from rede_social where chave = lower(btrim(coalesce(p_rede, ''))) and ativa;
  if not found then
    perform erro('rede_invalida', 'Escolha a rede social na lista.');
  end if;
  if v = '' then
    perform erro('rede_vazia', 'Preencha a conta da rede social.');
  end if;
  m := regexp_match(v, r.url_regex, 'i');
  if m is not null then
    if r.chave = 'facebook' and m[1] is not null then
      v := 'id:' || m[1];
    else
      v := coalesce(m[1], m[2]);
    end if;
  elsif v ~* '^https?://' or v ~* '^(www\.)?([a-z0-9-]+\.)+[a-z]{2,}/' then
    host := lower(substring(v from '^(?:[A-Za-z]+://)?([^/?#]+)'));
    if exists (select 1 from unnest(r.dominios) dm where host = dm or host like '%.' || dm) then
      perform erro('rede_link_formato', format('Cole o link do perfil no formato %s.', replace(r.url_modelo, '{id}', 'usuario')));
    end if;
    perform erro('rede_link_outra', format('O link não é do %s. Confira a rede escolhida.', r.nome));
  end if;
  v := regexp_replace(v, '^@', '');
  if v not like 'id:%' then
    v := regexp_replace(v, '[/?#].*$', '');
  end if;
  if r.minusculo then
    v := lower(v);
  end if;
  if v !~ r.padrao then
    perform erro('rede_formato', r.regra_texto);
  end if;
  return jsonb_build_object(
    'rede', r.chave,
    'identificador', v,
    'exibir', case when v like 'id:%' then v else r.prefixo || v end,
    'link', case when v like 'id:%' then 'https://www.facebook.com/profile.php?id=' || substr(v, 4)
                 else replace(r.url_modelo, '{id}', v) end);
end $function$
;
