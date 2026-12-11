"use client";

import CartaoDeAtalho from "@/components/layout/CartaoDeAtalho";
import ResumoManutencao from "@/components/manutencao/ResumoManutencao";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { GRADE } from "@/components/layout/Pagina";

const areas = [
  { titulo: "Abertura de chamados", descricao: "Qualquer pessoa da fábrica pede manutenção pelo celular, sem login e sem papel. O chamado já chega à equipe com máquina, setor e urgência.", caminho: "/abrir" },
  { titulo: "Controle de atividades", descricao: "A fila do dia da equipe: corretivas, melhorias e as preventivas do mês, com quem assumiu e o que está travado.", caminho: "/manutencao/tecnico" },
  { titulo: "Minhas pendências", descricao: "Cada técnico vê só o que está com ele, do mais urgente para o menos urgente.", caminho: "/manutencao/pendencias" },
  { titulo: "Minhas solicitações", descricao: "Quem abriu um chamado acompanha o andamento sem precisar ligar para a manutenção.", caminho: "/manutencao/solicitacoes" },
  { titulo: "Plano anual de preventivas", descricao: "Quais preventivas cada máquina tem e em que meses. No início de cada mês a lista é gerada sozinha nas pendências da equipe.", caminho: "/manutencao/plano" },
  { titulo: "Indicadores da manutenção", descricao: "Chamados abertos e atrasados, carga por técnico e os equipamentos que mais dão trabalho, prontos para a reunião.", caminho: "/manutencao/painel" },
  { titulo: "Confiabilidade das máquinas", descricao: "MTBF (de quanto em quanto tempo cada máquina falha) e MTTR (quanto leva para voltar), calculados com as horas reais de produção.", caminho: "/manutencao/confiabilidade" },
  { titulo: "Planejamento da parada geral", descricao: "As demandas da parada de fim de ano com custo, investimento e agenda num lugar só.", caminho: "/manutencao/parada" },
  { titulo: "Conformidade NR", descricao: "Adequação às normas de segurança por máquina e por risco, com pendências, plano de ação, orçamentos e evidência do que foi feito.", caminho: "/manutencao/nr" },
  { titulo: "Cadastros", descricao: "Equipe e equipamentos cadastrados uma vez e usados por todas as telas do módulo.", caminho: "/manutencao/cadastros" },
];

export default function ManutencaoHome() {
  const { podeVer, carregado } = usePermissoes();

  const visiveis = filtrarPorAcesso(areas, {
    carregado,
    podeVer,
    recursoDe: (a) => recursoIdPorCaminho(a.caminho),
  });

  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Manutenção
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Do pedido de manutenção feito no celular à preventiva gerada sozinha no início do mês, com indicadores e conformidade às normas de segurança
          </p>
        </header>

        <ResumoManutencao />

        <section className={GRADE.atalhos}>
          {visiveis.map((area) => (
            <CartaoDeAtalho key={area.caminho} caminho={area.caminho} titulo={area.titulo} descricao={area.descricao} />
          ))}
        </section>
      </div>
    </main>
  );
}
