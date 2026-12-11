export const TAMANHO_MINIMO = 10;

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

const TAMANHO_GERADO = 14;

export function gerarSenhaTemporaria(tamanho = TAMANHO_GERADO): string {
  const limite = Math.floor(256 / ALFABETO.length) * ALFABETO.length;
  let senha = "";
  const buffer = new Uint8Array(tamanho * 2);

  while (senha.length < tamanho) {
    crypto.getRandomValues(buffer);
    for (const byte of buffer) {
      if (byte >= limite) continue;
      senha += ALFABETO[byte % ALFABETO.length];
      if (senha.length === tamanho) break;
    }
  }
  return senha;
}

export function problemasDaSenha(nova: string, confirmacao: string): string[] {
  const problemas: string[] = [];

  if (nova.length < TAMANHO_MINIMO) {
    problemas.push(`A senha precisa de pelo menos ${TAMANHO_MINIMO} caracteres.`);
  }

  if (nova !== nova.trim()) {
    problemas.push("A senha não pode começar nem terminar com espaço.");
  }
  if (confirmacao !== nova) {
    problemas.push("As duas senhas digitadas não são iguais.");
  }
  return problemas;
}
