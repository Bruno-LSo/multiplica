/* web/js/erros.js
   Mapa único: código de erro do banco (ou da conexão) para a mensagem da tela.
   O banco manda o código e um texto. A tela mostra o texto deste mapa. Quando o texto do banco traz um dado
   que só ele sabe (o DDD digitado, o valor que falta pagar), a entrada é uma função que usa o texto do banco.
   Código fora do mapa: a tela mostra o texto do banco, ou a mensagem geral. */

import { NOME_PRODUTO } from './config.js';
import { colarReais } from './regras.js';

const doBanco = (padrao) => (texto) => texto || padrao;

export const MENSAGENS = {
  // conexão e sessão
  rede: 'O servidor não respondeu. Confira a internet e tente de novo.',
  tempo: 'O servidor demorou para responder. Tente de novo.',
  servidor: 'O servidor teve um problema. Tente de novo em alguns minutos.',
  resposta_invalida: 'O servidor mandou uma resposta que a tela não entende. Tente de novo.',
  gravacao_repetida: 'Esta gravação já foi feita.',
  tente_de_novo: 'O cadastro não foi gravado. Tente de novo.',
  funcao_ausente: 'Esta parte ainda não está ligada no servidor.',
  sem_login: 'A sua sessão terminou. Entre de novo.',
  sessao_invalida: 'A sua sessão terminou. Entre de novo.',
  muitas_tentativas: 'Muitas tentativas a partir desta internet. Espere 10 minutos e tente de novo.',
  // login próprio (seção 8 do desenho)
  login_invalido: 'E-mail ou senha não conferem. Confira e tente de novo.',
  entrada_recusada: 'E-mail ou senha não conferem. Confira e tente de novo.',
  trocar_senha: 'Troque a senha inicial para continuar.',
  senha_repetida: 'A senha nova precisa ser diferente da atual.',
  conta_inativa: 'Este login está desligado. Fale com quem administra a sua equipe.',
  senha_atual_errada: 'A senha atual não confere.',
  senha_fraca: 'A senha nova precisa de 10 a 72 caracteres, com letra e número.',
  senha_curta: 'A senha nova precisa de 10 caracteres ou mais.',
  senha_longa: 'A senha nova pode ter até 72 caracteres.',
  senha_sem_letra: 'A senha nova precisa de pelo menos 1 letra.',
  senha_sem_numero: 'A senha nova precisa de pelo menos 1 número.',
  senha_igual_email: 'A senha nova não pode ser igual ao e-mail.',
  // "Esqueci a senha" e e-mail
  codigo_invalido: 'O código não confere ou venceu. Confira os 6 números ou peça outro código.',
  email_nao_configurado: 'Peça uma senha nova a quem administra a sua equipe.',
  email_so_inclusao: 'O registro de e-mails só aceita linha nova.',
  // permissão
  sem_permissao: 'O seu perfil não faz isso. Peça o acesso a quem coordena a campanha.',
  fora_do_escopo: 'Este item não está na sua área.',
  usuario_sem_conta: `Este e-mail ainda não tem login na ${NOME_PRODUTO}.`,
  // convite e cadastro
  slug_nao_existe: 'Este convite não existe. Confira o link.',
  link_inativo: 'Este convite foi desativado. Peça um novo a quem chamou você.',
  link_vencido: 'Este convite venceu. Peça um novo a quem chamou você.',
  campanha_inativa: 'Esta candidatura não recebe cadastros agora.',
  link_de_candidatura: 'Este convite é para candidaturas. Entre pela área de acesso.',
  consentimento_obrigatorio: 'Para entrar na rede, marque a autorização do cadastro.',
  celular_ja_na_rede: doBanco('Este celular já está na rede. Confira o nome ou fale com quem te chamou.'),
  rede_repetida: 'Informe 1 conta por rede social.',
  redes_demais: 'Informe até 9 redes sociais.',
  dados_invalidos: 'Um campo veio fora do formato. Confira os dados.',
  chave_cpf_ausente: 'O CPF não pode ser gravado agora. Deixe o CPF em branco e envie.',
  municipio_vazio: 'Escolha a cidade na lista.',
  municipio_invalido: 'Escolha a cidade na lista.',
  segmento_invalido: 'Escolha a área de atuação na lista.',
  pais_invalido: 'Escolha o país do celular na lista.',
  nome_vazio: 'Digite o seu nome.',
  nome_caractere: 'Use só letras, espaço, apóstrofo e hífen no nome.',
  nome_incompleto: 'Digite nome e sobrenome.',
  nome_tamanho: 'O nome tem de 5 a 80 caracteres.',
  celular_vazio: 'Digite o DDD e o celular.',
  celular_fixo: 'Este número é de telefone fixo. Digite um celular: DDD, 9 e mais 8 números.',
  celular_sem_nove: 'Falta o 9 do celular. Digite o DDD, o 9 e mais 8 números.',
  celular_tamanho: 'Digite o DDD e o celular: 11 números.',
  ddd_invalido: doBanco('Este DDD não existe. Confira o código da sua cidade.'),
  celular_so_digitos: 'Digite só os números do celular.',
  celular_ddi_diferente: doBanco('O número começa com o código de outro país.'),
  celular_tamanho_pais: doBanco('Confira a quantidade de dígitos do celular.'),
  email_tamanho: 'O e-mail tem até 120 caracteres.',
  email_invalido: 'Confira o e-mail: 1 arroba e o domínio, por exemplo maria@multipliqueai.example.',
  cpf_tamanho: 'O CPF tem 11 números.',
  cpf_invalido: 'Confira o CPF: os dígitos finais não conferem.',
  cep_invalido: 'O CEP tem 8 números.',
  numero_invalido: 'Use só números no número do endereço, ou marque "Sem número".',
  complemento_tamanho: 'O complemento tem até 40 caracteres.',
  nascimento_invalido: 'Confira a data de nascimento.',
  idade_nao_declarada: 'Para entrar na rede, declare que tem 16 anos ou mais.',
  uf_invalida: 'Escolha o estado na lista.',
  menor_de_16: 'O cadastro é só para quem tem 16 anos ou mais.',
  rede_invalida: 'Escolha a rede social na lista.',
  rede_vazia: 'Preencha a conta da rede social.',
  rede_formato: doBanco('Confira a conta da rede social.'),
  rede_link_formato: doBanco('Cole o link do perfil.'),
  rede_link_outra: doBanco('O link não é desta rede. Confira a rede escolhida.'),
  tipo_invalido: 'Escolha o pedido na lista.',
  // listas e números
  filtro_invalido: 'Um filtro da lista está errado. Limpe os filtros e tente de novo.',
  chave_invalida: 'Este número não existe mais. Abra a tela Hoje de novo.',
  chave_de_outra_lista: 'Este número abre a lista de pedidos, não a de pessoas.',
  indicador_invalido: 'Escolha o indicador na lista.',
  nada_escolhido: 'Escolha 1 pessoa ou mais.',
  escolha_demais: 'Escolha até 5.000 pessoas por vez.',
  mensagem_sem_autorizacao: doBanco('Quem você escolheu não autorizou mensagens. Registre outro tipo de contato.'),
  contato_invalido: 'Escolha o tipo e o resultado do contato na lista.',
  papel_invalido: 'Escolha o papel na lista.',
  acao_invalida: 'Esta ação não existe.',
  indicador_ciclo: 'Esta troca faria a pessoa indicar a si mesma pela rede. Escolha outra pessoa.',
  indicador_fixo: 'Quem indicou esta pessoa não pode mudar.',
  nao_pode_a_si: 'Escolha outra pessoa: ninguém indica a si mesmo.',
  pessoa_de_outra_campanha: 'Esta pessoa é de outra candidatura.',
  // pedidos do titular
  pedido_nao_existe: 'Este pedido não existe nesta candidatura.',
  pedido_ja_decidido: 'Outra pessoa já decidiu este pedido.',
  pessoa_fora_da_rede: 'Esta pessoa saiu da rede. Recuse o pedido.',
  pagina_invalida: 'A planilha mudou durante o download. Baixe de novo.',
  pedido_ja_atendido: 'Este pedido já foi atendido.',
  pedido_so_inclusao: 'O registro de pedidos só aceita pedido novo e atendimento.',
  // regiões
  regiao_nome_invalido: 'O nome da região tem de 2 a 60 caracteres.',
  regiao_cor_invalida: 'Escolha a cor da região no seletor. O formato é # e 6 algarismos ou letras de a até f.',
  regiao_nivel_invalido: 'A região fica em 1 de 3 níveis. Só a do primeiro nível não tem região acima.',
  regiao_pai_invalida: 'A região de cima não existe ou não fica no nível anterior.',
  regiao_de_outra_campanha: 'Esta região é de outra candidatura.',
  municipio_fora_da_campanha: 'Uma ou mais cidades ficam fora da área da candidatura.',
  // links
  slug_invalido: 'Use de 3 a 40 letras sem acento, números ou hífen. Comece e termine com letra ou número.',
  slug_reservado: 'Este final do link é reservado. Escolha outro.',
  slug_em_uso: 'Este final do link já está em uso. Escolha outro.',
  slug_ja_usado: 'Este final do link já é ou já foi de outro convite. Escolha outro.',
  rotulo_invalido: doBanco('O nome do convite tem de 2 a 60 caracteres, sem os sinais < e >.'),
  validade_invalida: 'O prazo do convite fica no futuro. Para parar agora, pause o convite.',
  periodo_invalido: 'Escolha um período de 1 a 366 dias, com o início antes do fim.',
  tipo_de_link_invalido: 'Escolha o tipo de link: nomeado ou de equipe.',
  dono_de_outra_campanha: 'A pessoa que recebe as indicações é de outra candidatura.',
  // equipe, perfis e organização
  ja_na_equipe: 'Este login já está na equipe.',
  perfil_repetido: 'Já existe um perfil com este nome. Escolha outro nome.',
  perfil_nome_invalido: 'O nome do perfil tem de 3 a 40 caracteres.',
  perfil_telas_invalidas: 'Escolha as telas do perfil na lista.',
  perfil_so_da_candidatura: 'O perfil da organização não fica preso à própria rede nem a uma região.',
  perfil_obrigatorio: 'Escolha o perfil de quem entra por este convite.',
  perfil_fixo: 'Este perfil é fixo e não muda.',
  perfil_acima_do_seu: 'Este perfil abre mais do que o seu. Peça a quem tem Acesso total.',
  perfil_de_outro_lugar: 'Este perfil é de outra candidatura ou organização.',
  perfil_pede_pessoa: 'Este perfil pede a pessoa da rede ligada ao acesso.',
  perfil_pede_regiao: 'Este perfil pede a região do acesso.',
  planilha_invalida: 'Esta planilha não existe.',
  marca_nome_invalido: 'O nome da marca tem de 2 a 80 caracteres.',
  responsavel_vazio: 'Para mostrar o responsável, informe o nome dele.',
  exibicao_invalida: 'Escolha o que aparece no convite: a marca, o nome do responsável ou nada.',
  partido_exibe_marca: 'O Partido aparece com a marca ou não aparece. Escolha a marca ou nada.',
  partido_diferente: 'A candidatura é de outro partido.',
  campanha_ja_tem_partido: 'A candidatura já está sob um Partido.',
  organizacao_sem_vinculo: 'Esta candidatura não está na organização.',
  campanha_fixa: 'A candidatura deste item não muda.',
  campanha_sem_municipio: 'Cargo de município pede a cidade da candidatura.',
  campanha_uf_invalida: 'Escolha o estado na lista.',
  campanha_uf_municipio: 'A cidade fica fora do estado da candidatura.',
  campanha_uf_unica: 'Este cargo pede 1 estado só.',
  auditoria_so_inclusao: 'O histórico só aceita registro novo.',
  palavras_ausentes: 'A senha inicial não pode ser criada agora. Avise o suporte.',
  email_obrigatorio: 'Informe o e-mail da pessoa.',
  conta_em_outro_lugar: 'Esta conta tem acesso em outro lugar. Peça a senha nova à administração da plataforma.',
  tipo_indisponivel: 'A organização da candidatura vê o cadastro, como diz o convite. Para sair, peça a exclusão do cadastro.',
  plataforma_ja_iniciada: 'A plataforma já tem administrador. Peça a inclusão a ele.',
  ano_invalido: doBanco('O ano da eleição vai do ano de hoje a 8 anos à frente.'),
  partido_invalido: 'Escolha o partido na lista.',
  organizacao_nao_existe: 'Esta organização não existe.',
  campanha_nao_existe: 'Esta candidatura não existe.',
  alvo_nao_existe: 'Escolha uma organização ou uma candidatura.',
  acesso_nao_existe: 'Este acesso não existe.',
  conta_nao_existe: 'Esta conta não existe.',
  ja_administrador: 'Esta conta já administra a plataforma.',
  nao_e_administrador: 'Esta conta não administra a plataforma.',
  ultimo_administrador: 'A plataforma precisa de 1 administrador ou mais. Inclua outro antes de tirar este.',
  // telas do Mais (migrações 1700 a 1705, versão 4)
  link_de_pessoa_removida: 'A pessoa dona deste link saiu da rede. O link não volta a valer.',
  alvo_invalido: 'Escolha o alvo da meta: candidatura, região, cidade ou pessoa.',
  meta_invalida: 'Informe a meta em pessoas, com número inteiro maior que 0, e uma data válida.',
  meta_nao_existe: 'Esta meta não existe na candidatura.',
  campo_nao_editavel: 'Partido, cargo, estado e número só mudam pela organização ou pela plataforma.',
  campos_invalidos: 'Escolha os campos do convite na lista.',
  texto_invalido: 'Use só texto simples no convite, sem os sinais < e >.',
  texto_longo: 'O texto do convite tem até 140 caracteres.',
  situacao_invalida: 'Escolha a situação: ativa ou suspensa. Para encerrar, fale com a plataforma.',
  cenario_invalido: doBanco('Confira os números do cenário.'),
  aliado_nao_existe: 'Este aliado não existe na candidatura.',
  cenario_nao_existe: 'Este cenário não existe na candidatura.',
  valor_invalido: doBanco('Informe o valor em reais.'),
  // nome que aparece (versão 5)
  nome_exibicao_invalido: 'Use de 2 a 40 caracteres, só letras, espaço, apóstrofo e hífen, sem número, e-mail ou site. Para aparecer com o nome completo, deixe em branco.',
  escolha_uma: 'Escolha 1 pessoa para mudar o nome que aparece.',
};

export const GERAL = 'Não foi possível concluir agora. Tente de novo.';

// Códigos que levam de volta à entrada.
export const SESSAO_TERMINOU = new Set(['sem_login', 'sessao_invalida']);

export function mensagemDe(codigo, textoDoBanco = '') {
  const m = MENSAGENS[codigo];
  return colarReais((typeof m === 'function' ? m(textoDoBanco) : m || textoDoBanco) || GERAL);
}

export class ErroDados extends Error {
  constructor(codigo, textoDoBanco = '', extra = {}) {
    super(mensagemDe(codigo, textoDoBanco));
    this.codigo = codigo;
    Object.assign(this, extra);
  }
}

// Gravação sem resposta: o banco pode ter gravado. O código continua o da falha; incerta diz à tela que dá para repetir.
const O_QUE_HOUVE = { rede: 'A internet caiu antes da resposta.', tempo: 'O servidor demorou para responder.', servidor: 'O servidor teve um problema.' };
export function semResposta(e) {
  e.message = `${O_QUE_HOUVE[e.codigo] || 'A resposta do servidor veio com defeito.'} O pedido pode ter sido gravado. Tente de novo: a repetição não grava 2 vezes.`;
  e.incerta = true;
  return e;
}
