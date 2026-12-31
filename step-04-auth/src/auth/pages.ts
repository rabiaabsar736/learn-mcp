// The three pages a person sees while connecting an AI app. An app sends the person
// here with details in the address, signed by Better Auth. Each page sends those
// details back unchanged, and Better Auth refuses them if anyone has edited them.

type Page = { title: string; body: string; script: string };

// Shared by all three pages. Text from outside, such as an app's name, is only ever
// put on the page as textContent, so it can't add HTML or code of its own.
const SHARED_SCRIPT = `
const details = location.search.slice(1);
const say = (text) => { document.getElementById("message").textContent = text; };
async function call(path, body) {
	const response = await fetch("/api/auth" + path, body && {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	const answer = await response.json().catch(() => null);
	if (!response.ok) {
		throw new Error(answer?.error_description ?? answer?.message ?? "Something went wrong.");
	}
	return answer;
}
// Runs one action for a click: no second click while it runs, and errors are shown.
async function run(action) {
	const buttons = document.querySelectorAll("button");
	buttons.forEach((button) => { button.disabled = true; });
	say("One moment…");
	try {
		await action();
	} catch (error) {
		say(error.message + " Please go back to your AI app and connect again.");
		buttons.forEach((button) => { button.disabled = false; });
	}
}
`;

const pages: Record<string, Page> = {
	"/sign-in": {
		title: "Sign in",
		body: `<p>Sign in to use your notes from your AI app.</p>
<button id="google">Sign in with Google</button>`,
		script: `
document.getElementById("google").onclick = () => run(async () => {
	if (!details) throw new Error("This page opens from an AI app.");
	const { url } = await call("/sign-in/social", {
		provider: "google",
		callbackURL: "/signed-in",
		errorCallbackURL: "/sign-in-failed",
		oauth_query: details,
	});
	location.assign(url);
});`,
	},
	"/choose-company": {
		title: "Choose a company",
		body: `<p>Which company's notes do you want to use? To change it later, connect again.</p>
<div id="companies"></div>`,
		script: `
run(async () => {
	const companies = await call("/organization/list");
	for (const company of companies) {
		const button = document.createElement("button");
		button.textContent = company.name;
		button.onclick = () => run(async () => {
			await call("/organization/set-active", { organizationId: company.id });
			const { url } = await call("/oauth2/continue", { postLogin: true, oauth_query: details });
			location.assign(url);
		});
		document.getElementById("companies").append(button);
	}
	say("");
});`,
	},
	"/allow": {
		title: "Allow access?",
		body: `<p><strong id="app">An app</strong> wants to read, create and delete <strong>your own notes</strong> in <strong id="company">your company</strong>.</p>
<p>After you allow it, you go back to <strong id="site"></strong>. If you didn't start this, choose Don't allow.</p>
<button id="yes">Allow</button> <button id="no" class="quiet">Don't allow</button>`,
		script: `
const params = new URLSearchParams(details);
const answer = (accept) => run(async () => {
	const { url } = await call("/oauth2/consent", { accept, oauth_query: details });
	location.assign(url);
});
document.getElementById("yes").onclick = () => answer(true);
document.getElementById("no").onclick = () => answer(false);
run(async () => {
	document.getElementById("site").textContent = new URL(params.get("redirect_uri")).host;
	const [app, companies, session] = await Promise.all([
		call("/oauth2/public-client?client_id=" + encodeURIComponent(params.get("client_id"))),
		call("/organization/list"),
		call("/get-session"),
	]);
	if (app.client_name) document.getElementById("app").textContent = app.client_name;
	const company = companies.find(({ id }) => id === session.session.activeOrganizationId);
	if (company) document.getElementById("company").textContent = company.name;
	document.querySelectorAll("button").forEach((button) => { button.disabled = false; });
	say("");
});`,
	},
	"/signed-in": {
		title: "You are signed in",
		body: "<p>You can close this page and go back to your AI app.</p>",
		script: "",
	},
	"/sign-in-failed": {
		title: "Sign-in didn't work",
		body: "<p>Nothing was shared. Please go back to your AI app and connect again.</p>",
		script: "",
	},
};

// Returns the page at this address, or null if there is none.
export function servePage(request: Request): Response | null {
	const page = pages[new URL(request.url).pathname];
	if (page === undefined || request.method !== "GET") return null;

	// Only the script that carries this random number may run on the page.
	const nonce = crypto.randomUUID();
	const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title} - Stockroom Notes</title>
<style nonce="${nonce}">
:root { color-scheme: light dark; }
body { font: 1.1rem/1.5 system-ui, sans-serif; max-width: 28rem; margin: 15vh auto; padding: 0 1rem; }
button { font: inherit; padding: .6rem 1.2rem; margin: .3rem 0; border: 1px solid #1a56db; border-radius: .5rem; background: #1a56db; color: #fff; cursor: pointer; }
button.quiet { background: transparent; color: inherit; border-color: currentColor; }
button:disabled { opacity: .5; cursor: default; }
#companies button { display: block; width: 100%; }
</style>
</head>
<body>
<main>
<h1>${page.title}</h1>
${page.body}
<p id="message" role="status"></p>
</main>
<script nonce="${nonce}">${SHARED_SCRIPT}${page.script}</script>
</body>
</html>`;

	return new Response(html, {
		headers: {
			"Content-Type": "text/html; charset=utf-8",
			// No other site may show this page inside its own, to trick someone into clicking.
			"Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
			"Referrer-Policy": "no-referrer",
			"Cache-Control": "no-store",
		},
	});
}
