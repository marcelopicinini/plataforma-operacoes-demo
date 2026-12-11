import Moldura from "@/components/eficiencia/Moldura";
import GuardaRecurso from "@/components/layout/GuardaRecurso";
import AnaliseProducao from "@/components/eficiencia/AnaliseProducao";

export default function AnaliseProducaoPage() {
  return (
    <GuardaRecurso recurso="eficiencia.analise">
      <Moldura
        atual="/eficiencia/analise-producao"
        titulo="Análise de produção"
        descricao="O relatório de produção que antes vinha do BI, agora lido direto do ERP: o que entrou no estoque, o que se perdeu e por quê, por família e por OP."
      >
        <AnaliseProducao />
      </Moldura>
    </GuardaRecurso>
  );
}
