export const PRAZO_DO_PASSO_MS = 12_000;

export async function comPrazo<T>(rota: string, nome: string, tarefa: Promise<T>): Promise<T> {
  const inicio = Date.now();
  let estourou: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, rejeitar) => {
    estourou = setTimeout(
      () =>
        rejeitar(
          new Error(`o passo "${nome}" passou de ${PRAZO_DO_PASSO_MS / 1000} s e foi abortado`)
        ),
      PRAZO_DO_PASSO_MS
    );
  });
  try {
    const r = await Promise.race([tarefa, prazo]);
    console.log(`${rota}: ${nome} em ${Date.now() - inicio} ms`);
    return r;
  } finally {
    clearTimeout(estourou);
  }
}
