import Cadastro, { hoje } from './Cadastro';
import { aulaAtiva } from './agenda/auxiliares';
import { dataBr } from '../src/formato';
import type { Registro } from '../src/banco';

function GraficoEvolucao({ registros }: { registros: Registro[] }) {
  const avaliacoes = registros
    .filter((registro) => {
      const nota = registro.dados.nota;
      return nota !== '' && nota !== undefined && nota !== null && Number.isFinite(Number(nota));
    })
    .sort((a, b) => String(a.dados.data ?? '').localeCompare(String(b.dados.data ?? '')))
    .slice(-10);

  return (
    <section className="cadastro">
      <h3>Notas registradas no acompanhamento</h3>
      {!avaliacoes.length ? (
        <p>As notas são lançadas em Avaliações e a frequência em Presença; os relatórios reúnem tudo por aluno.</p>
      ) : (
        <>
          <p>Últimos {avaliacoes.length} registros com nota.</p>
          <div
            className="acompanhamento-grafico"
            role="img"
            aria-label={`Gráfico das últimas notas de zero a dez: ${avaliacoes.map((r) => `${String(r.dados.disciplina ?? '')} ${dataBr(String(r.dados.data ?? '').slice(0, 10))} nota ${Math.min(10, Math.max(0, Number(r.dados.nota))).toLocaleString('pt-BR')}`).join('; ')}.`}
          >
            {avaliacoes.map((registro) => {
              const nota = Math.min(10, Math.max(0, Number(registro.dados.nota)));
              return (
                <div className="acompanhamento-grafico-item" key={registro.id}>
                  <strong>{nota.toLocaleString('pt-BR')}</strong>
                  <div
                    className={nota >= 6 ? 'acompanhamento-barra aprovado' : 'acompanhamento-barra'}
                    style={{ height: `${Math.max(4, nota * 14)}px` }}
                    title={`Nota ${nota}`}
                  />
                  <small>{dataBr(String(registro.dados.data ?? '').slice(0, 10))}</small>
                  <small>{String(registro.dados.disciplina ?? '')}</small>
                </div>
              );
            })}
          </div>
          <p className="observacao">
            O gráfico é apenas visual; os critérios de aprovação seguem as regras da instituição.
          </p>
        </>
      )}
    </section>
  );
}

export default function Acompanhamento() {
  return (
    <>
      <h2>Acompanhamento pedagógico</h2>
      <p>Registre a evolução e as metas de cada aluno. Notas ficam em Avaliações e a frequência em Presença.</p>

      <Cadastro
        titulo="Evolução do aluno"
        tipo="acompanhamentos"
        novo="Novo acompanhamento"
        vazio="Nenhum acompanhamento registrado."
        salvo="Acompanhamento salvo."
        campos={[
          { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos' },
          {
            nome: 'aulaId',
            rotulo: 'Aula relacionada',
            fonte: 'aulas',
            depende: 'alunoId',
            opcional: true,
            filtrarOpcao: aulaAtiva,
          },
          { nome: 'data', rotulo: 'Data do acompanhamento', tipo: 'data', inicial: hoje },
          {
            nome: 'tipo',
            rotulo: 'Tipo de acompanhamento',
            opcoes: ['Diagnóstico inicial', 'Evolução'],
            inicial: 'Evolução',
          },
          { nome: 'disciplina', rotulo: 'Disciplina', opcional: true },
          // Nota e frequência ficam em Avaliações e Presença; aqui aparecem só em registros antigos.
          { nome: 'avaliacao', rotulo: 'Nome da avaliação', opcional: true, mostrarQuando: (f) => !!f.avaliacao },
          {
            mostrarQuando: (f) => f.nota !== '' && f.nota !== undefined && f.nota !== null,
            nome: 'nota',
            rotulo: 'Nota (0 a 10)',
            tipo: 'numero',
            minimo: 0,
            maximo: 10,
            passo: 0.1,
            opcional: true,
          },
          {
            nome: 'frequencia',
            rotulo: 'Frequência',
            opcoes: ['Não se aplica', 'Presente', 'Falta', 'Falta justificada'],
            inicial: 'Não se aplica',
            mostrarQuando: (f) => !!f.frequencia && f.frequencia !== 'Não se aplica',
          },
          { nome: 'evolucao', rotulo: 'Evolução e resultados observados', tipo: 'area' },
          { nome: 'pontosFortes', rotulo: 'Pontos fortes do aluno', tipo: 'area', opcional: true },
          {
            nome: 'dificuldades',
            rotulo: 'Conteúdos e habilidades com dificuldade',
            tipo: 'area',
            opcional: true,
          },
          {
            nome: 'meta',
            rotulo: 'Meta do período',
            tipo: 'area',
            opcional: true,
            ajuda: 'Resultado maior a alcançar, com prazo. Ex.: tirar 7 na prova de frações do bimestre.',
          },
          {
            nome: 'objetivo',
            rotulo: 'Próximo passo para a meta',
            tipo: 'area',
            opcional: true,
            ajuda: 'O que trabalhar agora para chegar lá. Ex.: somar frações com denominadores diferentes.',
          },
          {
            nome: 'progressoMeta',
            rotulo: 'Progresso da meta (%)',
            tipo: 'numero',
            minimo: 0,
            maximo: 100,
            passo: 1,
            opcional: true,
          },
          { nome: 'retomar', rotulo: 'Ações para a próxima aula', tipo: 'area', opcional: true },
        ]}
        rodape={(registros) => <GraficoEvolucao registros={registros} />}
      />

      <Cadastro
        titulo="Necessidades educacionais"
        tipo="necessidades"
        novo="Nova necessidade"
        vazio="Nenhuma necessidade educacional registrada."
        salvo="Necessidade salva."
        aviso="Registre somente informações relevantes ao acompanhamento pedagógico."
        campos={[
          { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos' },
          { nome: 'adaptacao', rotulo: 'Adaptação pedagógica necessária', tipo: 'area' },
          { nome: 'descricao', rotulo: 'Descrição / diagnóstico informado', tipo: 'area', opcional: true },
          {
            nome: 'informacao',
            rotulo: 'Informação complementar e origem',
            tipo: 'area',
            opcional: true,
          },
        ]}
      />
    </>
  );
}
