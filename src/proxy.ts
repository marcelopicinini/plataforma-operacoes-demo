import { type NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return await atualizarSessao(request);
}

export const config = {
  matcher: [
    // Protege todas as rotas, menos arquivos estáticos, imagens, o manifesto e o trabalhador do app.
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
