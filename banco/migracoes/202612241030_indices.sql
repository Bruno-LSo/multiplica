-- Multiplica 40: índices medidos com 100.000 pessoas (tempos em banco/LEIA-ME.md, seção 11.1).

-- Gráfico por dia e janelas de dias: só quem entra na conta. O banco responde só com o índice.
create index pessoa_conta_dia_idx on multiplica.pessoa (campanha_id, entrada_em) where removido_em is null and papel <> 'candidato';
-- Lista e números de 1 convite.
create index pessoa_link_slug_idx on multiplica.pessoa (link_slug);
-- Busca por parte do celular. O nome já tinha o dele.
create index pessoa_celular_trgm_idx on multiplica.pessoa using gin (celular_e164 extensions.gin_trgm_ops);
-- Convites da candidatura, sem passar pelo link pessoal de cada pessoa, e links de 1 dona.
create index link_da_candidatura_idx on multiplica.link (campanha_id) where tipo <> 'pessoal';
create index link_dono_idx on multiplica.link (dono_pessoa);
