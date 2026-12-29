-- Migração 78 (onda B13), de acréscimo. 1. Nome de perfil sem repetição no mesmo lugar, sem contar maiúscula, acento e
-- espaço a mais: "Tesouraria" e "tesouraria " são o mesmo nome. 2. Rede social: "@@maria" grava "maria".

create unique index perfil_nome_igual_campanha on multiplica.perfil
  (campanha_id, multiplica.sem_acento(regexp_replace(btrim(nome), '\s+', ' ', 'g'))) where campanha_id is not null;
create unique index perfil_nome_igual_organizacao on multiplica.perfil
  (organizacao_id, multiplica.sem_acento(regexp_replace(btrim(nome), '\s+', ' ', 'g'))) where organizacao_id is not null;

CREATE OR REPLACE FUNCTION multiplica.erro_de_gravacao(p_tabela text, p_restricao text, p_coluna text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  -- Coluna obrigatória vazia não traz o nome da restrição: vale tabela e coluna.
  r text := coalesce(nullif(p_restricao, ''), p_tabela || '.' || coalesce(p_coluna, ''));
begin
  case
    when r in ('perfil_nome_check', 'perfil.nome') then
      perform erro('perfil_nome_invalido', 'O nome do perfil tem de 3 a 40 caracteres.');
    when r in ('perfil_nome_campanha', 'perfil_nome_organizacao', 'perfil_nome_igual_campanha', 'perfil_nome_igual_organizacao') then
      perform erro('perfil_repetido', 'Já existe um perfil com este nome. Escolha outro nome.');
    when r = 'perfil_destinos_validos' then
      perform erro('perfil_telas_invalidas', 'Escolha as telas do perfil na lista.');
    when r = 'perfil_financeiro_sem_restricao' then
      perform erro('perfil_financeiro_restrito', 'Quem vê só uma parte da rede não vê gastos. Tire Gastos ou abra a rede inteira.');
    when r = 'perfil_organizacao_regras' then
      perform erro('perfil_so_da_candidatura', 'O perfil da organização não fica preso à própria rede nem a uma região.');
    when r in ('regiao_nome_check', 'regiao.nome') then
      perform erro('regiao_nome_invalido', 'O nome da região tem de 2 a 60 caracteres.');
    when r = 'regiao_cor_check' then
      perform erro('regiao_cor_invalida', 'Escolha a cor da região no seletor. O formato é # e 6 algarismos ou letras de a até f.');
    when r in ('regiao_check', 'regiao_nivel_check', 'regiao.nivel') then
      perform erro('regiao_nivel_invalido', 'A região fica em 1 de 3 níveis. Só a do primeiro nível não tem região acima.');
    when r in ('gasto_valor_combinado_check', 'gasto.valor_combinado') then
      perform erro('valor_invalido', 'Informe o valor combinado em reais, 0 ou mais.');
    when r in ('pagamento_valor_check', 'pagamento.valor') then
      perform erro('valor_invalido', 'Informe o valor do pagamento em reais, maior que 0.');
    when r in ('gasto_contrato_arquivo_check', 'pagamento_comprovante_arquivo_check', 'organizacao_marca_logo_check') then
      perform erro('arquivo_invalido', 'O endereço do arquivo tem até 300 caracteres.');
    when r = 'link_pkey' then
      perform erro('slug_em_uso', 'Este final do link já está em uso. Escolha outro.');
    when r = 'link_rotulo_check' then
      perform erro('rotulo_invalido', 'O nome do convite tem de 2 a 60 caracteres.');
    when r = 'link.tipo' then
      perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
    when r = 'link_equipe_tem_perfil' then
      perform erro('perfil_obrigatorio', 'Escolha o perfil de quem entra por este convite.');
    when r in ('organizacao_marca_nome_check', 'organizacao_marca_tem_nome') then
      perform erro('marca_nome_invalido', 'O nome da marca tem de 2 a 80 caracteres.');
    when r = 'organizacao_responsavel_tem_nome' then
      perform erro('responsavel_vazio', 'Para mostrar o responsável, informe o nome dele.');
    else
      perform erro('dados_invalidos', 'Um campo veio fora do formato. Confira os dados.');
  end case;
end $function$;

create or replace function multiplica.norm_rede(p_rede text, p_entrada text)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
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
  v := regexp_replace(v, '^@+', '');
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
end $$;
