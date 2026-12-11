import type { Metadata } from "next";
import GuardaRecurso from "@/components/layout/GuardaRecurso";
import EscolherTv from "@/components/tv/EscolherTv";

export const metadata: Metadata = { title: "Gestão à vista na planta" };

export default function Pagina() {
  return (
    <GuardaRecurso recurso="pcp.tv" papeis={["admin"]}>
      <EscolherTv />
    </GuardaRecurso>
  );
}
