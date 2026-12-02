// Recurso "Talking": descreve em voz alta o elemento em foco ou sob o ponteiro e lê o conteúdo da página.
// Usa a síntese de voz do navegador (Web Speech API), sem serviços externos.

const tiposCampo: Record<string, string> = {
  checkbox: 'Caixa de seleção',
  radio: 'Opção',
  email: 'Campo de e-mail',
  tel: 'Campo de telefone',
  search: 'Campo de pesquisa',
  password: 'Campo de senha',
  number: 'Campo numérico',
  date: 'Campo de data',
  time: 'Campo de horário',
  url: 'Campo de endereço web',
  file: 'Seleção de arquivo',
};

const papeis: Record<string, string> = {
  button: 'Botão',
  link: 'Link',
  img: 'Imagem',
  navigation: 'Menu de navegação',
  dialog: 'Painel',
  region: 'Região',
  status: 'Aviso',
  alert: 'Alerta',
  checkbox: 'Caixa de seleção',
  tab: 'Aba',
};

// Elementos que o leitor descreve quando o ponteiro passa sobre eles.
export const seletorDescrevivel = [
  'button', 'a[href]', 'input', 'select', 'textarea', 'summary', '[role]', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'img', 'svg[role="img"]', 'th', 'td', 'li', 'label', 'p', 'dt', 'dd', 'legend', 'caption',
].join(',');

const limpar = (texto: string) => texto.replace(/\s+/g, ' ').trim();

function textoSemControles(elemento: Element) {
  const copia = elemento.cloneNode(true) as Element;
  copia.querySelectorAll('input, select, textarea, button, small, [aria-hidden="true"]').forEach(n => n.remove());
  return limpar(copia.textContent ?? '');
}

export function nomeAcessivel(elemento: Element): string {
  const rotulado = elemento.getAttribute('aria-labelledby');
  if (rotulado) {
    const texto = rotulado.split(/\s+/)
      .map(id => elemento.ownerDocument.getElementById(id)?.textContent ?? '').join(' ');
    if (limpar(texto)) return limpar(texto);
  }
  const rotulo = elemento.getAttribute('aria-label');
  if (rotulo && limpar(rotulo)) return limpar(rotulo);
  if (elemento instanceof HTMLInputElement || elemento instanceof HTMLSelectElement ||
      elemento instanceof HTMLTextAreaElement) {
    const textos = [...(elemento.labels ?? [])].map(textoSemControles).filter(Boolean);
    if (textos.length) return textos.join(' ');
    if (elemento.getAttribute('placeholder')) return limpar(elemento.getAttribute('placeholder')!);
  }
  if (elemento instanceof HTMLImageElement) return limpar(elemento.alt);
  // Ignora partes decorativas (aria-hidden), como o ícone "Aa" do botão de acessibilidade.
  const copia = elemento.cloneNode(true) as Element;
  copia.querySelectorAll('[aria-hidden="true"]').forEach(n => n.remove());
  const titulo = elemento.getAttribute('title');
  return limpar(copia.textContent ?? '') || limpar(titulo ?? '');
}

function papel(elemento: Element): string {
  const role = elemento.getAttribute('role');
  if (role && papeis[role]) return papeis[role];
  const tag = elemento.tagName.toLowerCase();
  if (elemento instanceof HTMLInputElement) return tiposCampo[elemento.type] ?? 'Campo de texto';
  if (elemento instanceof HTMLSelectElement)
    return elemento.multiple ? 'Lista de múltipla escolha' : 'Lista de seleção';
  if (/^h[1-6]$/.test(tag)) return `Título nível ${tag[1]}`;
  return ({ button: 'Botão', a: 'Link', textarea: 'Área de texto', summary: 'Expansor',
    img: 'Imagem', nav: 'Menu de navegação', table: 'Tabela', th: 'Cabeçalho de coluna',
    td: 'Célula', li: 'Item de lista', caption: 'Título da tabela', legend: 'Grupo' } as Record<string, string>)[tag] ?? '';
}

