import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import Analises from "@/components/projetos/Analises";

export default function AnalisesDeProjetosPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Análises do desenvolvimento"

      subtitulo={
        <>
          As nove análises do desenvolvimento de variantes, calculadas sobre a{" "}
          <strong>mesma tabela que a fila usa</strong>. A diferença não é o gráfico: é o número não
          ter mais a idade da última vez que alguém exportou a planilha.
        </>
      }
    >
      <Abas atual="/desenvolvimento/analises" />
      <Analises />
    </Pagina>
  );
}
