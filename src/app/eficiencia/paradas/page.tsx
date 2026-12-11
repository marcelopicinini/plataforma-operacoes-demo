import Moldura from "@/components/eficiencia/Moldura";
import ParadasVivo from "@/components/eficiencia/vivo/ParadasVivo";

export default function ParadasPage() {
  return (
    <Moldura
      atual="/eficiencia/paradas"
      titulo="Paradas"
      descricao="Pareto das paradas por máquina: quanto do tempo da linha cada motivo consome, quantas vezes acontece e quanto dura cada ocorrência. Paradas raras mas longas também aparecem, porque pedem um plano de engenharia e não uma ação do turno."
    >
      <ParadasVivo />
    </Moldura>
  );
}
