import { useEffect, useId, useState, useRef } from 'react';
import type { ReactNode, FormEvent } from 'react';
import { api } from './api';
import type { Registro, Dados } from '../src/banco';
import { avisoTelefone, normalizarTelefone } from '../src/telefone';
import { avisoNome, capitalizarNome, normalizarNome } from '../src/nome';
import { dataBr, telefoneBr } from '../src/formato';

export type Campo = {
  nome: string;
  rotulo: string;
  tipo?: 'area' | 'numero' | 'data' | 'hora' | 'multiplo' | 'telefone' | 'email';
  opcoes?: string[];
  // Opções oferecidas ao criar um registro (ex.: aula nova só nasce Agendada ou Reposição).
  opcoesNovas?: string[];
  fonte?: string;
  depende?: string;
  opcional?: boolean;
  minimo?: number;
  maximo?: number;
  passo?: number;
  inteiro?: boolean;
  // Valor inicial de um novo registro; função para valores calculados na abertura (ex.: hoje).
  inicial?: string | number | (() => string | number);
  nomePessoa?: boolean;
  obrigatorioQuando?: { campo: string; valores: string[] };
  // Obrigatoriedade calculada a partir do formulário (ex.: responsável quando menor de idade).
  obrigatorioSe?: (form: Dados) => boolean;
  // Campo exibido só quando faz sentido; oculto, não é enviado como obrigatório.
  mostrarQuando?: (form: Dados) => boolean;
  // Filtra as opções vindas da fonte (ex.: só aulas já realizadas).
  filtrarOpcao?: (ref: Referencia, form: Dados) => boolean;
  // Sugestões de preenchimento vindas de outro cadastro (nome dos registros), ex.: 'disciplinas'.
  sugestoesDe?: string;
  ajuda?: string;
};
export type Referencia = {
  id: string;
  nome?: string;
  data?: string;
  status?: string;
  alunoId?: string;
  professorId?: string;
  modalidade?: string;
  disciplina?: string;
  horarios?: Array<{ dia: number; inicio: string; fim: string }>;
  dados?: Dados;
};
type Props = {
  titulo: string;
  tipo: string;
  campos: Campo[];
  aviso?: string;
  // Textos específicos: botão de novo registro, lista vazia e confirmação de gravação.
  novo?: string;
  vazio?: string;
  salvo?: string;
  valoresIniciais?: Dados;
  ordenar?: (a: Registro, b: Registro) => number;
  // Ajusta outros campos quando um muda (ex.: modalidade herdada do aluno).
  aoMudar?: (campo: string, form: Dados, referencias: Record<string, Referencia[]>, anterior: Dados) => Dados;
  // Ajusta os dados antes de enviar; pode lançar Error com mensagem amigável.
  preparar?: (dados: Dados) => Dados;
  // Pergunta antes de salvar; devolve o texto da confirmação ou null.
  confirmar?: (dados: Dados, referencias: Record<string, Referencia[]>) => string | null;
  complementoFormulario?: (dados: Dados, referencias: Record<string, Referencia[]>) => ReactNode;
  acoes?: (r: Registro) => ReactNode;
  rodape?: (registros: Registro[], referencias: Record<string, Referencia[]>) => ReactNode;
};

const valorInicial = (c: Campo) =>
  (typeof c.inicial === 'function' ? c.inicial() : c.inicial) ?? c.opcoes?.[0] ?? '';

export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Troca o nome técnico do campo pelo rótulo nas mensagens do servidor.
export function traduzirErro(mensagem: string, campos: Campo[]) {
  return mensagem.replace(/(campo |em )([A-Za-z]\w*)/g, (trecho, prefixo: string, nome: string) => {
    const campo = campos.find((c) => c.nome === nome);
    return campo ? `${prefixo}"${campo.rotulo}"` : trecho;
  });
}

