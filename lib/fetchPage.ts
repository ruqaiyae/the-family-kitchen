// Fetches a public web page for the recipe importer. Runs only on the server.
//
// A link someone pastes could point anywhere, including at addresses that only make sense inside
// a hosting network (127.0.0.1, 10.x.x.x, cloud metadata at 169.254.169.254). So every address a
// link resolves to is checked as the connection is made, including after redirects, and private
// addresses are refused. Pages are capped in size and time, and nothing is stored.
import "server-only";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";

const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const USER_AGENT = "Mozilla/5.0 (compatible; TheFamilyKitchen/1.0; +https://the-family-kitchen-app.vercel.app)";

export class PageError extends Error {
  constructor(public reason: "bad_url" | "private" | "unreachable" | "refused" | "not_found" | "not_html" | "too_big" | "timeout") {
    super(reason);
  }
}

function v4Private(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

/** True for loopback, private, link-local, shared and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return v4Private(ip);
  if (!net.isIPv6(ip)) return true;
  const low = ip.toLowerCase();
  const mapped = low.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return v4Private(mapped[1]);
  return (
    // ::, ::1, and IPv4 written inside IPv6 (::ffff:7f00:1 is 127.0.0.1): never a public web page.
    low.startsWith("::") ||
    /^f[cd]/.test(low) || // unique local fc00::/7
    /^fe[89ab]/.test(low) || // link-local fe80::/10
    /^ff/.test(low) || // multicast
    low.startsWith("64:ff9b:") || low.startsWith("2001:db8") || low.startsWith("100::")
  );
}

/** DNS lookup that refuses private addresses, used by the connection itself (so no later swap is possible). */
const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as dns.LookupAddress[];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      return callback(Object.assign(new Error("private address"), { code: "EPRIVATE" }), "", 4);
    }
    if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

/** A link people can paste: http(s), a real host name, the usual ports, no user name or password. */
export function checkUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new PageError("bad_url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new PageError("bad_url");
  if (url.username || url.password) throw new PageError("bad_url");
  if (url.port && url.port !== "80" && url.port !== "443") throw new PageError("bad_url");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new PageError("private");
  } else if (!host.includes(".") || /\.(local|localhost|internal|lan|home|corp)$/i.test(host)) {
    throw new PageError("private");
  }
  return url;
}

function get(url: URL, msLeft: number): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Readable }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.get(
      url,
      {
        lookup: safeLookup,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Encoding": "gzip, deflate, br",
          "Accept-Language": "en",
        },
      },
      (res) => {
        clearTimeout(timer);
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: res });
      },
    );
    const timer = setTimeout(() => req.destroy(new PageError("timeout")), msLeft);
    req.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      if (e instanceof PageError) reject(e);
      else reject(new PageError(e.code === "EPRIVATE" ? "private" : "unreachable"));
    });
  });
}

async function readBody(res: { headers: http.IncomingHttpHeaders; body: Readable }, msLeft: number): Promise<string> {
  const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
  let stream: Readable = res.body;
  if (enc === "gzip" || enc === "x-gzip") stream = res.body.pipe(zlib.createGunzip());
  else if (enc === "deflate") stream = res.body.pipe(zlib.createInflate());
  else if (enc === "br") stream = res.body.pipe(zlib.createBrotliDecompress());

  const chunks: Buffer[] = [];
  let size = 0;
  const deadline = setTimeout(() => stream.destroy(new PageError("timeout")), msLeft);
  try {
    for await (const chunk of stream) {
      size += (chunk as Buffer).length;
      if (size > MAX_BYTES) {
        res.body.destroy();
        throw new PageError("too_big");
      }
      chunks.push(chunk as Buffer);
    }
  } catch (e) {
    throw e instanceof PageError ? e : new PageError("unreachable");
  } finally {
    clearTimeout(deadline);
  }
  const charset = String(res.headers["content-type"] ?? "").match(/charset=([\w-]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(Buffer.concat(chunks));
  } catch {
    return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
  }
}

/** The page's HTML and the address it ended up at after redirects. */
export async function fetchPage(start: URL): Promise<{ html: string; finalUrl: URL }> {
  let url = start;
  // One time limit for everything, redirects included, so there's time left to read the recipe.
  const end = Date.now() + TIMEOUT_MS;
  const msLeft = () => Math.max(1, end - Date.now());
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await get(url, msLeft());
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      res.body.resume();
      url = checkUrl(new URL(res.headers.location, url).toString());
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      res.body.resume();
      throw new PageError("refused");
    }
    if (res.status === 404 || res.status === 410) {
      res.body.resume();
      throw new PageError("not_found");
    }
    if (res.status < 200 || res.status >= 300) {
      res.body.resume();
      throw new PageError("unreachable");
    }
    const type = String(res.headers["content-type"] ?? "");
    if (type && !/html|xml/i.test(type)) {
      res.body.resume();
      throw new PageError("not_html");
    }
    return { html: await readBody(res, msLeft()), finalUrl: url };
  }
  throw new PageError("unreachable");
}
