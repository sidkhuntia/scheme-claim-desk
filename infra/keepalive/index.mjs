// Fails (and shows in the Lambda error metric) when the app answers anything but 200.
export const handler = async () => {
  const res = await fetch(`${process.env.APP_URL}/api/health`, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`health check answered ${res.status}`);
  return { status: res.status };
};
