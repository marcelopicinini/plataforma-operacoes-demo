import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { simulacaoAtual } from "@/lib/fabrica/servidor";
import { responder } from "@/lib/assistente/agente";
import { ErroDoModelo } from "@/lib/assistente/gemini";
import { podeUsar } from "@/lib/assistente/limite";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Mensagem = { papel: "usuario" | "assistente"; texto: string };

export async function GET() {
  return NextResponse.json({ ligado: !!process.env.GEMINI_API_KEY });
}

export async function POST(req: Request) {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) return NextResponse.json({ erro: "O assistente está desligado nesta instalação." }, { status: 503 });

  const sb = await criarClienteServidor();
  const { data: usuario } = await sb.auth.getUser();
  if (!usuario.user) return NextResponse.json({ erro: "Entre na demonstração para usar o assistente." }, { status: 401 });

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || usuario.user.id;
  const limite = podeUsar(ip);
  if (!limite.ok) return NextResponse.json({ erro: limite.motivo }, { status: 429 });

  const corpo = (await req.json().catch(() => null)) as { pergunta?: unknown; historico?: unknown } | null;
  const pergunta = typeof corpo?.pergunta === "string" ? corpo.pergunta.trim().slice(0, 500) : "";
  if (!pergunta) return NextResponse.json({ erro: "Escreva uma pergunta." }, { status: 400 });
  const historico = (Array.isArray(corpo?.historico) ? corpo.historico : [])
    .filter((m): m is Mensagem => !!m && typeof m === "object" && (m.papel === "usuario" || m.papel === "assistente") && typeof m.texto === "string")
    .slice(-6)
    .map((m) => ({ papel: m.papel, texto: m.texto.slice(0, 1500) }));

  try {
    const sim = await simulacaoAtual();
    const r = await responder(chave, sim, historico, pergunta);
    return NextResponse.json(r);
  } catch (e) {
    const status = e instanceof ErroDoModelo ? e.status : 500;
    const texto =
      status === 429
        ? "A cota gratuita do modelo de IA se esgotou por agora. Tente de novo mais tarde."
        : "O assistente não conseguiu responder agora. Tente de novo.";
    console.error("assistente:", e instanceof Error ? e.message : e);
    return NextResponse.json({ erro: texto }, { status: status === 429 ? 429 : 502 });
  }
}
