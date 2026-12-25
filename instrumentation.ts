export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { resumePending } = await import("./app/lib/video");
    await resumePending().catch((err) => console.error("Resuming video conversions failed:", err));
  }
}
