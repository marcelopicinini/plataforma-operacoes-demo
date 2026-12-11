import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import ProgramacaoComercial from "@/components/projetos/ProgramacaoComercial";

export default function ProgramacaoPage() {
  return (
    <Pagina
      tipo="planilha"
      titulo="Programação"

      subtitulo={
        <>
          Uma programação só para comercial e engenharia: o comercial define a ordem dos
          desenvolvimentos, respeitando a capacidade de cada dia, e a engenharia trabalha sobre essa mesma fila depois de{" "}
          <strong>Salvar alterações</strong>.
        </>
      }
    >
      <Abas atual="/desenvolvimento/programacao" />
      <ProgramacaoComercial />
    </Pagina>
  );
}
