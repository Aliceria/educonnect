export const avisoNome = 'Informe um nome com letras; espaços, acentos, hífens e apóstrofos são permitidos.';

export function normalizarNome(valor: string): string {
  const nome = valor.normalize('NFC').trim().replace(/ +/g, ' ');
  if (nome.length > 150 || !/^\p{L}[\p{L}\p{M}]*(?:[ '\u2019-]\p{L}[\p{L}\p{M}]*)*$/u.test(nome))
    throw new Error(avisoNome);
  return nome;
}

const particulas = new Set(['da', 'das', 'de', 'do', 'dos', 'e', 'di', 'du', 'van', 'von']);

// "ana DA silva" → "Ana da Silva". Palavras com maiúsculas e minúsculas misturadas
// (ex.: "McDonald") ficam como foram digitadas.
export function capitalizarNome(nome: string): string {
  return nome
    .split(' ')
    .map((palavra, i) => {
      const misturada = palavra !== palavra.toLowerCase() && palavra !== palavra.toUpperCase();
      if (misturada) return palavra;
      const minuscula = palavra.toLocaleLowerCase('pt-BR');
      if (i > 0 && particulas.has(minuscula)) return minuscula;
      return minuscula.replace(/(^|[-'’])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toLocaleUpperCase('pt-BR'));
    })
    .join(' ');
}
