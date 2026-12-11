import Moldura from "@/components/eficiencia/Moldura";
import VisaoGeralVivo from "@/components/eficiencia/vivo/VisaoGeralVivo";
import { intervaloDaColetaEmTexto } from "@/lib/mes/coletar";

export default function EficienciaPage() {
  return (
    <Moldura
      atual="/eficiencia"
      titulo="Eficiência de produção"
      descricao={`Para o gestor: os últimos 7 dias e o mês contra a base anterior, máquina a máquina. Mostra o que melhorou, o que piorou e para onde direcionar a atenção. Fonte: apontamento automático do MES, coletado ${intervaloDaColetaEmTexto()}.`}
    >
      <VisaoGeralVivo />
    </Moldura>
  );
}
