"use client";

import { useSessao } from "./useSessao";

export type Papel =
  | "admin"
  | "gestor"
  | "engenharia"
  | "pcp"
  | "consulta"
  | "manutencao";

export const EH_ADMIN: Papel[] = ["admin"];

export const EH_ADMIN_OU_GESTOR: Papel[] = ["admin", "gestor"];

export const EH_ADMIN_GESTOR_OU_MANUTENCAO: Papel[] = ["admin", "gestor", "manutencao"];

export function usePapel() {
  const { sessao, carregado } = useSessao();
  return {
    papel: (sessao?.papel as Papel | null) ?? null,
    deveTrocarSenha: sessao?.deveTrocarSenha ?? false,
    liberado: sessao?.liberado ?? true,
    carregado,
  };
}
