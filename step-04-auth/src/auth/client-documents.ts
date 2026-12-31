// An AI app such as Claude or ChatGPT introduces itself with a web address. Our server
// reads the document at that address to learn the app's name and where to send people
// back (a "Client ID Metadata Document").

// We read documents only from these sites. Without a list, a stranger could make our
// server call any address they choose. To support another app, add its maker's site.
const ALLOWED_HOSTS = new Set(["claude.ai", "claude.com", "chatgpt.com"]);

export function isDocumentAllowed(address: string): boolean {
	const url = URL.parse(address);
	return url !== null && url.protocol === "https:" && ALLOWED_HOSTS.has(url.host);
}

// "manual" means we never follow a redirect, because it could lead to a site that isn't
// on the list. Better Auth then refuses the redirect (301, 302, 303, 307 or 308) and
// accepts 304, which means "the copy you already have is still right".
export async function fetchClientDocument(
	input: RequestInfo | URL,
	init?: RequestInit,
): Promise<Response> {
	const address = input instanceof Request ? input.url : String(input);
	if (!isDocumentAllowed(address)) {
		throw new TypeError("This site is not on the list of allowed AI apps.");
	}
	return fetch(address, { ...init, redirect: "manual" });
}
