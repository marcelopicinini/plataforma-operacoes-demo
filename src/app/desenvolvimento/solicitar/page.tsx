import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import SolicitarFicha from "@/components/projetos/SolicitarFicha";

export default function SolicitarFichaPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Solicitar ficha de desenvolvimento"
      subtitulo={
        <>
          Peça o desenvolvimento de uma variante para um cliente que você atende. O <strong>comercial confere</strong>, completa o que
          faltar e cria a ficha; você acompanha o andamento aqui embaixo.
        </>
      }
    >
      <Abas atual="/desenvolvimento/solicitar" />
      <SolicitarFicha />
    </Pagina>
  );
}
