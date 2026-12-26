-- Multiplica 54: as palavras que só a web recusava passam a ser recusadas pelo banco.
-- norm_slug já confere a lista em todo endereço gravado (link, candidatura e organização), e slug_disponivel a evita no
-- link que nasce do nome. 404, erro, exemplo e fontes são arquivos ou pastas do site; as outras são pastas do projeto.
-- Endereço já gravado fica como está.

insert into multiplica.palavra_reservada (palavra) values
  ('404'),
  ('erro'),
  ('exemplo'),
  ('ferramentas'),
  ('fontes'),
  ('integracao'),
  ('publicacao'),
  ('testes')
on conflict (palavra) do nothing;
