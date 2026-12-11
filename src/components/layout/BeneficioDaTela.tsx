import TextoRecolhivel from "@/components/ui/TextoRecolhivel";
import { BENEFICIO_DA_TELA } from "@/lib/demo/textosDasTelas";

export default function BeneficioDaTela({ caminho }: { caminho: string }) {
  const texto = BENEFICIO_DA_TELA[caminho.replace(/\/$/, "") || "/"];
  if (!texto) return null;
  return (
    <div className="px-4 pt-4 sm:px-6 lg:px-8 print:hidden">
      <TextoRecolhivel
        texto={texto}
        prefixo={<strong>Ganho desta tela: </strong>}
        className="mx-auto max-w-5xl rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900 dark:border-teal-800/60 dark:bg-teal-950/40 dark:text-teal-100"
      />
    </div>
  );
}
