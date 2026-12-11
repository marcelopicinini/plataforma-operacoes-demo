import Moldura from "@/components/eficiencia/Moldura";
import GuardaRecurso from "@/components/layout/GuardaRecurso";
import MaquinasErp from "@/components/eficiencia/MaquinasErp";

export default function MaquinasPage() {
  return (
    <GuardaRecurso recurso="eficiencia.maquinas">
      <Moldura
        atual="/eficiencia/maquinas"
        titulo="Máquinas"
        descricao="Os números consolidados de cada máquina: produção total e por dia, ocupação, OPs e produtos. Base para decisões como levar um produto novo ou um desenvolvimento para uma linha ociosa."
      >
        <MaquinasErp />
      </Moldura>
    </GuardaRecurso>
  );
}
