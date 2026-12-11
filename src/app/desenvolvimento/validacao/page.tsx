import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import Validacao from "@/components/projetos/Validacao";

export default function ValidacaoPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Validação de entrega"
      subtitulo={
        <>
          As variantes que a engenharia deu como <strong>finalizadas</strong>, esperando o{" "}
          <strong>ok do comercial</strong>. Aprovada, a peça piloto vai ao cliente; “precisa de
          repetição” volta à engenharia como <strong>versão nova</strong>.
        </>
      }
    >
      <Abas atual="/desenvolvimento/validacao" />
      <Validacao />
    </Pagina>
  );
}
