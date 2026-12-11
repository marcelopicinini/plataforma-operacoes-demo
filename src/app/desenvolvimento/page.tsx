import { redirect } from "next/navigation";
import Pagina from "@/components/layout/Pagina";
import InicioDoEngenharia from "@/components/projetos/InicioDoEngenharia";
import { destinoDoEnderecoAntigo } from "@/lib/projetos/inicioDoEngenharia";

export default async function ProjetosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const destino = destinoDoEnderecoAntigo(await searchParams);
  if (destino) redirect(destino);
  return (
    <Pagina titulo="Desenvolvimento de novas peças" subtitulo="Do pedido do cliente à peça piloto aprovada: solicitações, programação única, entrega e retorno, num lugar só.">
      <InicioDoEngenharia />
    </Pagina>
  );
}
