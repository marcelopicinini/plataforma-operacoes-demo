import ConfiabilidadeManutencao from "@/components/manutencao/ConfiabilidadeManutencao";
import Pagina from "@/components/layout/Pagina";

export default function ConfiabilidadePage() {
  return (
    <Pagina
      titulo="Confiabilidade das máquinas"
      subtitulo={
        <>
          De quanto em quanto tempo cada máquina quebra (MTBF), quanto tempo leva para voltar
          (MTTR) e quanto do turno a manutenção tirou das linhas com MES. Cada chamado aparece
          com a parada do MES ligada a ele, para conferir a ligação.
        </>
      }
      tipo="painel"
    >
      <ConfiabilidadeManutencao />
    </Pagina>
  );
}
