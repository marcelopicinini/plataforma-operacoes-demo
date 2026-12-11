import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { valorDaEtapa } from "@/lib/nr/etapas";
import { URGENCIAS } from "@/lib/manutencao/abertura";
import { dataBr } from "@/lib/formato";

export const dynamic = "force-dynamic";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const urgenciaDoHrn = (hrn: number | null): (typeof URGENCIAS)[number] => ((hrn ?? 0) >= 112.5 ? "Alta" : (hrn ?? 0) >= 80 ? "Média" : "Baixa");

export async function POST(req: Request) {
  const acesso = await acessoPapeis(["admin"], "manutencao.nr", "editar");
  if (!acesso.ok) return acesso.resposta;
  const { servico, usuario, empresaId } = acesso;

  let corpo: { etapaId?: string; observacao?: string };
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "envio inválido" }, { status: 400 });
  }
  if (!corpo.etapaId) return NextResponse.json({ erro: "Falta a etapa." }, { status: 400 });

  const e = await servico.from("nr_pendencia_etapa").select("*").eq("id", corpo.etapaId).eq("empresa_id", empresaId).maybeSingle();
  if (e.error || !e.data) return NextResponse.json({ erro: "Não achei esta etapa da NR." }, { status: 404 });
  const etapa = e.data as Record<string, unknown>;
  const p = await servico.from("nr_pendencia").select("*").eq("id", etapa.pendencia_id as string).maybeSingle();
  if (!p.data) return NextResponse.json({ erro: "Não achei a pendência desta etapa." }, { status: 404 });
  const pend = p.data as Record<string, unknown>;

  let maquina = "(sem máquina)";
  if (pend.equipamento_id) {
    const q = await servico.from("nr_equipamento").select("nome, manutencao_equipamento_id").eq("id", pend.equipamento_id as string).maybeSingle();
    maquina = String(q.data?.nome ?? maquina);
    if (q.data?.manutencao_equipamento_id) {
      const m = await servico.from("manutencao_equipamento").select("nome").eq("id", q.data.manutencao_equipamento_id).maybeSingle();
      if (m.data?.nome) maquina = String(m.data.nome);
    }
  }

  const { data: sessao } = await usuario.auth.getUser();
  const quem = sessao.user?.id ?? null;
  const perfil = quem ? await servico.from("perfis").select("nome, email").eq("id", quem).maybeSingle() : null;
  const solicitante = String(perfil?.data?.nome || perfil?.data?.email || "Conformidade NR");

  const hrn = pend.hrn === null || pend.hrn === undefined ? null : Number(pend.hrn);
  const horas = etapa.horas === null ? null : Number(etapa.horas);
  const material = etapa.material === null ? null : Number(etapa.material);
  const valorFixo = etapa.valor === null ? null : Number(etapa.valor);
  const valor = valorDaEtapa({ horas, material, valor: valorFixo });
  const fisica = etapa.tipo === "fisica";
  const linhas = [
    `ADEQUAÇÃO NR-12 · ${pend.codigo} · HRN ${hrn ?? "?"}${(hrn ?? 0) >= 112.5 ? " (risco ALTO)" : ""}`,
    `Máquina: ${maquina}`,
    pend.titulo ? `Cenário: ${pend.titulo}` : null,
    `O que fazer (${fisica ? "1ª etapa, parte física" : "2ª etapa, parte elétrica"}): ${etapa.o_que}`,
    horas !== null || valor !== null
      ? `Previsto: ${horas !== null ? `${horas.toLocaleString("pt-BR")} h da equipe interna` : ""}${horas !== null && valor !== null ? " · " : ""}${valor !== null ? `${brl(valor)} ${valorFixo !== null ? "(valor informado)" : "(material; a mão de obra é interna)"}` : ""}`
      : null,
    etapa.prazo ? `Prazo: ${dataBr(String(etapa.prazo))}` : null,
    etapa.responsavel ? `Responsável na NR: ${etapa.responsavel}` : null,
    fisica ? "A parte elétrica desta pendência vem depois e não faz parte deste chamado." : null,
    corpo.observacao?.trim() ? `Observação: ${corpo.observacao.trim().slice(0, 1500)}` : null,
    "Tire foto ANTES e DEPOIS: elas vão na pendência, na Conformidade NR.",
    "Aberto pela Conformidade NR.",
  ].filter(Boolean);

  const chamado = {
    empresa_id: empresaId,
    origem: "plataforma",
    origem_id: `nr:${corpo.etapaId}`,
    aberto_em: new Date().toISOString(),
    solicitante,
    setor: "Seg. Trabalho",
    local: maquina.slice(0, 300),
    descricao: linhas.join("\n").slice(0, 4000),
    urgencia: urgenciaDoHrn(hrn),
    tipo: "Manutenção industrial",
    estado: "aberto",
    solicitante_usuario: quem,
  };

  const ja = await servico.from("manutencao_chamados").select("id").eq("empresa_id", empresaId).eq("origem_id", chamado.origem_id).limit(1);
  if (ja.data?.length) return NextResponse.json({ erro: "Já existe um chamado aberto desta etapa. Ele está na fila da manutenção." }, { status: 409 });
  let { error } = await servico.from("manutencao_chamados").insert(chamado);
  if (error && /solicitante_usuario/.test(error.message)) {
    const { solicitante_usuario: _fora, ...semUsuario } = chamado;
    void _fora;
    ({ error } = await servico.from("manutencao_chamados").insert(semUsuario));
  }
  if (error) {
    if (error.code === "23505") return NextResponse.json({ erro: "Já existe um chamado aberto desta etapa. Ele está na fila da manutenção." }, { status: 409 });
    console.error("chamado da NR:", error.message);
    return NextResponse.json({ erro: `Não consegui abrir o chamado: ${error.message}` }, { status: 500 });
  }

  const hoje = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
  const nota = `Chamado aberto para a manutenção em ${dataBr(hoje)} por ${solicitante}.`;
  await servico
    .from("nr_pendencia_etapa")
    .update({ observacao: [etapa.observacao, nota].filter(Boolean).join("\n"), atualizado_em: new Date().toISOString(), atualizado_por: quem })
    .eq("id", corpo.etapaId)
    .select("id");
  await servico.from("nr_historico").insert([{ empresa_id: empresaId, tabela: "nr_pendencia", registro_id: pend.id, campo: `${fisica ? "física" : "elétrica"} · chamado`, de: null, para: nota, quem }]);

  try {
    const { avisarNoCelular, avisoDeChamadoNovo } = await import("@/lib/notificacoes/enviarPush");
    const r = await avisarNoCelular(servico, empresaId, "manutencao.chamado_novo", avisoDeChamadoNovo(chamado));
    if (r.erro && !/sem chaves/.test(r.erro)) console.error("aviso no celular:", r.erro);
  } catch (err) {
    console.error("aviso no celular:", (err as Error).message);
  }

  return NextResponse.json({ ok: true, local: maquina, urgencia: chamado.urgencia }, { status: 201 });
}
