import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import IndicadoresGestao from "@/components/projetos/IndicadoresGestao";

export default function IndicadoresDeGestaoPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Indicadores de gestão da engenharia"
      subtitulo={
        <>
          Os números do dia a dia da engenharia: variantes entregues, por projetista, o lead time até a variante
          finalizada e os clientes que mais pedem. Para a história inteira do setor, veja as <strong>Análises</strong>.
        </>
      }
    >
      <Abas atual="/desenvolvimento/indicadores" />
      <IndicadoresGestao />
    </Pagina>
  );
}
