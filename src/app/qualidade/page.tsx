"use client";

import CartaoDeAtalho from "@/components/layout/CartaoDeAtalho";
import ResumoQualidade from "@/components/qualidade/ResumoQualidade";
import AvisoSpecIlegivel from "@/components/qualidade/AvisoSpecIlegivel";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { apareceNaLista, filtrarPorAcesso } from "@/lib/perfil/visibilidade";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { GRADE } from "@/components/layout/Pagina";

const TELAS_DA_DEMO = new Set(["/qualidade/consulta", "/qualidade/controle", "/qualidade/graficos", "/qualidade/reclamacoes"]);

const areas = [
  {
    titulo: "Consulta de Resultados",
    descricao:
      "Todos os laudos num lugar só. Filtre por família, produto ou período e a média das amostras sai calculada.",
    caminho: "/qualidade/consulta",
    soEdicao: false,
  },
  {
    titulo: "Criar Teste Manual",
    descricao:
      "Criar um ensaio a partir do modelo da família e preencher os resultados (agora ou depois).",
    caminho: "/qualidade/novo-ensaio",
    soEdicao: true,
  },
  {
    titulo: "Importar Testes (Produção + Chegadas)",
    descricao:
      "Subir a planilha de entregas do PCP ou de recebimento de importados e criar os laudos com revisão.",
    caminho: "/qualidade/importar-entregas",
    soEdicao: true,
  },
  {
    titulo: "Criar/editar Modelos",
    descricao:
      "Montar o modelo padrão de ensaio de uma família: sequência de testes e especificações.",
    caminho: "/qualidade/novo-modelo",
    soEdicao: true,
  },
  {
    titulo: "Registro de Ensaios",
    descricao:
      "Onde cada amostra está guardada fisicamente, com o laudo e o resultado de cada uma.",
    caminho: "/qualidade/controle",
    soEdicao: false,
  },
  {
    titulo: "RCS · balanço de massas",
    descricao:
      "Material certificado RCS: os TCs de entrada lote a lote, o que foi reivindicado, a conversão peça → quilo do próprio TC, e o consumo e o saldo lidos do ERP.",
    caminho: "/qualidade/rcs",
    soEdicao: false,
  },

  {
    titulo: "Ficha técnica de produto",
    descricao:
      "Montar a ficha do laudo do lote piloto, de outra ficha ou do modelo; conferir com o modelo do CQ; o guia de cuidados dos materiais.",
    caminho: "/qualidade/fichas-tecnicas",
    soEdicao: false,
  },

  {
    titulo: "Auditorias internas",
    descricao:
      "Registrar cada constatação da auditoria pelo celular: área, máquina, o que foi visto, com quem foi tratado e o que ficou combinado.",
    caminho: "/qualidade/auditorias",
    soEdicao: false,
  },

  {
    titulo: "Catálogo de tipos de Ensaios",
    descricao:
      "Os ensaios que existem e como cada um é medido: escala, unidade e para onde é melhor.",
    caminho: "/qualidade/catalogo",
    soEdicao: true,
  },
  {
    titulo: "Gráficos/Comparativos de Resultados",
    descricao:
      "Compare produtos, famílias e laudos, veja a tendência de cada ensaio, a aprovação por família e quanto do que entra é testado.",
    caminho: "/qualidade/graficos",
    soEdicao: false,
  },
  {
    titulo: "Análise de Reprovações",
    descricao:
      "Onde mais reprova, por família e por fornecedor, e em qual teste a falha se repete.",
    caminho: "/qualidade/reprovacoes",
    soEdicao: false,
  },

  {
    titulo: "Reclamações de cliente",
    descricao:
      "Cada reclamação chega já rastreada: produto, nota fiscal, OP, data de produção, máquinas e o laudo daquele lote.",
    caminho: "/qualidade/reclamacoes",
    soEdicao: false,
  },

  {
    titulo: "Controle geral de documentação",
    descricao:
      "A lista mestra do SGQ: documentos ativos, revisão vigente, quando atualizar e quais cargos treinar.",
    caminho: "/qualidade/documentos",
    soEdicao: false,
  },
];

export default function QualidadeHome() {

  const { carregado, podeVer, podeEditar } = usePermissoes();
  const areasVisiveis = filtrarPorAcesso(areas.filter((a) => TELAS_DA_DEMO.has(a.caminho)), {
    carregado,
    podeVer,
    recursoDe: (a) => recursoIdPorCaminho(a.caminho),
  }).filter(
    (a) => !a.soEdicao || apareceNaLista(carregado, podeEditar(recursoIdPorCaminho(a.caminho)))
  );

  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Controle de Qualidade
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Laudos criados automaticamente a partir das OPs finalizadas, resultados num só lugar e análises que antes não existiam
          </p>
        </header>

        <ResumoQualidade />

        <AvisoSpecIlegivel />

        <section className={GRADE.atalhos}>
          {areasVisiveis.map((area) => (
            <CartaoDeAtalho key={area.caminho} caminho={area.caminho} titulo={area.titulo} descricao={area.descricao} />
          ))}
        </section>
      </div>
    </main>
  );
}
