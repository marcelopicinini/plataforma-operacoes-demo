import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import Acompanhamento from "@/components/projetos/Acompanhamento";

export default function AcompanhamentoPage() {
  return (
    <Pagina
      tipo="planilha"
      titulo="Acompanhamento por representante"
      subtitulo={
        <>
          A mesma tabela que o comercial manda por e-mail hoje, viva: <strong>o que está programado</strong>, por representante. O comercial vê todos e
          filtra um para enviar; o representante que entrar com o próprio login vê <strong>apenas os clientes dele</strong> — e aí ninguém precisa avisar
          ninguém.
        </>
      }
    >
      <Abas atual="/desenvolvimento/acompanhamento" />
      <Acompanhamento />
    </Pagina>
  );
}
