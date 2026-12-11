import type { SupabaseClient } from "@supabase/supabase-js";

export const ESPACO_DAS_FOTOS = "manutencao-fotos";
export type MomentoDaFoto = "problema" | "servico";

export interface FotoDoChamado {
  id: string;
  chamadoId: string;
  nome: string;
  caminho: string;
  momento: MomentoDaFoto | null;
  enviadoPorNome: string | null;
  enviadoEm: string;

  url: string | null;
}

const SEM_TABELA = new Set(["42P01", "PGRST205"]);

export async function lerFotos(sb: SupabaseClient, chamadoIds?: readonly string[]): Promise<{ fotos: FotoDoChamado[]; semTabela: boolean; erro: string | null }> {
  let q = sb.from("manutencao_anexo").select("id, chamado_id, nome, caminho, momento, enviado_por_nome, enviado_em").order("enviado_em", { ascending: true });
  if (chamadoIds) {
    if (!chamadoIds.length) return { fotos: [], semTabela: false, erro: null };
    q = q.in("chamado_id", [...chamadoIds]);
  }
  const r = await q;
  if (r.error) return { fotos: [], semTabela: SEM_TABELA.has(r.error.code), erro: SEM_TABELA.has(r.error.code) ? null : r.error.message };
  const linhas = r.data ?? [];
  const urls = new Map<string, string>();
  for (let k = 0; k < linhas.length; k += 100) {
    const lote = linhas.slice(k, k + 100).map((x) => String(x.caminho));
    const s = await sb.storage.from(ESPACO_DAS_FOTOS).createSignedUrls(lote, 3600);
    for (const u of s.data ?? []) if (u.path && u.signedUrl) urls.set(u.path, u.signedUrl);
  }
  return {
    fotos: linhas.map((x) => ({
      id: String(x.id),
      chamadoId: String(x.chamado_id),
      nome: String(x.nome),
      caminho: String(x.caminho),
      momento: x.momento === "problema" || x.momento === "servico" ? x.momento : null,
      enviadoPorNome: x.enviado_por_nome ? String(x.enviado_por_nome) : null,
      enviadoEm: String(x.enviado_em),
      url: urls.get(String(x.caminho)) ?? null,
    })),
    semTabela: false,
    erro: null,
  };
}

export async function reduzirFoto(arquivo: File, max = 1600): Promise<File> {
  if (typeof document === "undefined" || !arquivo.type.startsWith("image/")) return arquivo;
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    if (escala >= 1 && arquivo.size < 1_500_000) return arquivo;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    if (!blob) return arquivo;
    return new File([blob], arquivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return arquivo;
  }
}

const limpo = (nome: string) => nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);

export async function enviarFoto(sb: SupabaseClient, chamadoId: string, arquivo: File, momento: MomentoDaFoto): Promise<string | null> {
  if (!arquivo.type.startsWith("image/")) return `"${arquivo.name}" não é uma foto.`;
  const f = await reduzirFoto(arquivo);
  const { data: sessao } = await sb.auth.getUser();
  const quem = sessao.user?.id ?? null;
  let nomeDeQuem: string | null = null;
  let empresaId: string | null = null;
  if (quem) {
    const p = await sb.from("perfis").select("nome, email, empresa_id").eq("id", quem).maybeSingle();
    nomeDeQuem = (p.data?.nome as string | null) || (p.data?.email as string | null) || null;
    empresaId = (p.data?.empresa_id as string | null) ?? null;
  }

  if (!empresaId) return "Não sei a sua empresa: entre de novo na plataforma.";
  const caminho = `${empresaId}/${chamadoId}/${Date.now()}-${limpo(f.name)}`;
  const up = await sb.storage.from(ESPACO_DAS_FOTOS).upload(caminho, f, { contentType: f.type || "image/jpeg", upsert: false });
  if (up.error) {
    if (/bucket not found/i.test(up.error.message)) return "O espaço das fotos ainda não existe: falta rodar a migração supabase/257-fotos-do-chamado.sql.";
    if (/size|large/i.test(up.error.message)) return `"${arquivo.name}" passa de 15 MB.`;
    return `Não subi "${arquivo.name}": ${up.error.message}`;
  }
  const ins = await sb.from("manutencao_anexo").insert({ chamado_id: chamadoId, nome: f.name, caminho, tipo: f.type || null, tamanho: f.size, momento, enviado_por: quem, enviado_por_nome: nomeDeQuem }).select("id");
  if (ins.error || !ins.data?.length) {
    await sb.storage.from(ESPACO_DAS_FOTOS).remove([caminho]);
    if (ins.error && SEM_TABELA.has(ins.error.code)) return "Falta rodar a migração supabase/257-fotos-do-chamado.sql.";
    return ins.error ? `Não gravei a foto: ${ins.error.message}` : "A foto não foi gravada: sem permissão neste chamado.";
  }
  return null;
}

export async function apagarFoto(sb: SupabaseClient, foto: Pick<FotoDoChamado, "id" | "caminho">): Promise<string | null> {
  const r = await sb.from("manutencao_anexo").delete().eq("id", foto.id).select("id");
  if (r.error) return `Não apaguei: ${r.error.message}`;
  if (!r.data?.length) return "Não apaguei: sem permissão.";
  await sb.storage.from(ESPACO_DAS_FOTOS).remove([foto.caminho]);
  return null;
}
