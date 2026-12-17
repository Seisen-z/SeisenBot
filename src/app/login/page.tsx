
const ERROR_MESSAGES: Record<string, string> = {
  no_code: "Discord did not return an authorization code. Please try signing in again.",
  auth_failed: "Discord authentication failed. Your session may have expired.",
  no_session: "Session setup was interrupted. Please log in again.",
  invalid_state: "Your login request expired or was invalid. Please try again.",
  session_handoff_expired: "Your login session handoff expired. Please sign in again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const resolvedParams = await searchParams;
  const errorText = resolvedParams.error ? ERROR_MESSAGES[resolvedParams.error] ?? "Unable to log you in right now." : null;
  const nextPath =
    typeof resolvedParams.next === "string" &&
    resolvedParams.next.startsWith("/") &&
    !resolvedParams.next.startsWith("//")
      ? resolvedParams.next
      : undefined;
  const loginHref = nextPath
    ? `/api/auth/discord/login?next=${encodeURIComponent(nextPath)}`
    : "/api/auth/discord/login";

  return (
    <div className="grid min-h-screen w-full lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col justify-between px-8 py-8 sm:px-14">
        <span className="text-base font-bold tracking-tight text-white">Seisen</span>

        <div className="max-w-sm py-16">
          <h1 className="text-5xl font-bold leading-[1.02] tracking-tight text-white">Run your server from one place.</h1>
          <p className="mt-4 text-slate-400">Sign in with Discord to manage announcements, moderation, tickets and keys.</p>

          {errorText && (
            <p className="mt-6 border-l-2 border-rose-500 pl-3 text-sm text-rose-300">{errorText}</p>
          )}

        <a
          href={loginHref}
          className="mt-8 inline-flex h-11 items-center gap-2 rounded-md bg-[#5865f2] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#4752c4]"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M20.317 4.3698a19.791 19.791 0 0 0-4.8851-1.5152.074.074 0 0 0-.0785.0371 13.587 13.587 0 0 0-.6084 1.2648 18.27 18.27 0 0 0-5.487 0 13.134 13.134 0 0 0-.6171-1.2648.077.077 0 0 0-.0785-.037A19.736 19.736 0 0 0 3.677 4.3698a.066.066 0 0 0-.0315.0276C.5334 9.0467-.32 13.5799.099 18.0578a.082.082 0 0 0 .0315.0561 19.924 19.924 0 0 0 6.0409 3.0615.078.078 0 0 0 .0842-.0276 14.091 14.091 0 0 0 1.2352-1.9942.076.076 0 0 0-.0416-.1057 13.107 13.107 0 0 1-1.872-.8923.077.077 0 0 1-.0077-.1277c.1258-.0943.2498-.1923.3689-.2914a.074.074 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0617 0a.074.074 0 0 1 .0789.0094c.119.0991.2431.1981.369.2924a.077.077 0 0 1-.0066.1276 12.299 12.299 0 0 1-1.873.8923.076.076 0 0 0-.0409.1067c.3604.698.775 1.3588 1.2408 1.993a.076.076 0 0 0 .0842.0286 19.907 19.907 0 0 0 6.0419-3.0615.082.082 0 0 0 .0315-.0552c.5004-5.177-.838-9.6739-3.5485-13.6607a.061.061 0 0 0-.0315-.028Z" />
              <path d="M8.02 15.331c-1.183 0-2.158-1.086-2.158-2.419 0-1.334.956-2.419 2.158-2.419 1.211 0 2.167 1.095 2.158 2.419 0 1.333-.957 2.419-2.158 2.419Zm7.975 0c-1.183 0-2.158-1.086-2.158-2.419 0-1.334.956-2.419 2.158-2.419 1.211 0 2.167 1.095 2.158 2.419 0 1.333-.947 2.419-2.158 2.419Z" />
            </svg>
          Continue with Discord
        </a>
        </div>

        <p className="text-xs text-slate-600">We only request your identity and server list.</p>
      </div>

      <div className="hidden border-l border-white/[0.08] lg:block" style={{ background: "oklch(0.2 0.02 50)" }}>
        <div className="flex h-full flex-col justify-end gap-6 p-14">
          <ul className="max-w-md space-y-4 text-lg text-slate-300">
            <li>Write an announcement once, duplicate it for the next one.</li>
            <li>Catch spam and scam accounts before members see them.</li>
            <li>Tickets, key panels and giveaways in the same dashboard.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
