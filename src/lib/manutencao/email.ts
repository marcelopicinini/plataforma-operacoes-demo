import nodemailer from "nodemailer";

export type AvisoDeAbertura = {
  solicitante: string;
  setor: string | null;
  local: string;
  descricao: string;
  urgencia: string;
  tipo: string;
};

export type AvisoDeConclusao = {
  solicitante: string;
  solicitanteEmail: string;
  local: string;
  descricao: string;
  servicoRealizado: string;
  tecnico: string | null;
};

export function emailConfigurado(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USUARIO && process.env.SMTP_SENHA
  );
}

function remetente(): string {
  return process.env.EMAIL_REMETENTE ?? process.env.SMTP_USUARIO ?? "";
}

const URL_DA_PLATAFORMA =
  process.env.URL_DA_PLATAFORMA ?? "https://operacoes-industriais.vercel.app";

export function caixaDaManutencao(): string | null {
  return process.env.EMAIL_MANUTENCAO?.trim() || null;
}

export function textoDeAbertura(a: AvisoDeAbertura): { assunto: string; corpo: string } {
  const urgente = a.urgencia === "Máquina parada" || a.urgencia === "Alta";
  return {

    assunto: `${urgente ? "🔴 " : ""}Chamado: ${a.local} (${a.urgencia})`,
    corpo: [
      `Chamado novo na fila da manutenção.`,
      ``,
      `Equipamento: ${a.local}`,
      `Urgência: ${a.urgencia}`,
      `Tipo: ${a.tipo}`,
      `Quem pediu: ${a.solicitante}${a.setor ? ` (${a.setor})` : ""}`,
      ``,
      `O que está acontecendo:`,
      a.descricao,
      ``,
      `Fila da equipe: ${URL_DA_PLATAFORMA}/manutencao/tecnico`,
    ].join("\n"),
  };
}

export function textoDeConclusao(c: AvisoDeConclusao): { assunto: string; corpo: string } {
  return {
    assunto: `Concluído: ${c.local}`,
    corpo: [
      `Olá, ${c.solicitante}.`,
      ``,
      `O chamado que você abriu foi concluído.`,
      ``,
      `Equipamento: ${c.local}`,
      `O que você pediu: ${c.descricao}`,
      `O que foi feito: ${c.servicoRealizado || "(sem descrição do serviço)"}`,
      c.tecnico ? `Atendido por: ${c.tecnico}` : "",
      ``,
      `Se o problema voltar, abra outro chamado: ${URL_DA_PLATAFORMA}/abrir`,
      ``,
      `— Manutenção · Plataforma de Operações (mensagem automática)`,
    ]
      .filter((l) => l !== "")
      .join("\n"),
  };
}

export async function enviarEmail(
  para: string,
  assunto: string,
  corpo: string
): Promise<string | null> {
  if (!emailConfigurado()) return "envio de e-mail não configurado";
  try {
    const transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORTA ?? 465),
      secure: Number(process.env.SMTP_PORTA ?? 465) === 465,
      auth: { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_SENHA },
    });
    await transporte.sendMail({ from: remetente(), to: para, subject: assunto, text: corpo });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
