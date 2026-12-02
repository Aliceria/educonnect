import { useEffect, useId, useRef, useState } from 'react';
import {
  aplicarPreferencias, descreverContraste, escalasTexto, lerPreferencias, mudarContraste,
  mudarEscala, padrao, percentual, salvarPreferencias,
} from './preferencias';
import type { EsquemaAltoContraste, Preferencias } from './preferencias';
import { descreverElemento, falar, lerConteudo, pararFala, seletorDescrevivel, vozDisponivel } from './leitor';

const atalhos = [
  ['Alt + Shift + A', 'abrir ou fechar este painel'],
  ['Alt + Shift + C', 'ativar ou desativar o alto contraste'],
  ['Alt + Shift + ↑ / ↓', 'aumentar ou diminuir o texto'],
  ['Alt + Shift + L', 'ativar ou desativar a leitura em voz'],
] as const;

// Painel de acessibilidade: contraste, tamanho do texto e leitura em voz (Talking).
// Fica no cabeçalho de todas as telas; as preferências valem para todos os módulos e ficam salvas no navegador.
export default function Acessibilidade() {
  const [prefs, setPrefs] = useState<Preferencias>(lerPreferencias);
  const [aberto, setAberto] = useState(false);
  const [anuncio, setAnuncio] = useState('');
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const id = useId();
  const temVoz = vozDisponivel();

  useEffect(() => {
    aplicarPreferencias(prefs);
    salvarPreferencias(prefs);
  }, [prefs]);

  function alterar(novo: Preferencias, mensagem: string) {
    setPrefs(novo);
    // Limpa antes para que leitores de tela anunciem mensagens repetidas.
    setAnuncio('');
    requestAnimationFrame(() => setAnuncio(mensagem));
    if (novo.leitura || prefs.leitura) falar(mensagem);
  }
  const contraste = (direcao: 1 | -1) => {
    const nivel = { ...prefs, contraste: mudarContraste(prefs.contraste, direcao) };
    alterar(nivel, `Contraste: ${descreverContraste(nivel)}.`);
  };
  const altoContraste = () => {
    const nivel = { ...prefs, contraste: prefs.contraste === 'alto' ? 'padrao' as const : 'alto' as const };
    alterar(nivel, nivel.contraste === 'alto' ? `${descreverContraste(nivel)} ativado.` : 'Alto contraste desativado.');
  };
  const esquema = (valor: EsquemaAltoContraste) => {
    const nivel = { ...prefs, esquema: valor, contraste: 'alto' as const };
    alterar(nivel, `${descreverContraste(nivel)} ativado.`);
  };
  const texto = (direcao: 1 | -1 | 0) => {
    const escala = direcao === 0 ? 1 : mudarEscala(prefs.escala, direcao);
    alterar({ ...prefs, escala }, `Tamanho do texto: ${percentual(escala)}.`);
  };
  const leitura = () => {
    if (!temVoz) return;
    const ligada = !prefs.leitura;
    if (!ligada) pararFala();
    alterar({ ...prefs, leitura: ligada }, ligada
      ? 'Leitura em voz ativada. Os elementos serão descritos ao receber foco ou ao passar o mouse.'
      : 'Leitura em voz desativada.');
  };

  // Atalhos de teclado globais. e.code mantém as teclas iguais em qualquer layout.
  const acoes = useRef({ contraste, altoContraste, texto, leitura });
  acoes.current = { contraste, altoContraste, texto, leitura };
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      const mapa: Record<string, () => void> = {
        KeyA: () => setAberto(a => !a),
        KeyC: () => acoes.current.altoContraste(),
        KeyL: () => acoes.current.leitura(),
        ArrowUp: () => acoes.current.texto(1),
        ArrowDown: () => acoes.current.texto(-1),
      };
      if (mapa[e.code]) {
        e.preventDefault();
        mapa[e.code]();
      }
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  // Leitura em voz: descreve o que recebe foco (teclado) ou fica sob o ponteiro.
  useEffect(() => {
    if (!prefs.leitura || !temVoz) return;
    let ultimo: Element | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const descrever = (alvo: Element | null) => {
      if (!alvo || alvo === ultimo) return;
      const texto = descreverElemento(alvo);
      if (!texto) return;
      ultimo = alvo;
      falar(texto);
    };
    const foco = (e: FocusEvent) => {
      clearTimeout(espera);
      if (e.target instanceof Element && e.target !== document.body) descrever(e.target);
    };
    const ponteiro = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
      const alvo = e.target.closest(seletorDescrevivel);
      clearTimeout(espera);
      espera = setTimeout(() => descrever(alvo), 350);
    };
    const mudanca = (e: Event) => {
      if (e.target instanceof Element) {
        ultimo = null;
        descrever(e.target);
      }
    };
    document.addEventListener('focusin', foco);
    document.addEventListener('pointerover', ponteiro);
    document.addEventListener('change', mudanca);
    return () => {
      clearTimeout(espera);
      document.removeEventListener('focusin', foco);
      document.removeEventListener('pointerover', ponteiro);
      document.removeEventListener('change', mudanca);
      pararFala();
    };
  }, [prefs.leitura, temVoz]);

  // Ao abrir, leva o foco ao painel (útil quando aberto pelo atalho, longe do botão).
  // Fecha com Esc ou clique fora, devolvendo o foco ao botão.
  useEffect(() => {
    if (!aberto) return;
    painel.current?.querySelector<HTMLElement>('h2')?.focus();
    const fora = (e: PointerEvent) => {
      if (!painel.current?.contains(e.target as Node) && !botao.current?.contains(e.target as Node))
        setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);
  function fechar() {
    setAberto(false);
    botao.current?.focus();
  }

  const minimo = prefs.escala === escalasTexto[0];
  const maximo = prefs.escala === escalasTexto[escalasTexto.length - 1];
  return (
    <div className="acessibilidade" onKeyDown={e => {
      if (e.key === 'Escape' && aberto) { e.stopPropagation(); fechar(); }
    }}>
      <button ref={botao} type="button" className="acessibilidade-botao" aria-expanded={aberto}
        aria-controls={id} aria-keyshortcuts="Alt+Shift+A" onClick={() => setAberto(!aberto)}>
        <span aria-hidden="true" className="acessibilidade-icone">Aa</span> Acessibilidade
      </button>
      <p className="somente-leitor" role="status" aria-live="polite">{anuncio}</p>
      {aberto && (
        <div ref={painel} id={id} className="acessibilidade-painel" role="region" aria-label="Opções de acessibilidade">
          <div className="acessibilidade-cabecalho">
            <h2 tabIndex={-1}>Acessibilidade</h2>
            <button type="button" onClick={fechar}>Fechar</button>
          </div>

          <fieldset>
            <legend>Contraste</legend>
            <p className="acessibilidade-valor" aria-live="off">Atual: <strong>{descreverContraste(prefs)}</strong></p>
            <div className="acessibilidade-grupo">
              <button type="button" onClick={() => contraste(-1)} disabled={prefs.contraste === 'padrao'}>
                Diminuir contraste
              </button>
              <button type="button" onClick={() => contraste(1)} disabled={prefs.contraste === 'alto'}>
                Aumentar contraste
              </button>
            </div>
            <button type="button" className="acessibilidade-alternar" aria-pressed={prefs.contraste === 'alto'}
              aria-keyshortcuts="Alt+Shift+C" onClick={altoContraste}>
              Alto contraste
            </button>
            <div className="acessibilidade-esquema" role="radiogroup" aria-label="Cores do alto contraste">
              {(['escuro', 'claro'] as const).map(valor => (
                <label key={valor}>
                  <input type="radio" name={`${id}-esquema`} checked={prefs.esquema === valor}
                    onChange={() => esquema(valor)} />
                  {valor === 'escuro' ? 'Fundo preto, texto claro' : 'Fundo branco, texto preto'}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Tamanho do texto</legend>
            <p className="acessibilidade-valor">Atual: <strong>{percentual(prefs.escala)}</strong></p>
            <div className="acessibilidade-grupo">
              <button type="button" onClick={() => texto(-1)} disabled={minimo}
                aria-label="Diminuir o tamanho do texto" aria-keyshortcuts="Alt+Shift+ArrowDown">A−</button>
              <button type="button" onClick={() => texto(0)} disabled={prefs.escala === 1}
                aria-label="Tamanho padrão do texto">A</button>
              <button type="button" onClick={() => texto(1)} disabled={maximo}
                aria-label="Aumentar o tamanho do texto" aria-keyshortcuts="Alt+Shift+ArrowUp">A+</button>
            </div>
          </fieldset>

          <fieldset>
            <legend>Leitura em voz (Talking)</legend>
            {temVoz ? (
              <>
                <button type="button" className="acessibilidade-alternar" aria-pressed={prefs.leitura}
                  aria-keyshortcuts="Alt+Shift+L" onClick={leitura}>
                  Descrever elementos em voz alta
                </button>
                <small>Fala o tipo, o nome e o estado do botão, link, campo ou texto que recebe foco ou fica sob o mouse.</small>
                <div className="acessibilidade-grupo">
                  <button type="button"
                    onClick={() => lerConteudo(document.getElementById('conteudo') ?? document.querySelector('main'))}>
                    Ler conteúdo da página
                  </button>
                  <button type="button" onClick={pararFala}>Parar leitura</button>
                </div>
              </>
            ) : (
              <p>Este navegador não oferece síntese de voz. Use um leitor de tela, como NVDA ou o Narrador do Windows.</p>
            )}
          </fieldset>

          <details>
            <summary>Atalhos de teclado</summary>
            <dl className="acessibilidade-atalhos">
              {atalhos.map(([teclas, acao]) => (
                <div key={teclas}><dt><kbd>{teclas}</kbd></dt><dd>{acao}</dd></div>
              ))}
            </dl>
          </details>

          <button type="button" onClick={() => {
            pararFala();
            alterar({ ...padrao }, 'Preferências de acessibilidade restauradas.');
          }}>
            Restaurar padrão
          </button>
        </div>
      )}
    </div>
  );
}
