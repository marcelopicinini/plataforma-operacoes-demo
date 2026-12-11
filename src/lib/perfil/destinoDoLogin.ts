export function destinoSeguro(busca: string): string {
  const bruto = new URLSearchParams(busca).get("destino");
  if (bruto === null) return "/";

  const alvo = bruto.trim();
  if (!alvo.startsWith("/")) return "/";

  if (alvo.startsWith("//") || alvo.startsWith("/\\")) return "/";

  if (/[\x00-\x1f\x7f\\]/.test(alvo)) return "/";

  try {
    const base = "https://plataforma.invalid";
    const u = new URL(alvo, base);
    if (u.origin !== base) return "/";
    const caminho = u.pathname + u.search + u.hash;
    if (caminho === "/login" || caminho.startsWith("/login/") || caminho.startsWith("/login?")) return "/";
    return caminho;
  } catch {
    return "/";
  }
}
