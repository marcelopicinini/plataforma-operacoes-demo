import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  decidirAutenticador,
  fatoresDoCookie,
  nivelDoToken,
  proximoNivelPelosFatores,
  rumoDoPedido,
} from "@/lib/auth/autenticador";
import { exigirAutenticadorParaAdmin } from "@/lib/auth/autenticadorNoServidor";

const ROTAS_PUBLICAS = [
  "/login",
  "/abrir",
  "/api/abrir-chamado",
  "/api/manutencao/gerar-preventivas",
  "/api/demo/resetar",
  "/api/demo/entrar",
];

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

export function bearerDoColetor(autorizacao: string): boolean {
  const segredos = [process.env.CRON_SECRET, process.env.CHAVE_INTEGRACAO].filter((s): s is string => !!s);
  let ok = false;

  for (const s of segredos) if (iguais(autorizacao, `Bearer ${s}`)) ok = true;
  return ok;
}

function comOsCookies(destino: NextResponse, origem: NextResponse): NextResponse {
  for (const cookie of origem.cookies.getAll()) destino.cookies.set(cookie);
  return destino;
}

export async function atualizarSessao(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: daSessao } = await supabase.auth.getClaims();
  const sub = daSessao?.claims?.sub;
  const user = typeof sub === "string" && sub ? { id: sub } : null;

  const caminho = request.nextUrl.pathname;

  const ehAquecimento =
    caminho.startsWith("/api/") &&
    request.headers.get("x-aquecimento") === "1" &&
    bearerDoColetor(request.headers.get("authorization") ?? "");
  const ehPublica =
    ehAquecimento ||
    ROTAS_PUBLICAS.some((r) => caminho === r || caminho.startsWith(r + "/"));

  if (!user && !ehPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const destino = caminho + (request.nextUrl.search ?? "");
    if (destino !== "/") url.searchParams.set("destino", destino);
    return NextResponse.redirect(url);
  }

  if (user && caminho.startsWith("/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  const ehTelaDeTroca = caminho === "/trocar-senha" || caminho.startsWith("/trocar-senha/");
  const ehNavegacao = request.method === "GET" && !caminho.startsWith("/api/");

  type PerfilDaPorta = { senha_temporaria_em?: string | null; papel?: string | null };
  let perfilEmCurso: Promise<PerfilDaPorta | null> | null = null;
  const lerPerfil = (id: string): Promise<PerfilDaPorta | null> =>
    (perfilEmCurso ??= Promise.resolve(
      supabase.from("perfis").select("senha_temporaria_em, papel").eq("id", id).maybeSingle()
    ).then(({ data, error }) => (error ? null : ((data as PerfilDaPorta | null) ?? null))));

  if (user && !ehPublica) {
    const nivelAtual = nivelDoToken(daSessao?.claims);
    if (nivelAtual !== "aal2") {
      const { data: guardada } = await supabase.auth.getSession();
      const proximoNivel = proximoNivelPelosFatores(nivelAtual, fatoresDoCookie(guardada.session?.user));
      const exigir = exigirAutenticadorParaAdmin();
      let ehAdmin: boolean | null = null;
      if (exigir && proximoNivel !== "aal2" && ehNavegacao) {
        const perfil = await lerPerfil(user.id);
        ehAdmin = perfil ? perfil.papel === "admin" : null;
      }
      const rumo = rumoDoPedido(
        decidirAutenticador({ nivelAtual, proximoNivel, ehAdmin, exigirParaAdmin: exigir }),
        caminho
      );
      if (rumo.tipo === "recusar") {
        return comOsCookies(
          NextResponse.json(
            { erro: rumo.mensagem, codigo: rumo.codigo },
            { status: rumo.status, headers: { "Cache-Control": "no-store" } }
          ),
          response
        );
      }
      if (rumo.tipo === "redirecionar") {
        const url = request.nextUrl.clone();
        url.pathname = rumo.para;
        url.search = "";
        const destino = caminho + (request.nextUrl.search ?? "");
        if (rumo.guardarDestino && ehNavegacao && destino !== "/") url.searchParams.set("destino", destino);
        return comOsCookies(NextResponse.redirect(url), response);
      }
    }
  }

  if (user && ehNavegacao && !ehTelaDeTroca && !ehPublica) {
    const perfil = await lerPerfil(user.id);
    if (perfil?.senha_temporaria_em) {
      const url = request.nextUrl.clone();
      url.pathname = "/trocar-senha";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return response;
}
