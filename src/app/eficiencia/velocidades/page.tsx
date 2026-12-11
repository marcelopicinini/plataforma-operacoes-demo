import Moldura from "@/components/eficiencia/Moldura";
import FamiliasVivo from "@/components/eficiencia/vivo/FamiliasVivo";

export default function Pagina() {
  return (
    <Moldura
      atual="/eficiencia/velocidades"
      titulo="Velocidades"
      descricao="A velocidade real de cada produto em peças por minuto, contra o padrão cadastrado, e a média da máquina. Conta só o tempo produzindo, sem diluir no dia."
    >
      <FamiliasVivo />
    </Moldura>
  );
}
