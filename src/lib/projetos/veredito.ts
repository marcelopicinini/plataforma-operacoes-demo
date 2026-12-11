import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import { nomeDoEmail } from "@/lib/perfil/useMeuNome";
import { hojeLocal } from "./fila";
import type { Estado, Ficha } from "./tipos";

export const EVENTO_DO_ESTADO: Record<Estado, string> = {
  aguardando: "criada",
  desenvolvendo: "recebida",
  aguardando_envio: "finalizada",
  aguardando_retorno: "ok_comercial",
  aprovado: "aprovada",
  reprovado: "reprovada",
  eng_reprovou: "eng_reprovou",
  cancelado: "cancelada",
};

export type ExtraDoVeredito = Partial<
  Pick<
    Ficha,
    | "eng_veredito"
    | "eng_responsavel"
    | "eng_observacao"
    | "entregue_a"
    | "motivo_situacao"
    | "manifestacao"
    | "desfecho"
  >
>;

const ehFinal = (e: Estado | undefined | null): boolean =>
  e === "aprovado" || e === "reprovado" || e === "cancelado";

export function camposDoVeredito(
  f: Pick<Ficha, "eng_inicio" | "enviada_em" | "retorno_em" | "comercial_ok_em"> & { estado?: Estado },
  novo: Estado,
  extra: ExtraDoVeredito = {},
  hoje: string = hojeLocal(),
  agora: string = new Date().toISOString()
): Record<string, unknown> {
  const campos: Record<string, unknown> = { estado: novo, atualizado_em: agora, ...extra };
  if (novo === "desenvolvendo" && !f.eng_inicio) campos.eng_inicio = agora;
  if (novo === "aguardando_envio" || novo === "eng_reprovou") campos.eng_fim = agora;
  if (novo === "aguardando_envio") campos.eng_veredito = extra.eng_veredito ?? "liberada";
  if (novo === "eng_reprovou") campos.eng_veredito = extra.eng_veredito ?? "reprovada";
  if (novo === "aguardando_retorno" && !f.enviada_em) campos.enviada_em = hoje;
  if ((novo === "aprovado" || novo === "reprovado") && !f.retorno_em) campos.retorno_em = hoje;

  if (novo === "aguardando_retorno" && !f.comercial_ok_em) campos.comercial_ok_em = agora;
  if (novo === "aprovado" || novo === "reprovado" || novo === "cancelado") {
    campos.veredito_em = agora;
  }

  if (ehFinal(f.estado) && ehFinal(novo)) {
    campos.status_alterado_em = agora;

    if (extra.desfecho === undefined) campos.desfecho = null;
  }
  return campos;
}

export async function registrarEvento(
  fichaId: string,
  evento: string,
  detalhe: string | null = null
): Promise<void> {
  try {
    const supabase = criarClienteNavegador();
    const { data: sessao } = await supabase.auth.getUser();
    await supabase.from("projetos_ficha_evento").insert({
      ficha_id: fichaId,
      evento,
      por: sessao.user?.id ?? null,

      por_nome: nomeDoEmail(sessao.user?.email) ?? sessao.user?.email ?? null,
      detalhe,
    });
  } catch {

  }
}

export async function aplicarVeredito(
  f: Ficha,
  novo: Estado,
  extra: ExtraDoVeredito = {}
): Promise<string | null> {
  const supabase = criarClienteNavegador();
  const campos = camposDoVeredito(f, novo, extra);

  if (campos.status_alterado_em) {
    const { data: quem } = await supabase.auth.getUser();
    campos.status_alterado_por = quem?.user?.id ?? null;
  }
  const { data, error } = await supabase
    .from("projetos_ficha")
    .update(campos)
    .eq("id", f.id)
    .select("id");
  if (error) return mensagemErroBanco(error, "Não consegui atualizar a ficha");
  if (!data || data.length === 0) {
    return "A ficha não mudou: seu grupo não tem permissão de editar as fichas da engenharia.";
  }
  await registrarEvento(f.id, EVENTO_DO_ESTADO[novo], extra.motivo_situacao ?? null);
  return null;
}
