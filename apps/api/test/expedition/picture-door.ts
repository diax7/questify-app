import { createServer, get, request, type Server } from "node:http";

type Door = Readonly<{ host: string; api: number; origin: string }>;

/**
 * The preview's front door. The pages follow a picture's link only to an https media host, which a preview does not have: here
 * the link's picture itself is the answer. Everything else passes through as it is.
 */
export const pictureDoor = ({ host, api, origin }: Door): Server =>
  createServer((incoming, outgoing) => {
    const broken = () =>
      void (outgoing.headersSent ? outgoing.destroy() : outgoing.writeHead(502).end());
    const { method, headers, url = "/" } = incoming;
    const onward = request({ host, port: api, path: url, method, headers }, (answer) => {
      const link = answer.headers.location;
      if (answer.statusCode === 302 && link?.startsWith(`${origin}/v1/media/`) === true) {
        answer.resume();
        get({ host, port: api, path: link.slice(origin.length) }, (picture) => {
          outgoing.writeHead(picture.statusCode ?? 502, picture.headers);
          picture.pipe(outgoing);
        }).on("error", broken);
        return;
      }
      outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(outgoing);
    });
    onward.on("error", broken);
    outgoing.on("close", () => void onward.destroy());
    incoming.pipe(onward);
  });
