import Moldura from "@/components/eficiencia/Moldura";
import GestaoAVista from "@/components/eficiencia/vivo/GestaoAVista";

export default function Pagina() {
  return (
    <Moldura
      atual="/eficiencia/gestao-a-vista"
      titulo="Gestão à vista"
      descricao="O dia de cada máquina, agora: a meta que sai do sequenciamento contra o que o sensor mediu. Toda a operação acompanha a mesma meta e entende o próprio desempenho ao longo do dia."
    >
      <GestaoAVista />
    </Moldura>
  );
}
