// Regras financeiras puras, usadas pelo servidor e pela tela de pagamentos (sem acesso a banco).

export const tiposCobranca = ['Aula avulsa', 'Pacote', 'Mensalidade'] as const;
export const formasPagamento = [
  'Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Transferência bancária',
] as const;
export const situacoes = ['Recebido', 'Pendente', 'Vencido'] as const;
export type Situacao = (typeof situacoes)[number];

// Cobrança vence em até este número de dias: aparece como "próxima do vencimento".
export const diasAviso = 7;

export type Movimento = {
  id: string;
  alunoId: string;
  tipo?: string;
  pacoteId?: string;
  aulaId?: string;
  nome?: string;
  valor: number;
  vencimento: string;
  recebidoEm?: string;
  status: string;
  forma?: string;
};

export const hojeSaoPaulo = (agora = new Date()) =>
  agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export function situacao(m: { status?: unknown; vencimento?: unknown }, hoje = hojeSaoPaulo()): Situacao {
  if (m.status === 'Recebido') return 'Recebido';
  return String(m.vencimento ?? '') < hoje ? 'Vencido' : 'Pendente';
}

// Registros antigos não tinham tipo: os ligados a pacote são de pacote; os demais ficam sem tipo.
export function tipoDaCobranca(m: Record<string, unknown>) {
  if (tiposCobranca.includes(m.tipo as never)) return String(m.tipo);
  return m.pacoteId ? 'Pacote' : 'Não informado';
}

// Soma em centavos para não acumular erro de ponto flutuante.
const centavos = (v: number) => Math.round(Number(v) * 100);
export const somar = (lista: Movimento[]) => lista.reduce((t, m) => t + centavos(m.valor), 0) / 100;

export function diasAteVencimento(vencimento: string, hoje = hojeSaoPaulo()) {
  return Math.round((Date.parse(vencimento) - Date.parse(hoje)) / 86400000);
}

export function totais(lista: Movimento[], hoje = hojeSaoPaulo()) {
  const por = (s: Situacao) => lista.filter((m) => situacao(m, hoje) === s);
  const pendentes = por('Pendente');
  return {
    recebido: somar(por('Recebido')),
    pendente: somar(pendentes),
    atrasado: somar(por('Vencido')),
    quantidade: lista.length,
    proximos: pendentes
      .filter((m) => diasAteVencimento(m.vencimento, hoje) <= diasAviso)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento)),
  };
}

// Data que posiciona o movimento no período: recebimento, se houver; senão, vencimento.
export const dataDoMovimento = (m: Movimento) => (m.status === 'Recebido' && m.recebidoEm) || m.vencimento;

export type Filtro = { alunoId?: string; de?: string; ate?: string; status?: string; tipo?: string };

export function filtrar(lista: Movimento[], f: Filtro, hoje = hojeSaoPaulo()) {
  return lista.filter((m) => {
    const d = dataDoMovimento(m);
    return (!f.alunoId || m.alunoId === f.alunoId) &&
      (!f.de || d >= f.de) &&
      (!f.ate || d <= f.ate) &&
      (!f.status || situacao(m, hoje) === f.status) &&
      (!f.tipo || tipoDaCobranca(m) === f.tipo);
  });
}

// Situação de cada aluno: totais e a condição geral (em dia, com pendência ou em atraso).
export function situacaoPorAluno(lista: Movimento[], hoje = hojeSaoPaulo()) {
  const grupos = new Map<string, Movimento[]>();
  for (const m of lista) grupos.set(m.alunoId, [...(grupos.get(m.alunoId) ?? []), m]);
  return [...grupos].map(([alunoId, itens]) => {
    const t = totais(itens, hoje);
    return {
      alunoId,
      ...t,
      condicao: t.atrasado > 0 ? 'Em atraso' : t.pendente > 0 ? 'Com pendência' : 'Em dia',
    };
  });
}

export function numeroRecibo(id: string, recebidoEm: string) {
  return `${recebidoEm.slice(0, 4)}-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

const unidades = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze',
  'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const dezenas = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const centenas = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos',
  'oitocentos', 'novecentos'];
function ate999(n: number): string {
  if (n === 100) return 'cem';
  const partes = [];
  if (n >= 100) partes.push(centenas[Math.floor(n / 100)]);
  const resto = n % 100;
  if (resto >= 20) partes.push(dezenas[Math.floor(resto / 10)] + (resto % 10 ? ' e ' + unidades[resto % 10] : ''));
  else if (resto) partes.push(unidades[resto]);
  return partes.join(' e ');
}
function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero';
  const milhoes = Math.floor(n / 1000000);
  const milhares = Math.floor((n % 1000000) / 1000);
  const resto = n % 1000;
  const partes = [];
  if (milhoes) partes.push(milhoes === 1 ? 'um milhão' : ate999(milhoes) + ' milhões');
  if (milhares) partes.push(milhares === 1 ? 'mil' : ate999(milhares) + ' mil');
  if (resto) partes.push(ate999(resto));
  const ultimo = partes.length > 1 && resto && (resto < 100 || resto % 100 === 0) ? ' e ' : ' ';
  return partes.length > 1 ? partes.slice(0, -1).join(' ') + ultimo + partes[partes.length - 1] : partes[0];
}

// Valor por extenso para o recibo. Ex.: 150,50 → "cento e cinquenta reais e cinquenta centavos".
export function valorPorExtenso(valor: number) {
  const total = centavos(valor);
  const reais = Math.floor(total / 100);
  const cents = total % 100;
  const partes = [];
  if (reais) partes.push(`${inteiroPorExtenso(reais)}${reais >= 1000000 && reais % 1000000 === 0 ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`);
  if (cents) partes.push(`${inteiroPorExtenso(cents)} ${cents === 1 ? 'centavo' : 'centavos'}`);
  return partes.join(' e ') || 'zero reais';
}

export const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
