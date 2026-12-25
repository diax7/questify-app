/** One line of the guide's table: who it is, what opens for them, and the page to start from. */
export type Account = Readonly<{
  email: string;
  name: string;
  sees: string;
  /** Where to sign in: the player app in the browser, the native app (operators), or the staff pages. */
  place: "player" | "phone" | "staff";
}>;

export type GuideOptions = Readonly<{
  web: string;
  password: string;
  accounts: readonly Account[];
}>;

const PLACES: Readonly<Record<Account["place"], Readonly<{ label: string; path?: string }>>> = {
  player: { label: "Event page", path: "/en/e/LANTERN" },
  phone: { label: "Phone app" },
  staff: { label: "Staff sign-in", path: "/en/sign-in" },
};

const link = (href: string, label: string, more = "") =>
  `<a target="_blank" rel="noopener" href="${href}"${more}>${label}</a>`;

function row(web: string, account: Account): string {
  const place = PLACES[account.place];
  const start = place.path === undefined ? place.label : link(web + place.path, place.label);
  return `<tr data-email="${account.email}"><th scope="row">${account.name}</th><td><code>${account.email}</code></td><td>${account.sees}</td><td>${start}</td><td class="code"><output>–</output></td></tr>`;
}

const STYLE = `
:root{--page:#F6E8CE;--paper:#FBF2DF;--ivory:#FFFCF3;--ink:#352517;--quiet:#533824;--rule:#DBBE8F;--palm:#164D41}
*{box-sizing:border-box}
body{margin:0 auto;padding:clamp(20px,5vw,56px) 20px;max-width:1080px;background:var(--page);color:var(--ink);font:1rem/1.5 "DM Sans",system-ui,sans-serif}
h1,h2{font-family:Fraunces,Georgia,"Times New Roman",serif;font-weight:600;line-height:1.15;margin:0}
h1{font-size:clamp(1.8rem,5vw,2.6rem)}h2{font-size:1.25rem;margin:0 0 12px}
header{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:baseline;justify-content:space-between;margin-bottom:24px}
nav{display:flex;flex-wrap:wrap;gap:16px}
a{color:var(--palm);font-weight:600;text-underline-offset:3px}
a:focus-visible,code:focus-visible{outline:3px solid var(--palm);outline-offset:2px;border-radius:4px}
section{margin:0 0 20px;padding:20px 24px;background:var(--paper);border:1px solid var(--rule);border-radius:16px}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:12px 14px 12px 0;text-align:start;vertical-align:baseline;border-top:1px solid var(--rule)}
thead th{border-top:0;color:var(--quiet);font-size:.85rem;font-weight:600}
tbody th{font-weight:700;white-space:nowrap}
code{font:600 .95rem/1.4 ui-monospace,Menlo,Consolas,monospace;user-select:all;white-space:nowrap}
.code output{font:700 1.15rem/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;user-select:all;color:var(--palm)}
#others{margin:0;padding:0;list-style:none}#others li{display:flex;gap:16px;padding:8px 0;border-top:1px solid var(--rule)}
#others li:first-child{border-top:0}#others:empty{display:none}
#state{margin:0;color:var(--quiet)}
@media (max-width:760px){
thead{display:none}
tbody tr{display:grid;grid-template-columns:1fr auto;gap:2px 16px;padding:14px 0;border-top:1px solid var(--rule)}
tbody tr:first-child{border-top:0;padding-top:0}
tbody th,tbody td{padding:0;border:0}
tbody td:nth-child(2),tbody td:nth-child(3){grid-column:1/-1}
tbody .code{grid-area:1/2;text-align:end}
}
`;

const SCRIPT = `
const others = document.getElementById("others");
const state = document.getElementById("state");
const rows = new Map([...document.querySelectorAll("tr[data-email]")].map((row) => [row.dataset.email, row.querySelector("output")]));
function show(codes) {
  const extra = [];
  for (const [to, code] of Object.entries(codes)) {
    const cell = rows.get(to);
    if (cell === undefined) extra.push([to, code]);
    else if (cell.textContent !== code) cell.textContent = code;
  }
  const lines = extra.map(([to, code]) => {
    const line = document.createElement("li");
    const address = document.createElement("code");
    const value = document.createElement("b");
    address.textContent = to;
    value.textContent = code;
    line.append(address, value);
    return line;
  });
  others.replaceChildren(...lines);
  state.textContent = extra.length === 0 ? "Any other @lantern.test address makes a new player." : "";
}
async function update() {
  try {
    show((await (await fetch("/mail")).json()).codes);
  } catch {
    state.textContent = "The preview has stopped.";
  }
  setTimeout(update, 1600);
}
update();
`;

/** The preview's own start page: every account with its latest sign-in code beside it, and the way in for each. */
export function guidePage({ web, password, accounts }: GuideOptions): string {
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Questify · Riyadh Lantern Trail</title>
<style>${STYLE}</style>
<header><h1>Riyadh Lantern Trail</h1><nav>${link(web + "/en/e/LANTERN", "English")}${link(web + "/ar/e/LANTERN", "العربية", ' lang="ar"')}</nav></header>
<section><h2>Accounts</h2><div class="scroll"><table>
<thead><tr><th scope="col">Who</th><th scope="col">Email</th><th scope="col">What you see</th><th scope="col">Start</th><th scope="col">Code</th></tr></thead>
<tbody>${accounts.map((account) => row(web, account)).join("")}</tbody>
</table></div></section>
<section><h2>Staff password</h2><code>${password}</code></section>
<section><h2>Other codes</h2><ul id="others"></ul><p id="state" role="status"></p></section>
<script>${SCRIPT}</script></html>`;
}
