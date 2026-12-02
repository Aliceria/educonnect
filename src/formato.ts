// Formatação em pt-BR usada pelas telas e pelos relatórios (sem dependências).

// "2026-12-03" → "03/12/2026"; "2026-12-03T15:00" → "03/12/2026 às 15:00". Outros valores voltam iguais.
export function dataBr(valor: unknown): string {
  const texto = String(valor ?? '');
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(texto);
  if (!m) return texto;
  return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` às ${m[4]}` : ''}`;
}

// "11987654321" → "(11) 98765-4321"; "551132654321" → "+55 (11) 3265-4321".
export function telefoneBr(valor: unknown): string {
  const digitos = String(valor ?? '').replace(/\D/g, '');
  const ddi = digitos.length > 11 && digitos.startsWith('55') ? '+55 ' : '';
  const n = ddi ? digitos.slice(2) : digitos;
  if (n.length === 11) return `${ddi}(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `${ddi}(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return String(valor ?? '');
}

export const numeroBr = (n: number, casas = 1) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });

export const porcentagem = (n: number, casas = 1) => `${numeroBr(n, casas)}%`;

export const plural = (n: number, singular: string, pluralTexto = singular + 's') =>
  `${n} ${n === 1 ? singular : pluralTexto}`;

// Horas decimais em texto: 1.5 → "1 h 30 min"; 0 → "0 h".
export function horasBr(horas: number) {
  const total = Math.round(horas * 60);
  const h = Math.floor(total / 60);
  const min = total % 60;
  return min ? `${h} h ${min} min` : `${h} h`;
}

// Idade completa na data informada (padrão: hoje).
export function idadeEm(nascimento: string, hoje = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) return NaN;
  const [a, m, d] = nascimento.split('-').map(Number);
  const [ha, hm, hd] = hoje.split('-').map(Number);
  return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
}
