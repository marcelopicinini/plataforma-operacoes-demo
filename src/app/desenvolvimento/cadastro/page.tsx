import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import Cadastro from "@/components/projetos/Cadastro";

export default function CadastroPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Cadastro da engenharia"
      subtitulo={
        <>
          Quatro áreas, uma de cada vez: as <strong>listas</strong> que a Nova
          ficha sugere, os <strong>clientes</strong> (prazo, representante e
          marcas), o <strong>de-para</strong> que preenche geometria e liga pela
          família, e as <strong>etiquetas</strong>.
        </>
      }
    >
      <Abas atual="/desenvolvimento/cadastro" />
      <Cadastro />
    </Pagina>
  );
}
