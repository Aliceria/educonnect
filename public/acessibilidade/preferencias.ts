// Preferências de acessibilidade: contraste, tamanho do texto e leitura em voz.
// As funções de cálculo são puras (testáveis no Node); as de aplicação usam o navegador.

export const niveisContraste = ['padrao', 'reforcado', 'alto'] as const;
export type NivelContraste = (typeof niveisContraste)[number];
export type EsquemaAltoContraste = 'escuro' | 'claro';

export const nomesContraste: Record<NivelContraste, string> = {
  padrao: 'Padrão',
  reforcado: 'Reforçado',
  alto: 'Alto contraste',
};

// Escalas de texto em relação ao tamanho padrão (100%). 200% atende ao critério 1.4.4 da WCAG.
export const escalasTexto = [0.9, 1, 1.15, 1.3, 1.5, 1.75, 2] as const;

export type Preferencias = {
  contraste: NivelContraste;
  esquema: EsquemaAltoContraste;
  escala: number;
  leitura: boolean;
};

export const padrao: Preferencias = { contraste: 'padrao', esquema: 'escuro', escala: 1, leitura: false };
export const chaveArmazenamento = 'educonnect:acessibilidade';

export function normalizar(valor: unknown, preferirContraste = false): Preferencias {
  const dados = valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : {};
  const contraste = niveisContraste.find(n => n === dados.contraste) ??
    (preferirContraste ? 'reforcado' : padrao.contraste);
  const esquema = dados.esquema === 'claro' ? 'claro' : 'escuro';
  const escala = escalasTexto.find(e => e === dados.escala) ?? padrao.escala;
  return { contraste, esquema, escala, leitura: dados.leitura === true };
}

export function mudarContraste(atual: NivelContraste, direcao: 1 | -1): NivelContraste {
  const indice = niveisContraste.indexOf(atual) + direcao;
  return niveisContraste[Math.min(niveisContraste.length - 1, Math.max(0, indice))];
}

export function mudarEscala(atual: number, direcao: 1 | -1): number {
  const indice = escalasTexto.findIndex(e => e === atual);
  const proximo = (indice < 0 ? escalasTexto.indexOf(1) : indice) + direcao;
  return escalasTexto[Math.min(escalasTexto.length - 1, Math.max(0, proximo))];
}

export const percentual = (escala: number) => `${Math.round(escala * 100)}%`;

export function descreverContraste(p: Preferencias) {
  return p.contraste === 'alto'
    ? `${nomesContraste.alto} ${p.esquema === 'escuro' ? 'escuro' : 'claro'}`
    : nomesContraste[p.contraste];
}

export function lerPreferencias(): Preferencias {
  let salvo: unknown;
  try {
    salvo = JSON.parse(localStorage.getItem(chaveArmazenamento) ?? 'null');
  } catch {
    salvo = null;
  }
  // Sem escolha salva, respeita o pedido de mais contraste do sistema operacional.
  const sistemaPedeContraste = typeof matchMedia === 'function' && matchMedia('(prefers-contrast: more)').matches;
  return normalizar(salvo, salvo === null && sistemaPedeContraste);
}

export function salvarPreferencias(p: Preferencias) {
  try {
    localStorage.setItem(chaveArmazenamento, JSON.stringify(p));
  } catch {
    /* Armazenamento indisponível: a preferência vale até fechar a página. */
  }
}

// Aplica no elemento <html>: o CSS reage aos atributos e à variável de escala.
export function aplicarPreferencias(p: Preferencias, raiz: HTMLElement = document.documentElement) {
  raiz.dataset.contraste = p.contraste;
  raiz.dataset.esquema = p.esquema;
  raiz.style.setProperty('--escala-texto', String(p.escala));
}
