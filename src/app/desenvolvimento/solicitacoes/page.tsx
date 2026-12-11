import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import SolicitacoesDeRepresentantes from "@/components/projetos/SolicitacoesDeRepresentantes";

export default function SolicitacoesPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Solicitações de representantes"
      subtitulo={
        <>
          O que os representantes pediram e ainda não virou ficha. &ldquo;Criar a ficha&rdquo; abre a Nova ficha preenchida para você
          conferir e completar. Embaixo, quem pode pedir e para quais clientes.
        </>
      }
    >
      <Abas atual="/desenvolvimento/solicitacoes" />
      <SolicitacoesDeRepresentantes />
    </Pagina>
  );
}
