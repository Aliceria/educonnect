import Cadastro from './Cadastro';
import { aulaPassada } from './agenda/auxiliares';
import { plural, porcentagem } from '../src/formato';
export default function Presenca() {
  return (
    <>
      <h2>Controle de presença</h2>
      <Cadastro
        titulo="Frequência das aulas"
        tipo="presencas"
        novo="Registrar presença"
        vazio="Nenhuma presença registrada."
        salvo="Presença registrada."
        aviso="A presença atualiza a situação da aula e o saldo do pacote conforme a política de faltas e cancelamentos."
        campos={[
          {
            nome: 'aulaId',
            rotulo: 'Aula',
            fonte: 'aulas',
            // Só aulas que já começaram e não foram reagendadas.
            filtrarOpcao: (r) => aulaPassada(r) && r.status !== 'Reagendada',
            ajuda: 'Aparecem as aulas que já aconteceram.',
          },
          {
            nome: 'status',
            rotulo: 'Situação',
            opcoes: [
              'Presente',
              'Realizada',
              'Falta',
              'Falta justificada',
              'Falta do professor',
              'Cancelada pelo aluno',
              'Cancelada pelo professor',
              'Reagendada',
              'Reposição realizada',
            ],
          },
          {
            nome: 'justificativa',
            rotulo: 'Justificativa / observação',
            tipo: 'area',
            opcional: true,
            obrigatorioSe: (f) => f.status === 'Falta justificada',
          },
        ]}
        rodape={(lista, refs) => (
          <>
            <h3>Frequência por aluno</h3>
            <p>
              Cancelamentos, reagendamentos e faltas do professor ficam fora do cálculo. Faltas
              justificadas do aluno contam como falta.
            </p>
            {refs.alunos?.map((aluno) => {
              const registros = lista.filter((r) => r.dados.alunoId === aluno.id);
              const presentes = registros.filter((r) =>
                ['Presente', 'Realizada', 'Reposição realizada'].includes(String(r.dados.status)),
              ).length;
              const faltas = registros.filter((r) =>
                ['Falta', 'Falta justificada'].includes(String(r.dados.status)),
              ).length;
              return (
                <p key={aluno.id}>
                  {aluno.nome}:{' '}
                  {presentes + faltas
                    ? `${porcentagem((presentes / (presentes + faltas)) * 100)} (${plural(presentes, 'presença', 'presenças')}, ${plural(faltas, 'falta')})`
                    : 'sem registros'}
                </p>
              );
            })}
          </>
        )}
      />
    </>
  );
}
