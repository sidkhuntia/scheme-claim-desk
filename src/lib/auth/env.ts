export function backendEnv() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      "AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY are not set; start the app with `aws amplifygen3 local run`",
    );
  }
  return { url, publishableKey };
}
