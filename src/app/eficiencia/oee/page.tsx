import Moldura from "@/components/eficiencia/Moldura";
import GuardaRecurso from "@/components/layout/GuardaRecurso";
import OeeVivo from "@/components/eficiencia/vivo/OeeVivo";

export default function OeePage() {
  return (
    <GuardaRecurso recurso="eficiencia.oee">
      <Moldura
        atual="/eficiencia/oee"
        titulo="OEE"
        descricao="OEE = disponibilidade × desempenho × qualidade. Disponibilidade: quanto do tempo planejado a máquina rodou. Desempenho: se rodou no ritmo do padrão. Qualidade: quanto saiu como peça boa. Um OEE de 60% quer dizer que 40% do tempo planejado não virou peça boa, e a tela mostra em qual dos três fatores isso se perdeu."
      >
        <OeeVivo />
      </Moldura>
    </GuardaRecurso>
  );
}
