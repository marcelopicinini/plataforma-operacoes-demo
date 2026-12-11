import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import NovaFicha from "@/components/projetos/NovaFicha";

export default function NovaFichaPage() {
  return (
    <Pagina

      tipo="painel"
      titulo="Nova ficha de desenvolvimento"
      subtitulo={
        <>
          O que o comercial cadastra para a engenharia desenvolver a variante. A data é a que o{" "}
          <strong>cliente quer a peça piloto</strong>: pelo prazo comercial dele (dias úteis) ou uma
          data escolhida, quando ele quer mais rápido. A previsão de entrega só existe depois de
          programado.
        </>
      }
    >
      <Abas atual="/desenvolvimento/nova" />
      <NovaFicha />
    </Pagina>
  );
}
