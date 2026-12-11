import Moldura from "@/components/eficiencia/Moldura";
import MetasEConferencia from "@/components/eficiencia/vivo/MetasEConferencia";

export default function MetasPage() {
  return (
    <Moldura
      atual="/eficiencia/metas"
      titulo="Metas de tempo"
      descricao="Os tempos padrão que cada máquina tem como meta. A engenharia os atualiza aqui de forma simples e rápida sempre que uma nova meta é alcançada, cadastro que no ERP era trabalhoso de manter. O painel da planta e a Gestão à vista usam estes tempos para calcular a meta do dia."
    >
      <MetasEConferencia />
    </Moldura>
  );
}
