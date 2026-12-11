import { Suspense } from "react";
import { Carregando } from "@/components/ui/base";
import Pagina from "@/components/layout/Pagina";
import Abas from "@/components/projetos/Abas";
import FilaDoEngenharia from "@/components/projetos/FilaDoEngenharia";

export default function AguardandoRetornoPage() {
  return (
    <Pagina
      tipo="planilha"

      titulo="Aguardando retorno do cliente"
      subtitulo={
        <>
          As variantes <strong>já entregues ao cliente</strong> que ainda não têm veredito. É onde a engenharia mais perde desenvolvimento: o maior motivo de cancelamento costuma ser <em>&quot;sem retorno&quot;</em> do cliente.
        </>
      }
    >
      <Abas atual="/desenvolvimento/aguardando-retorno" />

      <Suspense fallback={<Carregando />}>
        <FilaDoEngenharia />
      </Suspense>
    </Pagina>
  );
}
