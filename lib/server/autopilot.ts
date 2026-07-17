/** Autopilot no próprio processo do Next — sem serviços externos.
 *  - Banco vazio → bootstrap com os clássicos (paralelo, rápido)
 *  - A cada 6h → redescobre cada perfume do catálogo (atualiza preços,
 *    completa fontes/ficha) e grava o snapshot do dia.
 */
import { contarPerfumes, todosPerfumes } from "./store";
import { descobrir } from "./discovery";

const CLASSICOS = [
  "Dior Sauvage",
  "Bleu de Chanel",
  "Lattafa Asad",
  "Lattafa Khamrah",
  "Carolina Herrera Good Girl",
];

const CICLO_MS = 6 * 60 * 60 * 1000;

declare global {
  // evita duplicar em hot-reload do dev
  var __atomizerAutopilot: boolean | undefined;
}

export function iniciarAutopilot(): void {
  if (globalThis.__atomizerAutopilot) return;
  globalThis.__atomizerAutopilot = true;

  const ciclo = async () => {
    try {
      if (contarPerfumes() === 0) {
        console.log("[autopilot] banco vazio — bootstrap dos clássicos (paralelo)");
        await Promise.allSettled(CLASSICOS.map((q) => descobrir(q, 1)));
        console.log(`[autopilot] bootstrap ok — ${contarPerfumes()} perfumes`);
        return;
      }
      // recoleta: redescobre cada perfume (marca + nome) — atualiza preços,
      // grava snapshot e completa fontes/ficha que faltarem
      const perfumes = todosPerfumes();
      console.log(`[autopilot] recoleta de ${perfumes.length} perfumes`);
      for (const p of perfumes) {
        try {
          await descobrir(`${p.marca} ${p.nome}`, 1);
        } catch {
          /* fonte fora do ar — próximo ciclo tenta de novo */
        }
      }
      console.log("[autopilot] ciclo concluído");
    } catch (e) {
      console.warn("[autopilot] ciclo falhou:", e);
    }
  };

  // primeiro ciclo logo após subir; depois a cada 6h
  setTimeout(ciclo, 4000);
  setInterval(ciclo, CICLO_MS);
}
