import PainelManutencao from "@/components/manutencao/PainelManutencao";
import Pagina from "@/components/layout/Pagina";

export default function ManutencaoPage() {
  return (
    <Pagina
      titulo="Gráficos e controles da gestão"
      subtitulo={
        <>
          Carga por técnico, o que está atrasado e cumprimento do plano preventivo. Esta tela
          mostra <strong>carga nominal por pessoa</strong> e por isso é restrita a administrador
          e gestor.
        </>
      }
      tipo="painel"
    >
      <PainelManutencao />
    </Pagina>
  );
}
