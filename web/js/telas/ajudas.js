/* web/js/telas/ajudas.js
   Textos do "?" de cada seção, escritos para quem usa: o que é, como usar e um exemplo com dados fictícios.
   Ficam juntos para a revisão de texto e para o teste que procura travessão, emoji e exclamação. */

import { NOME_PRODUTO } from '../config.js';

export const AJUDAS = {
  senhaCodigo: {
    oque: 'O jeito de criar uma senha nova sem falar com a equipe. Um código de 6 números chega no e-mail do seu login.',
    como: 'Digite o e-mail e toque em Enviar código. Digite o código e a senha nova. O código vale por 15 minutos, serve 1 vez e aceita 5 tentativas. Se você pedir mais de um, vale o último. A senha antiga vale até você gravar a nova. Ao gravar, a sua conta sai dos outros aparelhos. O e-mail não chegou? Olhe a caixa de spam. Se não estiver lá, peça uma senha nova a quem administra a sua equipe.',
    exemplo: 'Lia Martins pediu o código às 9h. Ela tem até as 9h15 para usar.',
  },
  fazer: {
    oque: 'Até 3 tarefas, da mais urgente para a menos urgente. Pedido de exclusão de um titular vem sempre primeiro, com o prazo. Chamar e dar boas-vindas contam só quem autorizou mensagens.',
    como: 'Toque no botão da tarefa. A lista abre já filtrada com as pessoas da tarefa.',
    exemplo: 'Chame 12 pessoas sem contato que autorizaram mensagens. O botão abre as 12 pessoas.',
  },
  rede: {
    oque: 'Os números da rede da candidatura. Pessoas na rede soma todas as pessoas que entraram.',
    como: 'Toque em um número para ver a lista que soma o número. A lista e o número dão o mesmo total. Com prazo na meta, a tela compara 2 números. Precisam entrar: pessoas que faltam, divididas pelos dias até o prazo, com o resultado arredondado para cima. Entram: entradas dos últimos 7 dias, divididas por 7. Os números usam a mesma unidade: por dia. Se um deles fica abaixo de 1 por dia, todos saem por semana; abaixo de 1 por semana, todos saem por mês de 30 dias. Dias até a meta: pessoas que faltam, divididas pelas que entram por dia.',
    exemplo: 'Pessoas na rede: 160. A lista abre com 160 pessoas.',
  },
  minhaRede: {
    oque: 'Os números da sua rede: quem entrou pelo seu link e quem essas pessoas chamaram.',
    como: 'Toque em um número para ver a lista.',
    exemplo: 'Convidadas por você: 4. A lista mostra as 4 pessoas que entraram pelo seu link.',
  },
  crescimento: {
    oque: 'Pessoas que entraram em cada um dos últimos 30 dias.',
    como: 'Cada barra é um dia, do mais antigo à esquerda até hoje à direita. Quanto mais alta, mais entradas. A legenda embaixo traz o total e o dia com mais entradas. Toque numa barra ou em Ver os dias para ver quem entrou no dia.',
    exemplo: '42 entradas em 30 dias. Dia com mais entradas: 02/12, com 6.',
  },
  ultimas: {
    oque: 'As 5 pessoas que entraram por último.',
    como: 'Toque no nome para abrir a ficha da pessoa.',
    exemplo: 'Lívia Moraes, Campinas, por Paula Souza.',
  },
  fontes: {
    oque: 'Fonte inicial é a pessoa do 1º nível da rede, de onde veio o convite. O número soma quem entrou pela rede dela em 14 dias.',
    como: 'Toque no número para ver as pessoas que entraram pela rede da fonte.',
    exemplo: 'Paula Souza: +9 pessoas em 14 dias.',
  },
  link: {
    oque: 'O seu link de convite. Quem entra por ele fica na sua rede.',
    como: 'Copie o link, mande pelo WhatsApp ou mostre o QR para quem está perto.',
    exemplo: 'Paula manda o link para 10 amigos. 3 entram e ficam na rede da Paula.',
  },
  candidaturas: {
    oque: 'Uma linha por candidatura ligada à organização, com os números de cada uma.',
    como: 'Toque em um número para ver a soma por cidade. Com Acesso total, Nova candidatura cria outra e já mostra o link para as pessoas entrarem na rede dela, que sai do nome de urna. Abrir candidatura entra nela e Voltar à organização traz você de volta. Mudar dados muda cargo, estado, cidade e, no Partido, o número de urna.',
    exemplo: 'Caio Prado: 40 pessoas na rede, em 3 municípios.',
  },
  lista: {
    oque: 'Todas as pessoas que o seu perfil vê, da entrada mais nova para a mais antiga.',
    como: 'Use a busca e os filtros do alto. Cada filtro ligado mostra um x, que tira o filtro. Os filtros valem também em Quem trouxe quem e no Mapa. Marque pessoas para agir em todas de uma vez. Baixar planilha leva os filtros ligados. Quem não autorizou mensagens traz o aviso na linha: fale com essa pessoa por ligação, visita ou evento.',
    exemplo: 'Filtre Cidade: Campinas e Celular: A confirmar. Marque 5 pessoas e toque em Marcar celular confirmado.',
  },
  quemTrouxe: {
    oque: 'A árvore da rede: quem trouxe quem, a partir da fonte inicial.',
    como: 'Toque na seta para ver quem a pessoa trouxe. Toque no nome para abrir a rede dela. O caminho no alto sobe de volta. Com um filtro ligado, a árvore mostra o caminho até quem está no filtro. Quem veio por pessoa de fora da sua área, ou por quem saiu da rede, fica num grupo no alto.',
    exemplo: 'Renata Lobo trouxe Paula Souza. Paula trouxe 6 pessoas diretas e tem 14 na rede.',
  },
  liderancas: {
    oque: 'Pessoas com 3 indicações diretas ou mais, ou marcadas como liderança. As mais ativas vêm primeiro: mais entradas na rede em 14 dias.',
    como: 'Toque num número para ver a lista que soma o número. Toque em Ver a rede para abrir a árvore. Toque no nome para abrir a ficha.',
    exemplo: 'Paula Souza: 3 pessoas entraram em 14 dias, 14 pessoas na rede.',
  },
  pedidos: {
    oque: 'Pedidos de exclusão feitos pelo próprio titular, pelo link pessoal. A lei dá um prazo para atender.',
    como: 'Toque em Atender. A janela mostra o que é apagado antes de confirmar.',
    exemplo: 'Rafael Campos pediu a exclusão em 05/12. Prazo até 07/12 às 23h.',
  },
  mapa: {
    oque: 'O mapa mostra quantas pessoas a rede tem em cada município, com os filtros do alto. A cor mais forte tem o maior valor. Na medida por 1.000 habitantes, a população é a do IBGE, com o ano na legenda.',
    como: 'Escolha a medida acima do mapa. Toque em um município para ligar o filtro Cidade nas 3 visões. Toque de novo para desligar. Regiões abre a gestão das regiões.',
    exemplo: 'Toque em Campinas: 48 pessoas. A Lista e Quem trouxe quem passam a mostrar só Campinas.',
  },
  regioes: {
    oque: 'Regiões juntam municípios com nome próprio, para filtrar a Lista e Quem trouxe quem.',
    como: 'Crie a região, dê um nome e inclua os municípios pela busca. Uma região pode ficar dentro de outra.',
    exemplo: 'Região Litoral com Santos, Guarujá e São Vicente.',
  },
  links: {
    oque: 'Os seus convites. O nomeado serve a um evento, um lugar ou uma pessoa. O de equipe cadastra quem vai trabalhar na campanha e abre um pedido de acesso.',
    como: 'Toque em Criar convite e dê um nome curto. Copie o link, mande no WhatsApp ou mostre o QR. Pausar tira o link do ar e tem Desfazer. Mudar convite troca o nome, o dono e o prazo. Ver por dia mostra visitas e entradas no período que você escolher. As entradas saem divididas: pelo link e pelo QR. Quem pediu acesso espera em Gestão, Equipe.',
    exemplo: 'festa-do-peao: 120 visitas e 18 pessoas que entraram. Ver quem entrou abre as 18 pessoas na Rede.',
  },
  equipe: {
    oque: 'Quem entra no app da candidatura, com o perfil de cada pessoa. A senha não aparece aqui.',
    como: 'Toque em Incluir pessoa. A senha inicial aparece 1 vez, para você copiar e repassar. A pessoa também recebe um e-mail, sem a senha, com o passo para criar a própria. A janela da senha diz se esse e-mail saiu. Toque no nome para mudar o perfil, gerar senha nova ou desativar.',
    exemplo: 'Lia Martins, Acesso total. Otávio Reis, Coordenação regional.',
  },
  pedidosDeAcesso: {
    oque: 'Quem se cadastrou pelo convite de equipe e espera a confirmação. Nenhum acesso nasce sozinho.',
    como: 'Toque em Aprovar, confira o e-mail e o perfil. A senha inicial aparece 1 vez, para você copiar e repassar. A pessoa também recebe um e-mail, sem a senha. Recusar tem Desfazer.',
    exemplo: 'Ana Prado pediu o perfil Liderança em 24/12. Depois de aprovada, ela entra com o e-mail e a senha inicial.',
  },
  perfis: {
    oque: 'Cada perfil diz as telas que a pessoa abre e o que ela pode fazer.',
    como: 'Toque em Criar perfil. Marque as telas e as permissões. Quem não tem Acesso total só cria perfil com o mesmo que o seu, ou menos. Toque no ? de cada permissão para ler o que ela libera.',
    exemplo: 'Coordenação regional: abre Hoje, Rede e Convites. Vê só as cidades da região do acesso.',
  },
  cenarios: {
    oque: 'Uma conta de votos. Há 4 tipos: quociente eleitoral, alianças, dobradinha e meta de votos. O quociente reparte as cadeiras entre as listas e mostra a fase em que cada cadeira saiu. É uma simulação, não é o resultado oficial.',
    como: 'Toque em Novo cenário, escolha o tipo e preencha os números. Escolha 2 cenários para comparar lado a lado. Número não informado aparece com um traço.',
    exemplo: '94 vagas, 2.000.000 de votos válidos. O quociente eleitoral fica em 21.277 votos.',
  },
  sobras: {
    oque: 'Cadeiras que o quociente partidário não preenche. Vão, uma a uma, à maior média: votos da lista divididos pelas cadeiras dela mais 1. Primeiro concorrem as listas com 80% do quociente eleitoral e com candidato de 20%. Quando ninguém mais cumpre as 2 exigências, vem a fase final: todas as listas e todos os candidatos, sem mínimo de votos.',
    como: 'Abra "Fase de cada cadeira" para ver de onde saiu cada uma. Pelo quociente, o candidato precisa de 10% do quociente eleitoral. A vaga sem esse candidato vai às sobras e continua no divisor da média da lista. Se nenhuma lista chega ao quociente, valem as mesmas 2 fases. No empate de médias, vence a lista com mais votos. Depois, o candidato com mais votos. Entre candidatos iguais da mesma lista, o mais velho.',
    exemplo: 'Quociente de 21.277 votos: a lista precisa de 17.022 votos, e o candidato, de 4.256. Esta conta é uma simulação. O resultado oficial é o da Justiça Eleitoral.',
    fontes: [['Resolução TSE 23.677/2021, art. 11 e art. 12-A', 'https://www.tse.jus.br/legislacao/compilada/res/2021/resolucao-no-23-677-de-16-de-dezembro-de-2021'],
      ['Código Eleitoral, art. 109, com a redação da Lei 14.211, de 2021', 'https://www.planalto.gov.br/ccivil_03/leis/l4737compilado.htm'],
      ['Supremo Tribunal Federal, 28/02/2024: todas as listas na última fase (ADIs 7228, 7263 e 7325)', 'https://portal.stf.jus.br/noticias/verNoticiaDetalhe.asp?idConteudo=528283&ori=1']],
  },
  votosCandidatos: {
    oque: 'Os votos de cada candidato da lista, sem o nome. A conta usa esses números para conferir os mínimos de 10% e de 20% do quociente eleitoral.',
    como: 'Informe todos os candidatos com 10% do quociente ou mais. Quem não está na lista conta como abaixo do mínimo. Sem nenhum voto informado, a conta supõe que a lista tem candidatos com o mínimo.',
    exemplo: '45.000; 21.500; 9.800; 4.100',
  },
  // valor de partida: número que já vem escrito no cenário, sem fonte. O texto não deixa parecer dado oficial
  taxaApoio: {
    oque: 'Parte dos votos do aliado que vira voto para a candidatura. Valor de partida; troque pelo da sua campanha. Não é dado oficial.',
    como: 'Use o resultado de um apoio parecido em outra eleição.',
    exemplo: 'Aliado com 8.000 votos e taxa de 25%: 2.000 votos na conta.',
  },
  transferencia: {
    oque: 'Parte dos votos do parceiro que vem para a candidatura, nas cidades onde ele é mais forte. Valor de partida; troque pelo da sua campanha. Não é dado oficial.',
    como: 'Use o resultado de uma dobradinha parecida em outra eleição.',
    exemplo: 'Vantagem do parceiro de 3.000 votos e transferência de 20%: 600 votos na conta.',
  },
  votosPorContato: {
    oque: 'Votos que cada pessoa da rede traz, em média, com o dela. Valor de partida; troque pelo da sua campanha. Não é dado oficial.',
    como: 'Divida os votos da última eleição pelas pessoas que a campanha tinha.',
    exemplo: 'Meta de 60.000 votos e 3 votos por contato: 20.000 contatos.',
  },
  contatosPorLideranca: {
    oque: 'Contatos que cada liderança cuida, em média. Valor de partida; troque pelo da sua campanha. Não é dado oficial.',
    como: 'Veja na Rede, em Lideranças, quantas pessoas cada uma trouxe.',
    exemplo: '20.000 contatos e 40 por liderança: 500 lideranças.',
  },
  aliados: {
    oque: 'Quem apoia a candidatura e quantos votos essa pessoa pode trazer. O cenário de alianças usa esta lista.',
    como: 'Toque em Incluir aliado. Diga os votos na última eleição, a força do apoio e a relação com a candidatura. A taxa de cada força fica no cenário de alianças. Os valores de partida não têm fonte oficial: troque pelos da sua campanha.',
    exemplo: 'Vereador de Campinas, 8.000 votos na última eleição, apoio forte com taxa de 25%: 2.000 votos na conta.',
  },
  planilhas: {
    oque: 'As planilhas que o seu perfil pode baixar, com o que cada uma traz e quantas linhas tem.',
    como: 'Toque em Baixar. O arquivo abre no Excel com acento, separado por ponto e vírgula, e mantém o zero à esquerda.',
    exemplo: 'Metas: 12 linhas. O arquivo traz as mesmas 12 metas da tela.',
  },
  historico: {
    oque: 'Quem fez o quê e quando, do mais novo ao mais antigo. Senha nunca aparece aqui.',
    como: 'Filtre pela ação, pelo tipo e pelo período. Baixar planilha leva o filtro ligado, com até 20.000 linhas por arquivo. Com mais linhas, Baixar por período traz o resto.',
    exemplo: 'Lia Martins incluiu o acesso de Otávio Reis, em 02/12 às 10:15.',
  },
  ajustes: {
    oque: 'Os dados da candidatura e o texto do convite. A prévia ao lado mostra o convite como a pessoa vê.',
    como: 'Mude o campo e toque em Gravar os ajustes. A prévia muda enquanto você digita. Para trocar o link de convite, toque em Mudar o final do link: o link antigo continua a abrir.',
    exemplo: 'Texto do convite: Venha construir esta campanha com a gente.',
  },
  metas: {
    oque: 'Quantas pessoas a rede precisa ter até uma data, na candidatura, numa cidade ou na rede de uma pessoa.',
    como: 'Toque em Incluir meta. A barra mostra quanto já foi feito. Toque no número para ver a lista que dá o mesmo total. Com prazo, a tela compara 2 números. Precisam entrar: pessoas que faltam, divididas pelos dias até o prazo, com o resultado arredondado para cima. Entram: entradas dos últimos 7 dias, divididas por 7. Os números usam a mesma unidade: por dia. Se um deles fica abaixo de 1 por dia, todos saem por semana; abaixo de 1 por semana, todos saem por mês de 30 dias. Dias até a meta: pessoas que faltam, divididas pelas que entram por dia.',
    exemplo: 'Campinas: 40 de 100 pessoas, com 30 dias de prazo. Precisam entrar 2 por dia. Entraram 21 em 7 dias, 3 por dia. Neste ritmo, a rede chega à meta em 20 dias, antes do prazo.',
  },
  vinculo: {
    oque: 'Liga esta candidatura a um Partido ou a uma Frente, com o convite que a organização mandou.',
    como: 'Veja no alto se a candidatura já está ligada. Para ligar, abra o link de convite da organização, ou cole aqui o link ou só o final dele, e toque em Entrar na organização.',
    exemplo: 'O Partido Exemplo manda o convite. Depois de ligada, a candidatura aparece para o partido.',
  },
  convitesOrg: {
    oque: 'O convite que liga uma candidatura que já existe a esta organização. O link não liga a candidatura sozinho.',
    como: `Copie o link e mande a quem coordena a candidatura. A pessoa abre o link, entra na ${NOME_PRODUTO} e confirma em Gestão, Frente. Para trocar o link, toque em Mudar o final do link: o antigo continua a abrir.`,
    exemplo: 'A candidatura de Caio Prado confirma a ligação e passa a aparecer em Candidaturas.',
  },
  marca: {
    oque: 'O que os candidatos e o convite de cada candidatura mostram da organização. Frente: a marca, o nome do responsável ou nada. Partido: a marca ou nada.',
    como: 'Escolha a opção. A prévia ao lado muda na hora. Toque em Gravar a marca. Com Nada, nenhuma tela da candidatura e nenhum convite mostram o nome da organização.',
    exemplo: 'Com Nada, o convite diz "a coordenação da candidatura" no lugar do nome.',
  },
  exibicaoFrente: {
    oque: 'O que os candidatos e o convite mostram da Frente: a marca, o nome do responsável ou nada.',
    como: 'A Frente nasce com Nada. Quem administra a Frente pode mudar depois em Marca.',
    exemplo: 'Com Nada, o convite diz "a coordenação da candidatura" no lugar do nome.',
  },
  exibicaoPartido: {
    oque: 'O que os candidatos e o convite mostram do Partido: a marca ou nada.',
    como: 'O Partido nasce com a marca. Quem administra o Partido pode mudar depois em Marca.',
    exemplo: 'Com a marca, o convite mostra o nome do Partido.',
  },
  plataformaNumeros: {
    oque: 'Cada número soma todas as candidaturas da plataforma.',
    como: 'Toque em um número para ver a lista por candidatura, com o mesmo total.',
    exemplo: 'Pessoas na rede: 200. A lista mostra 160 da Renata e 40 do Caio. A cidade com pessoas em 2 candidaturas conta 1 vez.',
  },
  organizacoes: {
    oque: 'Os Partidos e as Frentes da plataforma, com as candidaturas de cada um.',
    como: 'Toque em Criar Frente ou Criar Partido. A janela mostra o link para ligar candidaturas, que sai do nome. Para trocar, toque em Mudar o final do link. O primeiro acesso recebe a senha 1 vez. Desativar e suspender têm Desfazer. Mudar dados muda partido, cargo, estado, cidade e número de urna, também da candidatura da Frente.',
    exemplo: 'Frente Exemplo, ativa, 1 candidatura.',
  },
  avulsas: {
    oque: 'Candidaturas que não estão ligadas a nenhuma organização.',
    como: 'Toque em Suspender ou Ativar. O aviso traz Desfazer por alguns segundos. Mudar dados muda partido, cargo, estado, cidade e número de urna.',
    exemplo: 'Candidatura Solo, ativa.',
  },
  administradores: {
    oque: 'Quem administra a plataforma. A plataforma sempre tem 1 administrador ou mais.',
    como: 'Toque em Incluir administrador. A senha inicial aparece 1 vez. O último administrador não sai.',
    exemplo: '2 administradores. Tirar um deixa 1.',
  },
  acessosPlataforma: {
    oque: 'Quem entra em cada organização e em cada candidatura.',
    como: 'Toque na organização ou na candidatura. Depois, toque no nome da pessoa para gerar senha nova ou tirar o acesso.',
    exemplo: 'Partido Exemplo: 2 acessos.',
  },
  historicoPlataforma: {
    oque: 'O que aconteceu em toda a plataforma, do mais novo ao mais antigo.',
    como: 'Filtre pela organização, pela candidatura, pela ação ou pelo período. Onde você não é membro, a linha mostra só a ação.',
    exemplo: 'Frente Exemplo criada, em 01/12 às 09:00.',
  },
  emailsEnviados: {
    oque: 'Os e-mails que a plataforma mandou: código de senha, conta criada, senha nova e acesso novo. É só leitura. O texto do e-mail e o código nunca aparecem, e o endereço sai com a maior parte escondida.',
    como: 'Filtre pelo tipo ou pela situação. "Enviado" quer dizer que o serviço de e-mail aceitou. "Esperando resposta" muda em até 30 minutos. "Recusado pelo limite" não saiu: a pessoa ou a plataforma chegou ao limite de e-mails.',
    exemplo: 'Código de senha para m***@exemplo.com.br, enviado em 30/12, 14:05.',
  },
};