function estados(elemento: Element): string[] {
  const lista: string[] = [];
  if (elemento.getAttribute('aria-current') === 'page') lista.push('página atual');
  const pressionado = elemento.getAttribute('aria-pressed');
  if (pressionado) lista.push(pressionado === 'true' ? 'ativado' : 'desativado');
  const expandido = elemento.getAttribute('aria-expanded') ??
    (elemento instanceof HTMLElement && elemento.tagName === 'SUMMARY'
      ? String((elemento.parentElement as HTMLDetailsElement | null)?.open ?? false) : null);
  if (expandido) lista.push(expandido === 'true' ? 'expandido' : 'recolhido');
  if ((elemento as HTMLInputElement).required) lista.push('obrigatório');
  if ((elemento as HTMLButtonElement).disabled || elemento.getAttribute('aria-disabled') === 'true')
    lista.push('indisponível');
  if (elemento instanceof HTMLInputElement) {
    if (['checkbox', 'radio'].includes(elemento.type)) lista.push(elemento.checked ? 'marcado' : 'desmarcado');
    else if (elemento.type === 'password') lista.push(elemento.value ? 'preenchido' : 'vazio');
    else if (elemento.type !== 'file') lista.push(elemento.value ? `valor ${elemento.value}` : 'vazio');
  } else if (elemento instanceof HTMLTextAreaElement) {
    lista.push(elemento.value ? `valor ${elemento.value.slice(0, 120)}` : 'vazio');
  } else if (elemento instanceof HTMLSelectElement) {
    const escolhidos = [...elemento.selectedOptions].map(o => limpar(o.text)).filter(Boolean);
    lista.push(escolhidos.length ? `selecionado ${escolhidos.join(', ')}` : 'nada selecionado');
  }
  return lista;
}

// Frase falada: papel, nome e estado. Ex.: "Botão, Salvar" ou "Campo de e-mail, E-mail, obrigatório, vazio".
export function descreverElemento(elemento: Element): string {
  const alvo = elemento instanceof HTMLLabelElement && elemento.control ? elemento.control : elemento;
  return [papel(alvo), nomeAcessivel(alvo), ...estados(alvo)].filter(Boolean).join(', ').slice(0, 400);
}

export const vozDisponivel = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

function vozPortugues() {
  const vozes = speechSynthesis.getVoices();
  return vozes.find(v => v.lang === 'pt-BR') ?? vozes.find(v => v.lang.startsWith('pt'));
}

// Divide textos longos: alguns navegadores interrompem falas muito extensas.
export function dividirTexto(texto: string, limite = 220): string[] {
  const partes: string[] = [];
  const juntar = (pedaco: string) => {
    if (partes.length && partes[partes.length - 1].length + pedaco.length < limite)
      partes[partes.length - 1] += ' ' + pedaco;
    else partes.push(pedaco);
  };
  for (const frase of limpar(texto).split(/(?<=[.!?:;])\s+/)) {
    let resto = frase;
    // Corta no último espaço antes do limite, para não partir palavras ao meio.
    while (resto.length > limite) {
      const espaco = resto.lastIndexOf(' ', limite);
      const corte = espaco > 0 ? espaco : limite;
      juntar(resto.slice(0, corte).trim());
      resto = resto.slice(corte).trim();
    }
    if (resto) juntar(resto);
  }
  return partes;
}

export function falar(texto: string) {
  if (!vozDisponivel() || !texto.trim()) return;
  speechSynthesis.cancel();
  const voz = vozPortugues();
  for (const parte of dividirTexto(texto)) {
    const fala = new SpeechSynthesisUtterance(parte);
    fala.lang = 'pt-BR';
    if (voz) fala.voice = voz;
    speechSynthesis.speak(fala);
  }
}

export function pararFala() {
  if (vozDisponivel()) speechSynthesis.cancel();
}

// Lê o conteúdo visível da área principal, ignorando trechos ocultos.
export function lerConteudo(raiz: HTMLElement | null) {
  if (!raiz) return;
  falar(raiz.innerText);
}
