import Pagina from "@/components/layout/Pagina";
import Reclamacoes from "@/components/qualidade/Reclamacoes";

export const metadata = { title: "Qualidade · Reclamações" };

export default function ReclamacoesPage() {
  return (
    <Pagina
      tipo="painel"
      titulo="Reclamações de cliente"
      subtitulo={
        <>
          As RNCs de reclamação do sistema da qualidade, lidas pela API: o que entra por mês, o que procede, o que está parado e com quem, e o que se repete. Ao lado, o que o
          sistema da qualidade sozinho não mostra: o laudo do CQ da OP reclamada, o cliente e a quantidade da nota no ERP, e as máquinas em que a OP rodou.
        </>
      }
    >
      <Reclamacoes />
    </Pagina>
  );
}
