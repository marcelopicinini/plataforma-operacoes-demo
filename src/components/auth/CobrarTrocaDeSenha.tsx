"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { usePapel } from "@/lib/perfil/usePapel";

export default function CobrarTrocaDeSenha() {
  const { deveTrocarSenha, carregado } = usePapel();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!carregado || !deveTrocarSenha) return;
    if (pathname === "/trocar-senha") return;
    router.replace("/trocar-senha");
  }, [carregado, deveTrocarSenha, pathname, router]);

  return null;
}
