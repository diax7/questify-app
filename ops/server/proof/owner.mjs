// The first platform owner, as a person does it: owner.mjs password  takes the link from the mail and chooses a password;
// owner.mjs sign-in  signs in through the door (password, then the code from the mail) and says what the account may do.
import {
  CONSOLE,
  staffConsole,
  letter,
  notes,
  remember,
  staffSignsIn,
  website,
} from "./visitor.mjs";

const EMAIL = "owner@example.test";
const [step] = process.argv.slice(2);

if (step === "password") {
  const token = await letter("mail", EMAIL, /#token=([\w-]+)/, 0);
  const password = `Proof-${crypto.randomUUID()}`;
  await website.call("POST", "/v1/staff/auth/reset/confirm", {
    body: { token, newPassword: password },
    expect: [204],
  });
  remember({ owner: { email: EMAIL, password } });
  process.stdout.write("The link in the mail works; a password is set.\n");
}
if (step === "sign-in") {
  const { email, password } = notes().owner;
  const cookie = await staffSignsIn(website, email, password);
  const { body } = await website.call("GET", "/v1/staff/me", { cookie });
  // The staff console is another name, so it asks for a sign-in of its own.
  const consoleCookie = await staffSignsIn(staffConsole, email, password);
  const page = await fetch(`${CONSOLE}/en/console`, { headers: { cookie: consoleCookie } });
  remember({ owner: { email, password, cookie, consoleCookie } });
  process.stdout.write(
    `${JSON.stringify({ role: body.account?.platformRole ?? body.platformRole, console: page.status })}\n`,
  );
}
