// Next.js runs this once when the server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { usesD1 } = await import("./lib/storage");
    if (usesD1()) return; // Workers have no persistent Node timer.
    const { startScheduler } = await import("./lib/scheduler");
    startScheduler();
  }
}
