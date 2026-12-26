// web/testes/regras.test.mjs
// Casos das regras de formato da seção 3.6 do PROJETO.md. Rodar: node --test web/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../js/regras.js';

const listas = JSON.parse(readFileSync(new URL('../exemplo/listas.json', import.meta.url), 'utf8'));
const HOJE = new Date(2026, 11, 6);
const contagem = {};

// cada caso: [campo, descrição, função que devolve o resultado, esperado]. esperado: string = valor; { erro: /regex/ } = erro.
const casos = [
  // nome (12)
  ['nome', 'iniciais maiúsculas', () => R.normNome('maria da silva'), 'Maria da Silva'],
  ['nome', 'espaços extras', () => R.normNome('  joão   pedro  '), 'João Pedro'],
  ['nome', 'preposição minúscula', () => R.normNome('ANA DOS SANTOS'), 'Ana dos Santos'],
  ['nome', 'apóstrofo', () => R.normNome("joana d'arc"), "Joana D'Arc"],
  ['nome', 'hífen', () => R.normNome('ana-clara souza'), 'Ana-Clara Souza'],
  ['nome', 'acento mantido', () => R.normNome('lúcia ferraz'), 'Lúcia Ferraz'],
  ['nome', 'uma palavra', () => R.normNome('Maria'), { erro: /nome e sobrenome/ }],
  ['nome', 'vazio', () => R.normNome('   '), { erro: /Digite o seu nome/ }],
  ['nome', 'com número', () => R.normNome('Maria 2 Silva'), { erro: /só letras/ }],
  ['nome', 'com símbolo', () => R.normNome('Maria @ Silva'), { erro: /só letras/ }],
  ['nome', 'só preposição como segunda palavra', () => R.normNome('Maria da'), { erro: /nome e sobrenome/ }],
  ['nome', 'acima de 80', () => R.normNome('Ana ' + 'b'.repeat(80)), { erro: /80/ }],
  ['nome', 'menos de 5', () => R.normNome('Al B'), { erro: /5 letras/ }],
  // nome que aparece (10): mesma regra de norm_nome_exibicao do banco
  ['nome_exibicao', 'apelido de 1 palavra, caixa digitada', () => R.normNomeExibicao('Tião'), 'Tião'],
  ['nome_exibicao', 'espaços extras', () => R.normNomeExibicao('  Ana   Bia '), 'Ana Bia'],
  ['nome_exibicao', 'apóstrofo curvo vira reto', () => R.normNomeExibicao('D’Ávila'), "D'Ávila"],
  ['nome_exibicao', 'vazio volta ao nome completo', () => ({ valor: R.normNomeExibicao('   ').valor === null ? 'nulo' : 'x' }), 'nulo'],
  ['nome_exibicao', '2 caracteres', () => R.normNomeExibicao('Lu'), 'Lu'],
  ['nome_exibicao', 'curto demais', () => R.normNomeExibicao('L'), { erro: /2 caracteres/ }],
  ['nome_exibicao', 'longo demais', () => R.normNomeExibicao('a'.repeat(41)), { erro: /40 caracteres/ }],
  ['nome_exibicao', 'com número', () => R.normNomeExibicao('Ana 2'), { erro: /só letras/ }],
  ['nome_exibicao', 'e-mail não passa', () => R.normNomeExibicao('ana@x.com'), { erro: /só letras/ }],
  ['nome_exibicao', 'palavra sem letra', () => R.normNomeExibicao("Ana - Bia"), { erro: /só letras/ }],
  // celular (23)
  ['celular', 'Brasil com máscara', () => R.normCelular('BR', '(19) 9 9123-4567', listas), '+5519991234567'],
  ['celular', 'Brasil só dígitos', () => R.normCelular('BR', '11987654321', listas), '+5511987654321'],
  ['celular', 'Brasil com +55', () => R.normCelular('BR', '+55 61 99876-5432', listas), '+5561998765432'],
  ['celular', 'Brasil com zero na frente', () => R.normCelular('BR', '019991234567', listas), '+5519991234567'],
  ['celular', 'DDD 00', () => R.normCelular('BR', '00912345678', listas), { erro: /^DDD 00 não existe\.$/ }],
  ['celular', 'DDD 20 não existe', () => R.normCelular('BR', '20912345678', listas), { erro: /DDD 20 não existe/ }],
  ['celular', 'DDD 23 não existe', () => R.normCelular('BR', '23912345678', listas), { erro: /DDD 23/ }],
  ['celular', 'sem o 9', () => R.normCelular('BR', '1981234567', listas), { erro: /começa com 9/ }],
  ['celular', 'curto', () => R.normCelular('BR', '1991234', listas), { erro: /9 números/ }],
  ['celular', 'vazio', () => R.normCelular('BR', '', listas), { erro: /Digite o celular/ }],
  ['celular', 'DDD 99 existe', () => R.normCelular('BR', '99991234567', listas), '+5599991234567'],
  ['celular', 'Portugal 9 dígitos', () => R.normCelular('PT', '912 345 678', listas), '+351912345678'],
  ['celular', 'Portugal curto (menos de 4)', () => R.normCelular('PT', '912', listas), { erro: /de 4 a 12 dígitos/ }],
  ['celular', 'Estados Unidos', () => R.normCelular('US', '(415) 555-0100', listas), '+14155550100'],
  ['celular', 'outro país com +DDI certo', () => R.normCelular('PT', '+351 912 345 678', listas), '+351912345678'],
  ['celular', 'outro país com 00 e DDI', () => R.normCelular('PT', '00351912345678', listas), '+351912345678'],
  ['celular', 'outro país com DDI de outro país', () => R.normCelular('PT', '+55 11 91234-5678', listas), { erro: /outro código de país.*\+351/ }],
  ['celular', 'outro país com letra', () => R.normCelular('US', '415 CALL', listas), { erro: /só os números/ }],
  ['celular', 'outro país acima de 15 com o DDI', () => R.normCelular('PT', '1234567890123', listas), { erro: /de 4 a 12/ }],
  ['celular', 'país desconhecido', () => R.normCelular('ZZ', '123', listas), { erro: /país/ }],
  ['celular', 'lista tem 67 DDDs', () => String(listas.ddds.length), '67'],
  ['celular', 'máscara', () => R.mascaraCelular('BR', '19991234567'), '(19) 9 9123-4567'],
  ['celular', 'máscara parcial', () => R.mascaraCelular('BR', '199'), '(19) 9'],
  // e-mail (7)
  ['email', 'minúsculo', () => R.normEmail(' Maria@Multiplica.EXAMPLE '), 'maria@multiplica.example'],
  ['email', 'subdomínio', () => R.normEmail('ana@mail.empresa.com.br'), 'ana@mail.empresa.com.br'],
  ['email', 'sem arroba', () => R.normEmail('maria.multiplica.example'), { erro: /1 arroba/ }],
  ['email', '2 arrobas', () => R.normEmail('a@b@c.com'), { erro: /1 arroba/ }],
  ['email', 'domínio sem ponto', () => R.normEmail('maria@multiplica'), { erro: /domínio/ }],
  ['email', 'acima de 120', () => R.normEmail('a'.repeat(115) + '@x.com'), { erro: /120/ }],
  ['email', 'vazio', () => R.normEmail(''), { erro: /Digite o e-mail/ }],
  // CPF (8)
  ['cpf', 'válido com máscara', () => R.normCpf('529.982.247-25'), '52998224725'],
  ['cpf', 'válido só dígitos', () => R.normCpf('11144477735'), '11144477735'],
  ['cpf', 'verificador errado', () => R.normCpf('529.982.247-26'), { erro: /não conferem/ }],
  ['cpf', 'repetido', () => R.normCpf('111.111.111-11'), { erro: /iguais/ }],
  ['cpf', 'curto', () => R.normCpf('1234567890'), { erro: /Você digitou 10/ }],
  ['cpf', 'vazio', () => R.normCpf(''), { erro: /Digite o CPF/ }],
  ['cpf', 'rótulo', () => R.normCpf('52998224725').rotulo, '529.982.247-25'],
  ['cpf', 'máscara', () => R.mascaraCpf('52998224725'), '529.982.247-25'],
  // CEP (5)
  ['cep', 'com hífen', () => R.normCep('13010-111'), '13010111'],
  ['cep', 'só dígitos', () => R.normCep('01001000'), '01001000'],
  ['cep', 'curto', () => R.normCep('1301'), { erro: /8 números/ }],
  ['cep', 'vazio', () => R.normCep(''), { erro: /Digite o CEP/ }],
  ['cep', 'máscara', () => R.mascaraCep('13010111'), '13010-111'],
  // data (7)
  ['data', 'válida', () => R.normData('25/03/1990', HOJE), '1990-03-25'],
  ['data', 'dia inexistente', () => R.normData('31/02/1990', HOJE), { erro: /não existe/ }],
  ['data', 'futuro', () => R.normData('01/01/2030', HOJE), { erro: /futuro/ }],
  ['data', 'menor de 16', () => R.normData('07/12/2010', HOJE), { erro: /16 anos/ }],
  ['data', '16 anos hoje', () => R.normData('06/12/2010', HOJE), '2010-12-06'],
  ['data', 'incompleta', () => R.normData('2503199', HOJE), { erro: /dia, mês e ano/ }],
  ['data', 'máscara', () => R.mascaraData('25031990'), '25/03/1990'],
  // número do endereço (5)
  ['numero', 'dígitos', () => R.normNumeroEndereco('120', false), '120'],
  ['numero', 'zero à esquerda', () => R.normNumeroEndereco('0045', false), '45'],
  ['numero', 'sem número', () => String(R.normNumeroEndereco('', true).sem_numero), 'true'],
  ['numero', 'letra', () => R.normNumeroEndereco('12A', false), { erro: /só números/ }],
  ['numero', 'vazio', () => R.normNumeroEndereco('', false), { erro: /Sem número/ }],
  // rede social (17)
  ['rede', 'Instagram com @', () => R.normRede('instagram', '@Maria.Silva', listas), 'maria.silva'],
  ['rede', 'Instagram link com parâmetros', () => R.normRede('instagram', 'https://www.instagram.com/maria.silva/?igsh=abc', listas), 'maria.silva'],
  ['rede', 'Instagram link sem protocolo', () => R.normRede('instagram', 'instagram.com/maria_s', listas), 'maria_s'],
  ['rede', 'Instagram recusa link do TikTok', () => R.normRede('instagram', 'https://www.tiktok.com/@maria', listas), { erro: /link é do TikTok/ }],
  ['rede', 'TikTok link com @', () => R.normRede('tiktok', 'https://www.tiktok.com/@MariaS?lang=pt', listas), 'marias'],
  ['rede', 'X aceita twitter.com', () => R.normRede('x', 'https://twitter.com/maria_s', listas), 'maria_s'],
  ['rede', 'X acima de 15', () => R.normRede('x', '@' + 'a'.repeat(16), listas), { erro: /15/ }],
  ['rede', 'LinkedIn link', () => R.normRede('linkedin', 'https://www.linkedin.com/in/maria-silva-123/', listas), 'maria-silva-123'],
  ['rede', 'Facebook usuário', () => R.normRede('facebook', 'maria.silva', listas), 'maria.silva'],
  ['rede', 'YouTube link', () => R.normRede('youtube', 'youtube.com/@CanalDaMaria', listas), 'canaldamaria'],
  ['rede', 'Telegram curto', () => R.normRede('telegram', '@ana', listas), { erro: /5 a 32/ }],
  ['rede', 'Telegram t.me', () => R.normRede('telegram', 't.me/maria_silva', listas), 'maria_silva'],
  ['rede', 'link de site qualquer', () => R.normRede('instagram', 'https://exemplo.com/maria', listas), { erro: /não é do Instagram/ }],
  ['rede', 'rótulo sem prefixo no LinkedIn (o banco manda prefixo vazio)', () => R.normRede('linkedin', 'maria-silva', listas).rotulo, 'maria-silva'],
  ['rede', 'Facebook profile.php?id', () => R.normRede('facebook', 'https://www.facebook.com/profile.php?id=1000123', listas), 'id:1000123'],
  ['rede', 'link da própria rede sem perfil', () => R.normRede('linkedin', 'https://www.linkedin.com/company/x', listas), { erro: /formato https:\/\/www.linkedin.com\/in\/usuario/ }],
  ['rede', 'TikTok termina com ponto', () => R.normRede('tiktok', '@maria.', listas), { erro: /Não termine com ponto/ }],
  // slug (8): mesma regra de norm_slug e slug_de_nome do banco
  ['slug', 'do nome', () => R.slugDoNome('Paula Souza'), 'paula-souza'],
  ['slug', 'do nome com acento', () => R.slugDoNome('João da Conceição'), 'joao-da-conceicao'],
  ['slug', 'do nome longo cortado na palavra', () => R.slugDoNome('Maria Aparecida dos Santos Albuquerque Siqueira'), 'maria-aparecida-dos-santos'],
  ['slug', 'válido', () => R.normSlug('festa-do-peao'), 'festa-do-peao'],
  ['slug', 'curto', () => R.normSlug('ab'), { erro: /3 a 40/ }],
  ['slug', 'reservado', () => R.normSlug('entrar'), { erro: /reservado/ }],
  ['slug', 'hífen na ponta', () => R.normSlug('-festa'), { erro: /Comece e termine/ }],
  ['slug', 'hífen duplo', () => R.normSlug('festa--peao'), { erro: /3 a 40/ }],
];

for (const [campo, nome, fn, esperado] of casos) {
  contagem[campo] = (contagem[campo] || 0) + 1;
  test(`${campo}: ${nome}`, () => {
    const r = fn();
    if (typeof esperado === 'string') {
      const valor = typeof r === 'string' ? r : r.valor;
      assert.equal(r.erro, undefined, `erro inesperado: ${r.erro}`);
      assert.equal(valor, esperado);
    } else {
      assert.ok(r.erro, `esperava erro e veio ${JSON.stringify(r)}`);
      assert.match(r.erro, esperado.erro);
    }
  });
}

test('contagem por campo', () => {
  const total = Object.values(contagem).reduce((a, b) => a + b, 0);
  console.log('Casos por campo:', JSON.stringify(contagem), 'total:', total);
  assert.ok(total >= 60);
});
