import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import Etiquetas from "@/components/projetos/Etiquetas";

export default function EtiquetasPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Impressão de etiquetas"
      subtitulo={
        <>
          As etiquetas que vão <strong>coladas nas fichas</strong>, já
          preenchidas com o que a plataforma sabe. Dez por folha A4. Escolha as
          fichas, confira a quantidade e gere <strong>um PDF só</strong>.{" "}
          <strong>Aprovado por</strong> e a <strong>data da assinatura</strong>
          saem em branco, para assinar à mão.
        </>
      }
    >
      <Abas atual="/desenvolvimento/etiquetas" />
      <Etiquetas />
    </Pagina>
  );
}
