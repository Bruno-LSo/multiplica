/* web/js/telas/ajudas.js
   Textos do "?" de cada seção, escritos para quem usa: o que é, como usar e um exemplo com dados fictícios.
   Ficam juntos para a revisão de texto e para o teste que procura travessão, emoji e exclamação. */

export const AJUDAS = {
  fazer: {
    oque: 'Até 3 tarefas, da mais urgente para a menos urgente. Pedido de exclusão de um titular vem sempre primeiro, com o prazo.',
    como: 'Toque no botão da tarefa. A lista abre já filtrada com as pessoas da tarefa.',
    exemplo: 'Chame 12 pessoas sem contato registrado. O botão abre as 12 pessoas.',
  },
  rede: {
    oque: 'Os números da rede da candidatura. Pessoas na rede soma todas as pessoas que entraram.',
    como: 'Toque em um número para ver a lista que soma o número. A lista e o número dão o mesmo total.',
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
    exemplo: 'Paula Souza: +9 em 14 dias.',
  },
  link: {
    oque: 'O seu link de convite. Quem entra por ele fica na sua rede.',
    como: 'Copie o link, mande pelo WhatsApp ou mostre o QR para quem está perto.',
    exemplo: 'Paula manda o link para 10 amigos. 3 entram e ficam na rede da Paula.',
  },
  candidaturas: {
    oque: 'Uma linha por candidatura ligada à organização, com os números de cada uma.',
    como: 'Toque em um número para ver a soma por cidade. Nomes de pessoas não aparecem aqui.',
    exemplo: 'Caio Prado: 40 pessoas na rede, em 3 municípios.',
  },
  lista: {
    oque: 'Todas as pessoas que o seu perfil vê, da entrada mais nova para a mais antiga.',
    como: 'Use a busca e os filtros. Cada filtro ligado aparece acima da lista e sai no x. Marque pessoas para agir em todas de uma vez.',
    exemplo: 'Filtre Cidade: Campinas e Celular: A confirmar. Marque 5 pessoas e toque em Marcar celular confirmado.',
  },
  quemTrouxe: {
    oque: 'A árvore da rede: quem trouxe quem, a partir da fonte inicial.',
    como: 'Toque em Abrir para ver quem a pessoa trouxe. Toque no nome para descer até ela. O caminho no alto sobe de volta.',
    exemplo: 'Renata Lobo trouxe Paula Souza. Paula trouxe 6 pessoas diretas e tem 14 na rede.',
  },
  liderancas: {
    oque: 'Pessoas com 3 indicações diretas ou mais, ou marcadas como liderança. As mais ativas vêm primeiro: mais entradas na rede em 14 dias.',
    como: 'Toque num número para ver a lista que soma o número. Toque em Ver a rede para abrir a árvore. Toque no nome para abrir a ficha.',
    exemplo: 'Paula Souza: 3 entraram em 14 dias, 14 na rede.',
  },
  pedidos: {
    oque: 'Pedidos de exclusão feitos pelo próprio titular, pelo link pessoal. A lei dá um prazo para atender.',
    como: 'Toque em Atender. A janela mostra o que é apagado antes de confirmar.',
    exemplo: 'Rafael Campos pediu a exclusão em 05/12. Prazo até 07/12 às 23h.',
  },
  mapa: {
    oque: 'O mapa mostra quantas pessoas a rede tem em cada município. A cor mais forte tem mais pessoas.',
    como: 'Escolha o indicador no alto. Toque em um município para ver o nome e o valor. O botão abre a lista da cidade.',
    exemplo: 'Campinas: 48 pessoas. Ver as pessoas abre a lista com Cidade: Campinas.',
  },
  regioes: {
    oque: 'Regiões juntam municípios com nome próprio, para filtrar a lista e o mapa.',
    como: 'Crie a região, dê um nome e inclua os municípios pela busca. Uma região pode ficar dentro de outra.',
    exemplo: 'Região Litoral com Santos, Guarujá e São Vicente.',
  },
  seuLink: {
    oque: 'O seu link pessoal. Quem entra por ele fica na sua rede.',
    como: 'Copie, mande pelo WhatsApp ou mostre o QR.',
    exemplo: 'Mande o link no grupo do bairro. Quem entrar aparece em Minha rede.',
  },
  links: {
    oque: 'Links com nome próprio para um evento, um lugar ou uma pessoa da equipe. Cada link conta as visitas e os cadastros.',
    como: 'Crie o link com um nome curto. O endereço final aparece enquanto você digita. Toque no número para ver quem entrou pelo link.',
    exemplo: 'festa-do-peao: 120 visitas e 18 cadastros. O 18 abre as 18 pessoas.',
  },
  equipeLinks: {
    oque: 'Links de equipe dão acesso ao app com um perfil. Quem entra por eles vira parte da equipe.',
    como: 'Escolha o perfil e mande o link só para quem vai trabalhar na campanha.',
    exemplo: 'equipe-renata com o perfil Liderança.',
  },
};
