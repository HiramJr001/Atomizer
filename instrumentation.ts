/** Hook oficial do Next — roda 1x quando o servidor sobe. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { iniciarAutopilot } = await import("./lib/server/autopilot");
    iniciarAutopilot();
  }
}