export default function Cadastro({
  titulo,
  tipo,
  campos,
  aviso,
  novo = 'Novo registro',
  vazio = 'Nenhum registro cadastrado.',
  salvo = 'Registro salvo.',
  acoes,
  rodape,
  ordenar,
  aoMudar,
  preparar,
  confirmar,
  valoresIniciais,
  complementoFormulario,
}: Props) {
  const [lista, setLista] = useState<Registro[]>([]);
  const [referencias, setReferencias] = useState<Record<string, Referencia[]>>({});
  const [form, setForm] = useState<Dados | null>(null);
  const [editando, setEditando] = useState<Registro | null>(null);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [busca, setBusca] = useState('');
  const salvando = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  const idBase = useId();
  const consulta = useRef(0);
  async function carregar() {
    const atual = ++consulta.current;
    setOcupado(true);
    setErro('');
    try {
      const fontes = [...new Set(campos.flatMap((c) => (c.fonte ? [c.fonte] : [])))];
      const relacionadas = fontes.filter(
        (f) => !['alunos', 'aulas', 'professores', 'pacotes', 'materiais'].includes(f),
      );
      const sugeridas = [...new Set(campos.flatMap((c) => (c.sugestoesDe ? [c.sugestoesDe] : [])))]
        .filter((f) => !relacionadas.includes(f));
      const [registros, referencias, listas, extras] = await Promise.all([
        api<Registro[]>(`/registros/${tipo}`),
        api<Record<string, Referencia[]>>('/referencias'),
        Promise.all(relacionadas.map((f) => api<Registro[]>(`/registros/${f}`))),
        // Sugestões são opcionais: sem permissão para o outro cadastro, ficam vazias.
        Promise.all(sugeridas.map((f) => api<Registro[]>(`/registros/${f}`).catch(() => []))),
      ]);
      if (atual !== consulta.current) return;
      relacionadas.forEach((fonte, i) => {
        referencias[fonte] = listas[i];
      });
      sugeridas.forEach((fonte, i) => {
        referencias[fonte] = extras[i];
      });
      setReferencias(referencias);
      setLista(registros);
    } catch (e) {
      if (atual === consulta.current) setErro((e as Error).message);
    } finally {
      if (atual === consulta.current && !salvando.current) setOcupado(false);
    }
  }
  useEffect(() => {
    void carregar();
    const atualizar = () => {
      void carregar();
    };
    window.addEventListener('cadastro-atualizado', atualizar);
    return () => window.removeEventListener('cadastro-atualizado', atualizar);
  }, [tipo]);
  function abrir(registro?: Registro) {
    setEditando(registro ?? null);
    setErro('');
    setMensagem('');
    setForm(registro ? { ...registro.dados } : Object.fromEntries(campos.map((c) => [c.nome, valorInicial(c)])));
  }
  useEffect(() => {
    if (valoresIniciais) {
      abrir();
      setForm({
        ...Object.fromEntries(campos.map((c) => [c.nome, valorInicial(c)])),
        ...valoresIniciais,
      });
    }
  }, [valoresIniciais]);
  // Leva o formulário para a vista ao abrir, inclusive quando aberto por outra parte da tela.
  const aberto = !!form;
  useEffect(() => {
    if (!aberto) return;
    const f = formulario.current;
    f?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    f?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
  }, [aberto, editando]);

  function opcoesDe(c: Campo, dados: Dados) {
    const lista = (referencias[c.fonte ?? ''] ?? []).filter(
      (r) =>
        (!c.depende ||
          (r.dados?.[c.depende] ?? (r as Record<string, unknown>)[c.depende]) === dados[c.depende]) &&
        r.id !== editando?.id &&
        (!c.filtrarOpcao || c.filtrarOpcao(r, dados) || String(dados[c.nome] ?? '').split(',').includes(r.id)),
    );
    // Aulas e outros itens datados aparecem em ordem cronológica.
    return lista.some((r) => r.data)
      ? [...lista].sort((a, b) => String(a.data ?? '').localeCompare(String(b.data ?? '')))
      : lista;
  }
  const visivel = (c: Campo, dados: Dados) => !c.mostrarQuando || c.mostrarQuando(dados);
  const obrigatorioDe = (c: Campo, dados: Dados) =>
    visivel(c, dados) &&
    (c.obrigatorioSe
      ? c.obrigatorioSe(dados)
      : c.obrigatorioQuando
        ? c.obrigatorioQuando.valores.includes(String(dados[c.obrigatorioQuando.campo] ?? ''))
        : !c.opcional);

  // Com uma única opção possível num campo obrigatório, ela já vem escolhida.
  function completar(dados: Dados) {
    let novo = dados;
    for (const c of campos) {
      if (!c.fonte || c.tipo === 'multiplo' || novo[c.nome] || !obrigatorioDe(c, novo)) continue;
      const opcoes = opcoesDe(c, novo);
      if (opcoes.length !== 1) continue;
      novo = { ...novo, [c.nome]: opcoes[0].id };
      if (aoMudar) novo = aoMudar(c.nome, novo, referencias, dados);
    }
    return novo;
  }
  useEffect(() => {
    if (!form || editando) return;
    const completo = completar(form);
    if (completo !== form) setForm(completo);
  }, [form, referencias]);

  function mudar(campo: Campo, valor: unknown) {
    setForm((anterior) => {
      let novo: Dados = { ...anterior, [campo.nome]: valor };
      for (const c of campos) if (c.depende === campo.nome) novo[c.nome] = '';
      if (aoMudar) novo = aoMudar(campo.nome, novo, referencias, anterior ?? {});
      return novo;
    });
  }
  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!form || ocupado || salvando.current) return;
    setErro('');
    setMensagem('');
    let dados: Dados = { ...form };
    try {
      for (const campo of campos) {
        const texto = String(dados[campo.nome] ?? '');
        const vazioOpcional = !obrigatorioDe(campo, dados) && texto.trim() === '';
        if (!visivel(campo, dados)) continue;
        if (campo.nomePessoa)
          dados[campo.nome] = vazioOpcional ? '' : capitalizarNome(normalizarNome(texto));
        else if (campo.tipo === 'numero')
          // Campo opcional vazio continua vazio; Number('') viraria 0.
          dados[campo.nome] = vazioOpcional ? '' : Number(texto);
        else if (campo.tipo === 'telefone')
          dados[campo.nome] = vazioOpcional ? '' : normalizarTelefone(texto);
        else if (campo.tipo === 'email') dados[campo.nome] = texto.trim().toLowerCase();
      }
      if (preparar) dados = preparar(dados);
    } catch (e) {
      setErro((e as Error).message);
      return;
    }
    const pergunta = confirmar?.(dados, referencias);
    if (pergunta && !window.confirm(pergunta)) return;
    salvando.current = true;
    setOcupado(true);
    try {
      await api(
        `/registros/${tipo}${editando ? `/${editando.id}` : ''}`,
        editando ? 'PUT' : 'POST',
        { dados, versao: editando?.versao },
      );
      setForm(null);
      await carregar();
      setMensagem(salvo);
      window.dispatchEvent(new Event('cadastro-atualizado'));
    } catch (e) {
      setErro(traduzirErro((e as Error).message, campos));
    } finally {
      salvando.current = false;
      setOcupado(false);
    }
  }
  function rotulo(ref: Referencia) {
    if (ref.nome) return ref.nome;
    if (ref.dados?.nome) return String(ref.dados.nome);
    const aluno = referencias.alunos?.find((a) => a.id === ref.alunoId);
    const quem = aluno?.nome ?? 'aluno removido';
    const situacao = ref.status && ref.status !== 'Agendada' ? ` (${ref.status.toLowerCase()})` : '';
    return ref.data ? `${dataBr(ref.data)} — ${quem}${situacao}` : quem;
  }
  function mostrar(c: Campo, valor: unknown) {
    if (c.fonte)
      return String(valor ?? '')
        .split(',')
        .filter(Boolean)
        .map((id) => {
          const ref = referencias[c.fonte!]?.find((r) => r.id === id);
          return ref ? rotulo(ref) : 'Indisponível';
        })
        .join(', ');
    if (c.tipo === 'data') return dataBr(valor);
    if (c.tipo === 'telefone') return telefoneBr(valor);
    if (c.tipo === 'numero' && typeof valor === 'number')
      return valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    return String(valor ?? '');
  }
  const normalizar = (v: string) =>
    v
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  const filtrados = lista.filter((r) =>
    normalizar(campos.map((c) => mostrar(c, r.dados[c.nome])).join(' ')).includes(
      normalizar(busca),
    ),
  );
  if (ordenar) filtrados.sort(ordenar);
  const colunas = campos.slice(0, 5);
  const curta = (c: Campo) => ['data', 'hora', 'numero', 'telefone'].includes(c.tipo ?? '');
  return (
    <div className="cadastro">
      <div className="cabecalho">
        <h3>{titulo}</h3>
        <button type="button" disabled={ocupado || !!form} onClick={() => abrir()}>
          {novo}
        </button>
      </div>
      {aviso && <p className="observacao">{aviso}</p>}
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      {mensagem && (
        <p role="status" className="sucesso">
          {mensagem}
        </p>
      )}
      {form && (
        <form onSubmit={salvar} ref={formulario}>
          <fieldset disabled={ocupado}>
            <legend>{editando ? `Editar: ${mostrar(campos[0], editando.dados[campos[0].nome]) || titulo}` : novo}</legend>
            <div className="campos">
              {campos.map((c) => {
                if (!visivel(c, form)) return null;
                const valor = String(form[c.nome] ?? '');
                const obrigatorio = obrigatorioDe(c, form);
                const opcoes = c.fonte ? opcoesDe(c, form) : [];
                const sugestoes = c.sugestoesDe
                  ? [...new Set((referencias[c.sugestoesDe] ?? []).map((r) => String(r.dados?.nome ?? r.nome ?? '')).filter(Boolean))]
                  : [];
                const listaId = sugestoes.length ? `${idBase}-${c.nome}-sugestoes` : undefined;
                const semOpcao =
                  c.fonte && opcoes.length === 0 && obrigatorio
                    ? c.depende && !form[c.depende]
                      ? `Escolha primeiro: ${campos.find((d) => d.nome === c.depende)?.rotulo ?? c.depende}.`
                      : `Ainda não há ${c.rotulo.toLowerCase()} para escolher. Cadastre primeiro na tela correspondente.`
                    : '';
                const ajudas = [
                  c.tipo === 'telefone' && avisoTelefone,
                  c.nomePessoa && avisoNome,
                  c.ajuda,
                  semOpcao,
                ].filter((t): t is string => !!t);
                const descricao = ajudas.length
                  ? ajudas.map((_, i) => `${idBase}-${c.nome}-ajuda-${i}`).join(' ')
                  : undefined;
                return (
                  <div className="campo" key={c.nome}>
                  <label>
                    <span>{c.rotulo}{obrigatorio && <span aria-hidden="true"> *</span>}</span>
                    {c.fonte || c.opcoes ? (
                      <select
                        aria-describedby={descricao}
                        required={obrigatorio}
                        multiple={c.tipo === 'multiplo'}
                        value={c.tipo === 'multiplo' ? valor.split(',').filter(Boolean) : valor}
                        onChange={(e) =>
                          mudar(
                            c,
                            c.tipo === 'multiplo'
                              ? Array.from(e.target.selectedOptions)
                                  .map((o) => o.value)
                                  .join(',')
                              : e.target.value,
                          )
                        }
                      >
                        {c.tipo !== 'multiplo' && <option value="">Selecione</option>}
                        {(!editando && c.opcoesNovas ? c.opcoesNovas : c.opcoes)?.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                        {opcoes.map((o) => (
                          <option key={o.id} value={o.id}>
                            {rotulo(o)}
                          </option>
                        ))}
                      </select>
                    ) : c.tipo === 'area' ? (
                      <textarea
                        aria-describedby={descricao}
                        required={obrigatorio}
                        maxLength={2000}
                        value={valor}
                        onChange={(e) => mudar(c, e.target.value)}
                      />
                    ) : (
                      <input
                        aria-describedby={descricao}
                        required={obrigatorio}
                        list={listaId}
                        type={
                          c.tipo === 'numero'
                            ? 'number'
                            : c.tipo === 'data'
                              ? 'date'
                              : c.tipo === 'hora'
                                ? 'time'
                                : c.tipo === 'telefone'
                                  ? 'tel'
                                  : c.tipo === 'email'
                                    ? 'email'
                                    : 'text'
                        }
                        autoComplete={c.tipo === 'email' ? 'email' : c.tipo === 'telefone' ? 'tel' : undefined}
                        min={c.tipo === 'numero' ? (c.minimo ?? 0) : undefined}
                        max={c.maximo}
                        step={
                          c.tipo === 'hora'
                            ? 60
                            : c.tipo === 'numero'
                              ? c.inteiro
                                ? 1
                                : (c.passo ?? 0.01)
                              : undefined
                        }
                        maxLength={2000}
                        value={valor}
                        onChange={(e) => {
                          if (c.tipo === 'telefone') {
                            try {
                              if (e.target.value.trim() || obrigatorio) normalizarTelefone(e.target.value);
                              e.target.setCustomValidity('');
                            } catch {
                              e.target.setCustomValidity(avisoTelefone);
                            }
                          }
                          mudar(c, e.target.value);
                        }}
                      />
                    )}
                  </label>
                  {listaId && (
                    <datalist id={listaId}>
                      {sugestoes.map((s) => <option key={s} value={s} />)}
                    </datalist>
                  )}
                  {ajudas.map((texto, i) => (
                    <small key={i} id={`${idBase}-${c.nome}-ajuda-${i}`}>{texto}</small>
                  ))}
                  </div>
                );
              })}
            </div>
            {complementoFormulario?.(form, referencias)}
            <div className="acoes">
              <button type="submit">{ocupado ? 'Salvando...' : 'Salvar'}</button>
              <button type="button" onClick={() => setForm(null)}>
                Cancelar
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {!!lista.length && (
        <div className="filtros">
          <label>
            Buscar
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </label>
          <button type="button" disabled={ocupado || !!form} onClick={() => void carregar()}>
            Atualizar
          </button>
        </div>
      )}
      {ocupado && <p role="status">Carregando...</p>}
      {!ocupado && !filtrados.length && (
        <p>{lista.length ? 'Nenhum resultado para esta busca.' : vazio}</p>
      )}
      {!!filtrados.length && (
        <div className="tabela">
          <table>
            <caption>{titulo}</caption>
            <thead>
              <tr>
                {colunas.map((c) => (
                  <th scope="col" key={c.nome}>{c.rotulo}</th>
                ))}
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((r) => {
                // Identifica a linha para leitores de tela: "Editar" sozinho não diz qual registro.
                const resumo = mostrar(campos[0], r.dados[campos[0].nome]) || 'registro';
                return (
                <tr key={r.id}>
                  {colunas.map((c, i) =>
                    i === 0 ? (
                      <th scope="row" key={c.nome} className={curta(c) ? 'curta' : undefined}>
                        {mostrar(c, r.dados[c.nome])}
                      </th>
                    ) : (
                      <td key={c.nome} className={curta(c) ? 'curta' : undefined}>{mostrar(c, r.dados[c.nome])}</td>
                    ),
                  )}
                  <td>
                    <div className="acoes" role="group" aria-label={`Ações: ${resumo}`}>
                      <button type="button" disabled={ocupado || !!form} onClick={() => abrir(r)}
                        aria-label={`Editar ${resumo}`}>
                        Editar
                      </button>
                      {acoes?.(r)}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {rodape?.(lista, referencias)}
    </div>
  );
}
