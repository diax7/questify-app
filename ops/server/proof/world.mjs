// The outside world, pretended, for the proof of our own server's kit (ops/server/proof/README.md): Google's and Resend's
// mail, Msegat's SMS, the list of breached passwords, a mail server and a webhook for the alerts. It runs in a container on a
// network without a way out, under the providers' real names, so nothing a proof does can reach anybody. Whatever arrives is
// added to inbox.jsonl in the folder it is given: one line each, `{kind, to, subject, text}`.
import { appendFileSync, readFileSync } from "node:fs";
import { createServer as createHttpsServer } from "node:https";
import { createServer } from "node:net";
import { createSecureContext, TLSSocket } from "node:tls";

const [folder] = process.argv.slice(2);
const pair = {
  key: readFileSync(`${folder}/world.key`),
  cert: readFileSync(`${folder}/world.crt`),
};
const keep = (entry) =>
  appendFileSync(
    `${folder}/inbox.jsonl`,
    `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`,
  );

/** The headers and the body of a mail, or of one of its parts. */
function readPart(raw) {
  const gap = /\r?\n\r?\n/.exec(raw);
  const lines = raw
    .slice(0, gap.index)
    .replace(/\r?\n[ \t]+/g, " ")
    .split(/\r?\n/);
  const headers = Object.fromEntries(
    lines.map((line) => {
      const [name, ...value] = line.split(":");
      return [name.toLowerCase(), value.join(":").trim()];
    }),
  );
  return { headers, body: raw.slice(gap.index + gap[0].length) };
}

const plain = (text) => Buffer.from(text, "base64").toString();

/** The words of a mail; when it has several parts, those of the first, which is the plain one. */
function wordsOf({ headers, body }) {
  const [, border] = /boundary="?([^";]+)/i.exec(headers["content-type"]) ?? [];
  if (border) return wordsOf(readPart(body.split(`--${border}`)[1].trimStart()));
  return headers["content-transfer-encoding"] === "base64" ? plain(body) : body;
}

function readMail(raw) {
  const mail = readPart(raw);
  const { to, subject = "" } = mail.headers;
  const readable = subject.replace(/=\?utf-8\?b\?([^?]+)\?= ?/gi, (_, text) => plain(text));
  return { to, subject: readable, text: wordsOf(mail) };
}

const json = (value) => [200, "application/json", JSON.stringify(value)];

/** What each pretended name answers. */
const NAMES = {
  "oauth2.googleapis.com": () =>
    json({ access_token: "proof", expires_in: 3600, token_type: "Bearer" }),
  "gmail.googleapis.com": ({ body }) => {
    keep({ kind: "mail", ...readMail(Buffer.from(JSON.parse(body).raw, "base64url").toString()) });
    return json({ id: "proof" });
  },
  "api.resend.com": ({ body }) => {
    const mail = JSON.parse(body);
    keep({ kind: "mail", to: [mail.to].flat()[0], subject: mail.subject, text: mail.text });
    return json({ id: "proof" });
  },
  "www.msegat.com": ({ body }) => {
    const message = JSON.parse(body);
    keep({ kind: "sms", to: message.numbers, text: message.msg });
    return json({ code: "1", message: "Success" });
  },
  // Every password is unbreached: the answer lists one made-up ending.
  "api.pwnedpasswords.com": () => [200, "text/plain", `${"0".repeat(35)}:0\r\n`],
  "hooks.example.test": ({ body, headers }) => {
    const alerts = JSON.parse(body).alerts.map((one) => `${one.status} ${one.labels.alertname}`);
    keep({
      kind: "webhook",
      to: headers.authorization ?? "nobody",
      subject: alerts.join(", "),
      text: body,
    });
    return json({});
  },
};

createHttpsServer(pair, (request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const answer = NAMES[(request.headers.host ?? "").split(":")[0]];
    const [status, type, text] = answer
      ? answer({ body: Buffer.concat(chunks).toString(), headers: request.headers })
      : [404, "text/plain", "nobody here"];
    response.writeHead(status, { "content-type": type }).end(text);
  });
}).listen(443);

/** A mail server for the alerts: TLS after STARTTLS, any name and password, every message kept. */
function speakSmtp(socket, secure) {
  let [buffer, letter] = ["", undefined];
  const answers = {
    EHLO: secure ? "250-proof\r\n250 AUTH PLAIN" : "250-proof\r\n250 STARTTLS",
    AUTH: "235 welcome",
    DATA: "354 end with a lone dot",
    QUIT: "221 bye",
  };
  const onLine = (line) => {
    if (letter !== undefined) {
      if (line !== ".") return void (letter += `${line}\n`);
      keep({ kind: "alert mail", ...readMail(letter) });
      letter = undefined;
      return void socket.write("250 kept\r\n");
    }
    const word = line.slice(0, 4).toUpperCase();
    if (word === "STAR") {
      socket.removeAllListeners("data");
      socket.write("220 go on\r\n");
      const inner = new TLSSocket(socket, {
        isServer: true,
        secureContext: createSecureContext(pair),
      });
      inner.on("error", () => {});
      return void speakSmtp(inner, true);
    }
    if (word === "DATA") letter = "";
    socket.write(`${answers[word] ?? "250 ok"}\r\n`);
  };
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (let end = buffer.indexOf("\r\n"); end >= 0; end = buffer.indexOf("\r\n")) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      onLine(line);
    }
  });
}
createServer((socket) => {
  socket.on("error", () => {});
  socket.write("220 proof ESMTP\r\n");
  speakSmtp(socket, false);
}).listen(587);
