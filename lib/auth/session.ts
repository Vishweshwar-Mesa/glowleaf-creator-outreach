const cookieValue = (req: Request, name: string) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(name + "="))?.slice(name.length + 1);

export const redirectUri = (req: Request) => `${new URL(req.url).origin}/api/auth/google/callback`;
export { cookieValue };
