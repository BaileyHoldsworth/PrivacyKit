/**
 * Programmatic /http-status/<code>/ reference pages, plus the /http-status/
 * index that links to every one of them.
 *
 * Covers every value in the IANA HTTP Status Code Registry (checked against
 * the registry as last updated 2026-12-08), the reserved 418, and the
 * unofficial codes people actually meet in logs and error pages: nginx's
 * internal 444 and 494 to 499, and Cloudflare's 52x family plus 530.
 *
 * Every entry is hand-written. Prose fields accept two bits of inline markup,
 * rendered by src/lib/http-status.ts: `code spans` and [link text](/path/).
 */

export const HTTP_STATUS_UPDATED = '2026-12-17';

export type StatusClass = 1 | 2 | 3 | 4 | 5;

export interface HeaderNote {
  /** Header field name, e.g. "Retry-After". */
  name: string;
  /** What it does alongside this status, one or two sentences. */
  note: string;
}

export interface HttpStatus {
  code: number;
  /** Reason phrase as registered, or as the vendor names it, in title case. */
  name: string;
  /**
   * official: a live IANA registration. reserved: listed as "(Unused)" in the
   * registry (306, 418). unofficial: a vendor's private code, never registered.
   */
  kind: 'official' | 'reserved' | 'unofficial';
  /** Registry caveats worth flagging on the page. */
  state?: 'deprecated' | 'obsolete' | 'temporary';
  /** Who uses an unofficial code. */
  vendor?: 'nginx' | 'Cloudflare';
  /** Where it is defined, as shown: "RFC 9110 §15.5.5", "nginx ssl module docs". */
  source: string;
  /** Link to that definition. */
  sourceUrl: string;
  /** Former or alternative reason phrases people still search for. */
  aka?: string[];
  /** One line for the index table, under 90 characters, no trailing full stop. */
  short: string;
  /** The one-sentence plain-English answer that opens the page: "A 404 means ...". */
  answer: string;
  /** Title without the " | PrivacyKit" suffix, max 52 characters. Omit to use titleFor(). */
  title?: string;
  /** Meta description, 120-165 characters, unique sitewide. */
  description: string;
  /** What the spec says and when servers send it. One string per paragraph. */
  meaning: string[];
  /** Cacheable by default? One or two sentences for the facts table. */
  cache: string;
  /** Can the client retry? One or two sentences for the facts table. */
  retry: string;
  /** Header fields that go with this status. */
  headers: HeaderNote[];
  /** Heading for the fixes section; defaults per page. */
  fixHeading?: string;
  /** "If you're visiting a site" list. Omit where a visitor has nothing to fix (most 1xx and 2xx). */
  visitor?: string[];
  /** "If you run the site" list: causes, fixes and server specifics. */
  owner: string[];
  /** Raw example response: status line, headers, blank line, optional body. */
  example: string;
  /**
   * Heading for the example block when it is not a response (nginx's 444 and
   * 499 are never sent, so their example is a log line). Default: "Example <code> response".
   */
  exampleHeading?: string;
  /** Related codes, linked in order; the first two name the comparison heading. */
  related: number[];
  /** Comparison paragraphs against the related codes. */
  compare: string[];
  /** Tool slugs for the Related tools block; defaults per class. */
  tools?: string[];
}

export const CLASS_INFO: Record<StatusClass, { range: string; name: string; summary: string }> = {
  1: {
    range: '1xx',
    name: 'Informational',
    summary:
      'Interim responses sent before the final one. The request is still being processed; a client that does not expect them can discard them, except 101, which changes the protocol on the connection.',
  },
  2: {
    range: '2xx',
    name: 'Success',
    summary:
      'The server received, understood and accepted the request. Which 2xx code tells the client what kind of success: content returned, a resource created, work queued, or nothing to send back.',
  },
  3: {
    range: '3xx',
    name: 'Redirection',
    summary:
      'The client has to take a further step, usually following the URL in the Location header. The codes differ on two questions: is the move permanent, and may the client change POST to GET.',
  },
  4: {
    range: '4xx',
    name: 'Client error',
    summary:
      'The server thinks the request itself is at fault: malformed, unauthenticated, forbidden, aimed at nothing, or too large or too frequent. Sending the same request again normally fails the same way.',
  },
  5: {
    range: '5xx',
    name: 'Server error',
    summary:
      'The request may well have been fine, but the server or something behind it failed to answer it. Many 5xx responses are temporary, which is why retries with backoff are the standard client response.',
  },
};

export const classOf = (code: number): StatusClass => Math.floor(code / 100) as StatusClass;

/** "Official", "Reserved" or "Unofficial (nginx)" plus any registry caveat, for the facts table. */
export function statusLabel(s: HttpStatus): string {
  if (s.kind === 'unofficial') return `Unofficial: ${s.vendor ?? 'vendor'} only, not in the IANA registry`;
  if (s.kind === 'reserved') return 'Reserved: listed as (Unused) in the IANA registry, not assignable';
  if (s.state === 'deprecated') return 'Official, but deprecated: registered with IANA and no longer recommended';
  if (s.state === 'obsolete') return 'Official, but obsoleted: its defining RFC was moved to Historic status';
  if (s.state === 'temporary') return 'Official, provisional: a temporary IANA registration, currently due to expire on 2027-11-13';
  return 'Official: registered in the IANA HTTP Status Code Registry';
}

/** Page title without the suffix: the longest candidate that fits in 52 characters. */
export function titleFor(s: HttpStatus): string {
  if (s.title) return s.title;
  const base = `HTTP ${s.code} ${s.name}`;
  const broken = classOf(s.code) >= 4;
  const candidates = broken
    ? [`${base}: What It Means and How to Fix It`, `${base}: Meaning, Causes and Fixes`, `${base}: Causes and Fixes`, `${s.code} ${s.name}: Causes and Fixes`, base]
    : [`${base}: Meaning, Headers and Examples`, `${base}: Meaning and Examples`, `${base} Explained`, base];
  return candidates.find((t) => t.length <= 52) ?? `${s.code} ${s.name}`;
}

/** Tool slugs used when an entry does not list its own. */
export const CLASS_TOOLS: Record<StatusClass, string[]> = {
  1: ['url-encoder-decoder', 'json-formatter', 'dns-lookup'],
  2: ['json-formatter', 'jwt-decoder', 'base64-encoder-decoder'],
  3: ['url-cleaner', 'url-encoder-decoder', 'dns-lookup'],
  4: ['url-encoder-decoder', 'jwt-decoder', 'what-is-my-ip'],
  5: ['dns-lookup', 'what-is-my-ip', 'whois-lookup'],
};

const ENTRIES: HttpStatus[] = [
  {
    code: 100,
    name: 'Continue',
    kind: 'official',
    source: 'RFC 9110 §15.2.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.2.1',
    short: 'Headers received and not rejected; the client may now send the request body',
    answer:
      'A 100 means the server has read the request headers, has not rejected them, and is ready for the client to send the body.',
    description:
      'HTTP 100 Continue tells a client its headers passed and the body can follow. How Expect: 100-continue works, why curl pauses, and what servers send back.',
    meaning: [
      "RFC 9110 §15.2.1 defines 100 Continue as an interim response: the initial part of the request has arrived and has not yet been rejected, and the server intends to send a final response once the whole request has been received and acted on. It exists for one handshake. A client about to upload a large body sends its headers with `Expect: 100-continue` and waits; the server either answers 100, inviting the body, or goes straight to a final status such as 401 or 413 so the client never wastes the upload.",
      'Clients do not wait forever. curl, which adds the expectation by itself for larger uploads, gives the server one second by default (`--expect100-timeout`) and then sends the body regardless. A 100 is never the end of an exchange: the final status, often [201](/http-status/201/) or 200, always follows on the same connection.',
    ],
    cache: 'No. Interim 1xx responses are never stored; caches and clients keep only final responses.',
    retry: 'Not applicable. A 100 is a go-ahead, and the next step is to send the body, not to repeat the request.',
    headers: [
      {
        name: 'Expect',
        note: 'The request header `Expect: 100-continue` is what asks for this response. It is the only expectation RFC 9110 defines; anything else may be answered with [417](/http-status/417/).',
      },
    ],
    fixHeading: 'Handling 100 Continue on a server',
    owner: [
      'Most servers answer the expectation for you. nginx sends the 100 when it starts reading the body, and Node.js replies automatically unless you listen for the `checkContinue` event, which lets you inspect the headers and refuse an upload before a byte of it arrives.',
      'Refuse early when you can. If the declared `Content-Length` is over your limit or the credentials are bad, return the final status instead of 100, and the client skips the upload entirely.',
      "If a client stalls for about a second before every upload, something between it and the app is swallowing the 100. Older proxies and some API gateways do this; removing the header from curl with `-H 'Expect:'` confirms the diagnosis.",
    ],
    example: `HTTP/1.1 100 Continue

HTTP/1.1 201 Created
Date: Mon, 07 Dec 2026 22:48:15 GMT
Location: /uploads/7f3c2a/backup-2026-12.tar.zst
Content-Type: application/json

{"id":"7f3c2a","bytes":734003200}`,
    related: [417, 101, 413],
    compare: [
      '100 vs 417: a 100 accepts the `Expect` header and invites the body, whereas 417 Expectation Failed says the server cannot meet the expectation at all, typically because a proxy in the path does not support it, so the client should resend without `Expect`.',
      '100 vs 101: both are interim, but 101 changes the protocol on the connection instead of continuing the HTTP request. A [413](/http-status/413/) is the final answer that 100-continue most often delivers early: the client learns the file is too big before uploading it.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'hash-generator'],
  },
  {
    code: 101,
    name: 'Switching Protocols',
    kind: 'official',
    source: 'RFC 9110 §15.2.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.2.2',
    short: 'The server agrees to switch the connection to the protocol named in Upgrade',
    answer:
      'A 101 means the server has agreed to stop speaking HTTP/1.1 on this connection and switch to the protocol the client asked for, almost always WebSocket.',
    description:
      'HTTP 101 Switching Protocols is the WebSocket handshake reply. What Upgrade and Connection do, why HTTP/2 has no 101, and fixing sockets behind nginx and Apache.',
    meaning: [
      "RFC 9110 §15.2.2 says 101 Switching Protocols means the server understands the client's `Upgrade` request and is willing to change the application protocol on this connection. The server must send its own `Upgrade` header naming the protocol that takes effect immediately after the blank line ending the 101. From that point the bytes on the socket are no longer HTTP.",
      'Today the code exists almost entirely for WebSocket (RFC 6455). The browser sends `Upgrade: websocket`, `Connection: Upgrade` and a random `Sec-WebSocket-Key`; the server proves it understood by hashing that key with a fixed GUID and returning the result in `Sec-WebSocket-Accept`. HTTP/2 and HTTP/3 forbid 101 because their connections are multiplexed, so WebSocket over HTTP/2 uses an extended CONNECT request (RFC 8441) answered with 200 instead.',
    ],
    cache: 'No. A 101 is an interim response tied to one connection, so there is nothing for a cache to store.',
    retry: 'If the switch fails, open a new connection and send the upgrade request again; a connection that has already changed protocol cannot carry an HTTP retry.',
    headers: [
      { name: 'Upgrade', note: 'Required in the 101, naming the protocol now in force, such as `websocket`.' },
      {
        name: 'Connection',
        note: 'Must list `Upgrade`, because `Upgrade` is a hop-by-hop header that proxies would otherwise drop.',
      },
      {
        name: 'Sec-WebSocket-Accept',
        note: 'WebSocket only: Base64 of the SHA-1 of the client key joined to `258EAFA5-E914-47DA-95CA-C5AB0DC85B11`. For the key `mU2b8dL0yq4vT7rXcE1hZw==` the server must answer `rHxVsY+fz1jTSeDrI2K8ovUfshE=`; any other value makes the browser abort.',
      },
    ],
    fixHeading: 'Getting a 101 through proxies',
    owner: [
      'nginx does not pass upgrades through by default. In the `location` that proxies the socket, set `proxy_http_version 1.1;`, `proxy_set_header Upgrade $http_upgrade;` and `proxy_set_header Connection "upgrade";`. Without them the backend sees a plain GET and answers 200 or 400.',
      'Idle sockets get cut. nginx closes a proxied connection after `proxy_read_timeout` (60 seconds by default) passes with no data, so send WebSocket pings more often than that or raise the timeout for that location.',
      'On Apache, load `mod_proxy_wstunnel`, or add `upgrade=websocket` to the `ProxyPass` line on 2.4.47 and later.',
      'Cloudflare proxies WebSocket on all plans, but until the 101 arrives the socket is still an HTTP request, so a WAF rule that answers it with a challenge page breaks the handshake. Exempt the socket path from challenges.',
    ],
    example: `HTTP/1.1 101 Switching Protocols
Date: Tue, 24 Nov 2026 20:13:58 GMT
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: rHxVsY+fz1jTSeDrI2K8ovUfshE=`,
    related: [426, 100, 200],
    compare: [
      '101 vs 426: a 101 accepts an upgrade the client asked for, while [426 Upgrade Required](/http-status/426/) is the server demanding one the client did not ask for, listing the protocols it wants in its own `Upgrade` header.',
      'A WebSocket endpoint that answers 200 over HTTP/1.1 has ignored the upgrade, usually because a proxy stripped the headers on the way in; over HTTP/2 extended CONNECT, though, 200 is the correct success code. 100 Continue is the other interim response, and it keeps the conversation in HTTP.',
    ],
    tools: ['base64-encoder-decoder', 'hash-generator', 'dns-lookup'],
  },
  {
    code: 102,
    name: 'Processing',
    kind: 'official',
    state: 'deprecated',
    source: 'RFC 2518 §10.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc2518#section-10.1',
    short: 'WebDAV interim reply: the request is still being worked on (deprecated)',
    answer:
      'A 102 means a WebDAV server has received the whole request and is still working on it, and is saying so to stop the client giving up and timing out.',
    description:
      'HTTP 102 Processing was the WebDAV keep-alive for slow requests. Where it was defined, why RFC 4918 dropped it, and what to use instead for long-running work.',
    meaning: [
      'RFC 2518 §10.1 introduced 102 Processing as an interim response telling the client that the server had accepted the complete request but not finished it. The spec suggested sending it once a method had been running for more than 20 seconds, a deliberately arbitrary figure, so that a `COPY` or `DELETE` across a deep collection with `Depth: infinity` would not hit the client timeout.',
      'RFC 4918, which replaced RFC 2518 in 2007, removed the definition because too few clients implemented it. The code remains in the IANA registry pointing at the old RFC, and a handful of WebDAV servers still emit it, but nothing new should depend on it.',
    ],
    cache: 'No. It is an interim response and is never stored.',
    retry: 'Do not retry. The original request is still running, and a second copy may duplicate the work.',
    headers: [
      {
        name: 'Depth',
        note: 'The request header that makes WebDAV operations slow enough to need a 102: `Depth: infinity` applies a method to a collection and everything beneath it.',
      },
    ],
    fixHeading: 'Handling long requests without 102',
    owner: [
      'For new APIs, return [202 Accepted](/http-status/202/) with a `Location` pointing at a job resource the client can poll, rather than holding the connection open with interim responses.',
      'If a WebDAV client chokes on a 102, update it or switch the interim response off on the server; a client that mistakes a 1xx for the final answer reports a bogus failure while the server carries on.',
      'Large `COPY` and `MOVE` jobs are safer split into smaller requests, each of which finishes comfortably inside the 60-second read timeouts common on reverse proxies.',
    ],
    example: `HTTP/1.1 102 Processing

HTTP/1.1 207 Multi-Status
Date: Wed, 02 Sep 2026 11:04:52 GMT
Content-Type: application/xml; charset=utf-8

<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:">...</d:multistatus>`,
    related: [202, 207, 103],
    compare: [
      '102 vs 202: a 102 keeps one connection waiting for the final result; a 202 ends the exchange at once and leaves the client to check back later, which survives proxies, timeouts and dropped connections far better.',
      '102 vs 103: both are interim responses, but 103 Early Hints carries headers the browser can act on, while 102 only says that work continues. The [207 Multi-Status](/http-status/207/) that usually follows a 102 reports the per-resource results of the WebDAV operation.',
    ],
  },
  {
    code: 103,
    name: 'Early Hints',
    kind: 'official',
    source: 'RFC 8297 §2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc8297#section-2',
    short: 'Preliminary headers, usually Link preloads, sent while the final response is prepared',
    answer:
      'A 103 means the server is sending early hints, usually Link headers, so the browser can start preloading files or opening connections while the real response is still being built.',
    description:
      'HTTP 103 Early Hints lets a server send Link preload and preconnect headers before the final response. Browser support, Cloudflare and Node.js setup, and caveats.',
    meaning: [
      'RFC 8297 §2 defines 103 Early Hints as an informational response indicating that the server is likely to send a final response containing the header fields included in the hint. In practice that means `Link` with `rel=preload` or `rel=preconnect`: while the application spends 300 ms querying a database and rendering HTML, the browser is already fetching the stylesheet and connecting to the font host.',
      'The RFC is Experimental, and support is uneven. Chromium-based browsers act on 103 for top-level navigations over HTTP/2 and HTTP/3 and only process the first one they receive; other browsers support less of it. Because any intermediary may drop a 1xx, hints are an optimisation, never a replacement for the same `Link` headers or tags in the final response.',
    ],
    cache: 'No. Hints are interim and are not stored, although a cache may keep the final response that follows them.',
    retry: 'Not applicable. If the hints go missing the page still loads, just without the head start.',
    headers: [
      {
        name: 'Link',
        note: 'Carries the hints, for example `Link: </css/app.4f1e.css>; rel=preload; as=style` or `Link: <https://fonts.example.net>; rel=preconnect`.',
      },
    ],
    fixHeading: 'Sending 103 Early Hints',
    owner: [
      "In Node.js, call `res.writeEarlyHints({ link: '</css/app.4f1e.css>; rel=preload; as=style' })` before starting the slow work; the method has been available since Node 18.11.",
      'On Cloudflare, switch on Early Hints in the Speed settings. The edge remembers the `Link` headers your origin sent in earlier 200 responses for a URL and replays them as a 103 on later requests while it waits for the origin.',
      'Hint only what the final page will definitely use. A preload the page never references wastes bandwidth, and Chrome logs a console warning about it a few seconds after load.',
      'Keep hints valid whatever the outcome. The final response might turn out to be a 404 or a redirect, so never put cookies, cache rules or anything user-specific in a 103.',
    ],
    example: `HTTP/2 103
link: </css/app.4f1e.css>; rel=preload; as=style
link: <https://fonts.example.net>; rel=preconnect

HTTP/2 200
date: Wed, 14 Oct 2026 08:31:40 GMT
content-type: text/html; charset=utf-8
link: </css/app.4f1e.css>; rel=preload; as=style`,
    related: [100, 200, 102],
    compare: [
      '103 vs 100: both arrive before the final response, but a 100 is part of the upload handshake and carries nothing useful, while a 103 exists only to hand over headers early.',
      'Everything in a 103 is provisional. The [200](/http-status/200/) that follows is the authoritative response, and its headers override the hints. 102 Processing, the other interim code still in the registry, just signals that work is under way.',
    ],
    tools: ['url-encoder-decoder', 'dns-lookup', 'json-formatter'],
  },
  {
    code: 104,
    name: 'Upload Resumption Supported',
    kind: 'official',
    state: 'temporary',
    source: 'draft-ietf-httpbis-resumable-upload',
    sourceUrl: 'https://datatracker.ietf.org/doc/draft-ietf-httpbis-resumable-upload/',
    short: 'Provisional: the server supports resumable uploads and says where to resume',
    answer:
      'A 104 means the server supports resumable uploads and is telling the client, before the upload finishes, where it can pick the transfer up again if the connection drops.',
    description:
      'HTTP 104 Upload Resumption Supported is a provisional code from the IETF resumable uploads draft. What it signals, its temporary IANA status, and how resuming works.',
    meaning: [
      '104 Upload Resumption Supported comes from draft-ietf-httpbis-resumable-upload, an Internet-Draft of the IETF HTTP working group that grew out of the open tus protocol. IANA registered it temporarily in November 2024; the registration was extended on 8 December 2026 and is now due to expire on 13 November 2027 unless the draft becomes an RFC or is extended again.',
      'The idea: a client sending a large file signals that it can resume, and the server answers with an interim 104 whose `Location` names an upload resource. If the connection breaks at 3.1 GB of a 4 GB file, the client asks that resource how many bytes arrived and sends only the rest instead of starting over. Header names have changed between draft revisions, so implement against the revision your server and client both name.',
    ],
    cache: 'No. It is an interim response describing one upload in progress.',
    retry: 'That is its purpose: after a failure the client resumes from the confirmed offset rather than resending the whole body.',
    headers: [
      {
        name: 'Location',
        note: 'Points at the upload resource the client uses to query progress and append the remaining bytes.',
      },
      {
        name: 'Upload-Offset',
        note: 'Reported by the upload resource when the client asks how far the transfer got; the client continues from that byte.',
      },
    ],
    fixHeading: 'Supporting resumable uploads',
    owner: [
      'Treat 104 as experimental. Proxies and HTTP libraries that predate it should pass an unknown 1xx through or discard it, but test the whole path, including any CDN, before relying on it.',
      'Until the draft settles, the tus protocol, which uses ordinary `PATCH` requests and final status codes, is the widely deployed way to get resumable uploads, with server and client libraries for most languages.',
      'Store partial uploads with an expiry, because clients that never come back leave half-written files behind.',
    ],
    example: `HTTP/1.1 104 Upload Resumption Supported
Location: https://media.example.org/uploads/0b9e5d71

HTTP/1.1 201 Created
Date: Wed, 19 Aug 2026 13:27:05 GMT
Location: https://media.example.org/files/survey-footage.mov`,
    related: [100, 206, 201],
    compare: [
      '104 vs 100: a 100 only says the upload may begin; a 104 promises that an interrupted upload can be continued, and says where. [206 Partial Content](/http-status/206/) is the download-side counterpart, long standardised, which lets a client fetch the missing tail of a file it has partly received.',
      'When a resumable upload completes, the final response is an ordinary one, typically [201 Created](/http-status/201/) for a new file.',
    ],
    tools: ['hash-generator', 'base64-file', 'url-encoder-decoder'],
  },
  {
    code: 200,
    name: 'OK',
    kind: 'official',
    source: 'RFC 9110 §15.3.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.1',
    short: 'The request succeeded and the body holds the result',
    answer:
      'A 200 means the request succeeded and the response carries the result: the page or file for a GET, or the outcome of the action for a POST.',
    description:
      'HTTP 200 OK means the request succeeded. What a 200 should contain for GET, POST and HEAD, how caching applies, and why errors sent as 200 cause trouble.',
    meaning: [
      'RFC 9110 §15.3.1 defines 200 OK as success, with the meaning of the content depending on the method. For GET it is a representation of the target resource; for HEAD, the same response minus the body; for POST, the status or result of the action; for PUT and DELETE, a description of the outcome; for OPTIONS, the communication options; for TRACE, the request as the server received it. Apart from responses to CONNECT, a 200 is expected to carry content unless its framing says the length is zero.',
      'It is the most common status on the web by a wide margin, and also the most abused. A 200 tells caches, crawlers, monitoring and HTTP client libraries that everything worked, so an error message wrapped in a 200 defeats all of them: retries never fire, uptime checks stay green, and a search engine may index the error page as real content.',
    ],
    cache: 'Yes, heuristically. RFC 9110 §15.1 lists 200 among the codes a cache may reuse without explicit freshness information, estimating a lifetime from `Last-Modified` when one is present.',
    retry: 'There is nothing to retry. If the body is wrong, the fault lies in the application, not the transport.',
    headers: [
      {
        name: 'Content-Type',
        note: 'Tells the client how to read the body. Pair it with `X-Content-Type-Options: nosniff` so browsers never second-guess a `text/plain` file as HTML.',
      },
      {
        name: 'ETag',
        note: 'A validator for the returned representation; the client sends it back in `If-None-Match` and can then receive a body-less [304](/http-status/304/) instead of a full download.',
      },
      {
        name: 'Cache-Control',
        note: 'Sets freshness explicitly, which beats relying on the heuristic: `no-store` for personal data, `max-age=31536000, immutable` for fingerprinted assets.',
      },
    ],
    fixHeading: 'When a 200 is the right answer, and when it is not',
    owner: [
      'Return errors with error codes. An API that answers `{"ok": false, "error": "not found"}` with status 200 forces every client to parse the body before it knows anything failed. GraphQL is the deliberate exception: servers commonly return 200 with an `errors` array, so monitor that array separately.',
      'Pick a more specific 2xx where one fits: [201](/http-status/201/) when the request created something, [204](/http-status/204/) when there is no body to send, [206](/http-status/206/) for a byte range.',
      "Check custom error pages. A 'Page not found' template returned with 200 is a soft 404, and a maintenance page sent as 200 can be cached by a CDN and indexed by Google; maintenance should be a [503](/http-status/503/).",
      "In Express, `res.json()` and `res.send()` default to 200, so error handlers must call `res.status()` first. In nginx, `return 200 'ok';` makes a quick health endpoint, but a check answered by nginx itself stays green while the application behind it is down, so point load balancer checks at a route the app serves.",
    ],
    example: `HTTP/1.1 200 OK
Date: Tue, 01 Dec 2026 09:15:22 GMT
Content-Type: application/json
ETag: "a91c-6e0b"
Cache-Control: private, max-age=0, must-revalidate

{"id":5531,"title":"Kayak hire, Noosa River","price":64.5,"currency":"AUD"}`,
    related: [204, 201, 304, 206],
    compare: [
      '200 vs 204: both mean success, but a 204 promises an empty body. Use 204 for a DELETE or a PUT whose result the client already knows, and 200 when you return something, even a short confirmation object.',
      '200 vs 201: a 201 says a new resource now exists and points at it with `Location`. A POST that creates an order should answer 201; a POST that runs a search or a calculation answers 200. And in DevTools, "200 (from disk cache)" means the browser never contacted the server at all, while a 304 means the browser checked with the server and kept its copy.',
    ],
    tools: ['json-formatter', 'hash-generator', 'jwt-decoder'],
  },
  {
    code: 201,
    name: 'Created',
    kind: 'official',
    source: 'RFC 9110 §15.3.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.2',
    short: 'The request created a new resource, usually identified by the Location header',
    answer:
      'A 201 means the request worked and created something new, such as an account, an order or an uploaded file, and the response says where it now lives.',
    title: 'HTTP 201 Created: Location Header and API Examples',
    description:
      'HTTP 201 Created confirms a new resource exists. How the Location header works, 201 vs 200 for POST and PUT, safe retries with idempotency keys, and examples.',
    meaning: [
      "RFC 9110 §15.3.2 defines 201 Created as a request that has been fulfilled and has resulted in one or more new resources. The primary new resource is identified by the `Location` header or, if there is none, by the request's own target URI. The body usually describes the new resource and links to it, so the client does not need a second request to see what was stored.",
      'The typical sources are a POST to a collection (`POST /v2/orders` creating `/v2/orders/ord_51842`) and a PUT to a URI that did not exist yet. A PUT that replaces an existing resource should answer 200 or 204 instead, which lets clients tell a create from an update without reading the body. Any `ETag` or `Last-Modified` sent with a 201 describes the newly created resource.',
    ],
    cache: 'No. A 201 is not heuristically cacheable, and a response to POST is only reusable with explicit freshness and a matching `Content-Location`, which almost no API sends.',
    retry: 'Carefully. A POST that timed out may already have created the record, so a blind retry can create a duplicate; retry only with an idempotency key the server deduplicates on.',
    headers: [
      {
        name: 'Location',
        note: 'The URI of the created resource, absolute or relative to the request URI. Clients and SDKs follow it to fetch the canonical copy.',
      },
      {
        name: 'ETag',
        note: 'Optional validator for the new resource, ready for a later conditional update with `If-Match`.',
      },
      {
        name: 'Idempotency-Key',
        note: 'Not part of the 201 itself but the request header that makes creation safe to retry: Stripe and several other payment APIs replay the original 201 when they see a repeated key.',
      },
    ],
    fixHeading: 'Sending a 201 correctly',
    owner: [
      "Set the status explicitly, since frameworks default to 200. In Express that is `res.status(201).location('/v2/orders/' + order.id).json(order)`; in Django REST Framework, `Response(data, status=status.HTTP_201_CREATED)`.",
      'Include `Location` even when the body contains the ID. Generic HTTP clients, API gateways and test tools can follow the header without knowing your JSON shape.',
      'Return the stored representation, not the request echoed back. Server-assigned fields such as the ID, timestamps and normalised values are exactly what the client is missing.',
      'Do not use 201 for work that has only been queued. If the record will exist only after a background job runs, answer [202 Accepted](/http-status/202/) with a link to the job.',
    ],
    example: `HTTP/1.1 201 Created
Date: Tue, 03 Nov 2026 16:40:11 GMT
Location: /v2/orders/ord_51842
Content-Type: application/json
ETag: "ord_51842-v1"

{"id":"ord_51842","status":"pending","items":3,"total":"118.40"}`,
    related: [200, 202, 204, 409],
    compare: [
      '201 vs 200: both report success, but only 201 claims that something new now exists. A POST that searches, validates or calculates returns 200; one that stores a new record returns 201 with `Location`.',
      '201 vs 202: a 201 means the resource exists by the time the client reads the response, while a 202 only promises to try, which is the honest answer when creation happens later in a queue. A PUT that updates an existing record and has nothing to return answers 204. If the client tries to create something that already exists, such as a username that is taken, the usual reply is [409 Conflict](/http-status/409/).',
    ],
    tools: ['json-formatter', 'uuid-generator', 'jwt-decoder'],
  },
  {
    code: 202,
    name: 'Accepted',
    kind: 'official',
    source: 'RFC 9110 §15.3.3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.3',
    short: 'The request was accepted for processing, which has not finished yet',
    answer:
      'A 202 means the server has accepted the request for processing but has not finished it, and might still not act on it; the result comes later.',
    description:
      'HTTP 202 Accepted means work was queued, not done. How to return a status URL with Location and Retry-After for polling, and when 202 beats 201 or a long request.',
    meaning: [
      'RFC 9110 §15.3.3 calls 202 Accepted intentionally noncommittal. The request has been accepted for processing, the processing is not complete, and it might still be refused when it actually runs. HTTP has no way to deliver the eventual outcome on the same exchange, so the response should describe the current state and point to a status monitor, or give an estimate of when the work will be done.',
      'It suits video transcoding, report generation, bulk imports, outgoing email and anything else a worker queue handles. Cloud provider APIs use it heavily for slow operations such as creating a database server, returning the 202 within milliseconds and letting the client poll.',
    ],
    cache: 'No. A 202 describes one moment in a job\'s life and is not reusable.',
    retry: 'Do not resend the original request to check progress, which queues the work twice. Poll the status resource instead.',
    headers: [
      {
        name: 'Location',
        note: 'Commonly points at the job or status resource the client should poll, for example `/exports/jobs/8c41`.',
      },
      {
        name: 'Retry-After',
        note: 'Suggests how many seconds to wait before polling, which keeps clients from hammering the status endpoint.',
      },
    ],
    fixHeading: 'Designing a 202 flow',
    owner: [
      'Give every accepted job an ID and a status URL that reports `queued`, `running`, `succeeded` or `failed`, plus a link to the result once it exists. When the job finishes, the status resource can answer [303 See Other](/http-status/303/) pointing at the finished result.',
      'Persist the job before sending the 202. A crash after the response but before the enqueue leaves the client polling a job that will never run.',
      'For slow work behind Cloudflare, a 202 plus polling avoids the 125-second proxy read limit that otherwise ends in a [524](/http-status/524/).',
    ],
    example: `HTTP/1.1 202 Accepted
Date: Tue, 27 Oct 2026 07:55:30 GMT
Location: /exports/jobs/8c41
Retry-After: 15
Content-Type: application/json

{"job":"8c41","state":"queued","position":4}`,
    related: [201, 303, 102],
    compare: [
      '202 vs 201: a 201 says the resource exists now; a 202 says it might exist later. Choosing 201 for queued work misleads clients that immediately fetch the `Location` and get a 404.',
      '[102 Processing](/http-status/102/) tried to solve the same problem by keeping the connection open with interim responses. A 202 with polling, or a webhook when the job ends, works through proxies and dropped connections.',
    ],
    tools: ['json-formatter', 'cron-parser', 'unix-timestamp-converter'],
  },
  {
    code: 203,
    name: 'Non-Authoritative Information',
    kind: 'official',
    source: 'RFC 9110 §15.3.4',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.4',
    short: "Success, but a transforming proxy modified the origin's response",
    answer:
      'A 203 means the request succeeded but the content was altered on the way by a proxy, so it is not exactly what the origin server sent.',
    description:
      'HTTP 203 Non-Authoritative Information flags a 200 response that a proxy has modified. When proxies send it, how no-transform prevents it, and why it is rare.',
    meaning: [
      "RFC 9110 §15.3.4 defines 203 as success where the enclosed content has been modified from the origin server's 200 response by a transforming proxy. The code lets the proxy tell the recipient that a transformation happened, which matters for anything comparing the content with the origin's copy, from checksums to signed documents.",
      'Transformations in this sense include recompressing images to save mobile data, injecting a toolbar or banner, or rewriting markup. Many proxies that do this in practice never change the status from 200, which is why 203 is rare in logs even though content modification is not.',
    ],
    cache: 'Yes. 203 is on the RFC 9110 §15.1 list of heuristically cacheable codes, like the 200 it stands in for.',
    retry: 'No need. To get the untouched original, request it over HTTPS, which a transforming proxy cannot alter without failing the certificate check.',
    headers: [
      {
        name: 'Cache-Control',
        note: 'Sending `Cache-Control: no-transform` from the origin tells intermediaries not to modify the content at all (RFC 9111 §5.2.2.6), which removes any reason for a 203.',
      },
      {
        name: 'Via',
        note: 'Proxies add their name here, which identifies the intermediary that made the change.',
      },
    ],
    fixHeading: 'Handling 203 responses',
    owner: [
      'If clients report a 203 from your site, something between them and you rewrote the response: a carrier proxy, a corporate gateway, or antivirus software intercepting traffic. Serving every page over HTTPS stops all but deliberate TLS interception.',
      'Treat 203 like 200 in client code unless you verify content integrity; a checksum or signature mismatch on a 203 is expected, not a bug.',
    ],
    example: `HTTP/1.1 203 Non-Authoritative Information
Date: Wed, 15 Jul 2026 05:12:48 GMT
Content-Type: image/webp
Via: 1.1 mobile-optimiser.carrier.example

(recompressed image bytes)`,
    related: [200, 206],
    compare: [
      '203 vs 200: same success, different provenance. A 200 carries what the origin produced, a 203 a modified version of it. Clients that do not care about the difference may treat them identically.',
      'RFC 7234 once defined a `Warning: 214 Transformation Applied` header for the same purpose, but RFC 9111 obsoleted the `Warning` field, leaving 203 as the remaining signal. Like [206 Partial Content](/http-status/206/), it is a variant of a 200 body that caches may store under the same heuristics.',
    ],
    tools: ['hash-generator', 'image-compressor', 'what-is-my-ip'],
  },
  {
    code: 204,
    name: 'No Content',
    kind: 'official',
    source: 'RFC 9110 §15.3.5',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.5',
    short: 'Success, with no body to send back',
    answer:
      'A 204 means the request succeeded and the server has deliberately sent no body back, because there is nothing the client needs to see.',
    title: 'HTTP 204 No Content: When to Use It and Pitfalls',
    description:
      'HTTP 204 No Content means success with an empty body. When to use it for DELETE, PUT and CORS preflights, why Content-Length is banned, and fetch().json() errors.',
    meaning: [
      'RFC 9110 §15.3.5 defines 204 No Content as the server having fulfilled the request with no additional content to send. Header fields in the response still mean something: they describe the target resource after the action, so an `ETag` returned from a PUT is the validator of the representation just saved. A 204 ends at the blank line after the headers; it cannot contain content or trailers, and RFC 9110 §8.6 forbids a server from sending `Content-Length` with it at all.',
      "Common senders are DELETE handlers, PUT or PATCH updates that need not echo the record, CORS preflight replies to `OPTIONS`, and beacon endpoints collecting analytics from `navigator.sendBeacon()`. Android's network check fetches `connectivitycheck.gstatic.com/generate_204` and treats any other answer as a sign of a captive portal. In a browser, a 204 answering a form submission or link click leaves the current page in place instead of navigating to a blank document.",
    ],
    cache: 'Yes. 204 is one of the codes RFC 9110 §15.1 lets caches store without explicit freshness, which matters mainly for GET endpoints that legitimately return nothing.',
    retry: 'Not needed after a 204. If the response to a DELETE or PUT was lost, repeating it is safe because both methods are idempotent.',
    headers: [
      {
        name: 'ETag',
        note: 'After a PUT or PATCH, the validator of the newly stored representation, so the next update can be conditional without a GET first.',
      },
      {
        name: 'Content-Length',
        note: 'Must not be sent. A 204 has no body by definition, and a proxy that sees a stray length can misread the next response on the connection.',
      },
      {
        name: 'Access-Control-Allow-Methods',
        note: 'Typical on a 204 answering a CORS preflight, together with `Access-Control-Allow-Origin` and `Access-Control-Allow-Headers`.',
      },
    ],
    fixHeading: 'Using 204 without breaking clients',
    owner: [
      "Do not call `response.json()` on a 204 in fetch code. With an empty body it throws a SyntaxError (Chrome words it `Unexpected end of JSON input`), so check for status 204 first, or read `response.text()` and parse only when it is non-empty.",
      'In Express, use `res.sendStatus(204)` or `res.status(204).end()`; Express strips any body and `Content-Type` you set on a 204. In nginx, `return 204;` makes a cheap endpoint for beacon traffic.',
      'Pick 204 only when the client truly needs nothing back. If the client would otherwise issue a GET to learn server-assigned values such as `updatedAt`, return 200 with the record and save the round trip.',
      'Watch for handlers that return early. A route that should render a page but exits before writing anything can send a 204, and users then see the browser stay on the previous page as if the link were dead.',
    ],
    example: `HTTP/1.1 204 No Content
Date: Thu, 10 Dec 2026 12:03:44 GMT
ETag: "profile-77-r12"`,
    related: [200, 205, 304, 404],
    compare: [
      '204 vs 200: choose 200 when there is a body, even a small one, and 204 when there is none. An API that returns 200 with an empty body leaves clients unsure whether something went missing.',
      '204 vs 205: [205 Reset Content](/http-status/205/) is also bodiless but additionally asks the client to clear the form or view that sent the request. For a DELETE of a record that is already gone, some APIs answer 204 again, since the outcome is the same, while others answer [404](/http-status/404/); either is defensible if documented. A 304 is the other code with no content by design, but it refers to a cached copy the client already holds.',
    ],
    tools: ['json-formatter', 'url-encoder-decoder', 'jwt-decoder'],
  },
  {
    code: 205,
    name: 'Reset Content',
    kind: 'official',
    source: 'RFC 9110 §15.3.6',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.6',
    short: 'Success; the client should clear the form or view that sent the request',
    answer:
      'A 205 means the request succeeded and the server wants the client to reset the form or view that sent it, ready for the next entry.',
    description:
      'HTTP 205 Reset Content asks the client to clear the form that sent a request. What RFC 9110 says, why browsers ignore it, and how to get the effect with JavaScript.',
    meaning: [
      'Under RFC 9110 §15.3.6, a 205 Reset Content response says the request was fulfilled and the server wants the user agent to put the document view that sent it back to its original state. The intended use is rapid data entry: a clerk submits one stock count, the form clears, and the next can be typed without reloading the page.',
      'A server must not send content with a 205. Mainstream browsers do not reset anything when one arrives, so the code mostly appears in APIs whose client application implements the reset itself.',
    ],
    cache: 'No. 205 is not heuristically cacheable.',
    retry: 'No retry is needed; the request has already succeeded.',
    headers: [
      {
        name: 'Content-Length',
        note: 'Send `Content-Length: 0`. HTTP/1.1 treats only 204 and 304 as implicitly bodiless, so a 205 without framing leaves the client waiting for a body that never comes.',
      },
    ],
    fixHeading: 'Getting the reset behaviour',
    owner: [
      'Do the reset in the page script: after `fetch()` resolves with a 205 (or a 204), call `form.reset()` and move focus back to the first field.',
      'If you want the server to stay in charge, a [303 See Other](/http-status/303/) back to an empty form achieves the same result with full browser support, at the cost of a page load.',
    ],
    example: `HTTP/1.1 205 Reset Content
Date: Tue, 22 Sep 2026 02:19:57 GMT
Content-Length: 0`,
    related: [204, 303, 200],
    compare: [
      '205 vs 204: both are success without content. A 204 tells the client to leave its view alone; a 205 tells it to clear the view. Since browsers ignore that difference, 204 plus a script-driven reset is the common choice.',
      'The Post/Redirect/Get pattern with 303 reloads the page and is the dependable way to give users a fresh form after each submission. A plain [200](/http-status/200/) that re-renders an empty form works too, but leaves the POST in the browser history.',
    ],
    tools: ['json-formatter', 'word-counter', 'url-encoder-decoder'],
  },
  {
    code: 206,
    name: 'Partial Content',
    kind: 'official',
    source: 'RFC 9110 §15.3.7',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.3.7',
    short: 'Only the requested byte range of the resource is being sent',
    answer:
      'A 206 means the server is sending only part of the file, the byte range the client asked for, which is how video seeking and resumed downloads work.',
    description:
      'HTTP 206 Partial Content answers a Range request with part of a file. How Range, Content-Range and If-Range work, multipart replies, and resuming downloads.',
    meaning: [
      'RFC 9110 §15.3.7 defines 206 Partial Content as the server successfully fulfilling a range request by sending one or more parts of the selected representation. For a single range the response carries a `Content-Range` header such as `bytes 0-1048575/52428800` and exactly those bytes. For several ranges it uses the `multipart/byteranges` media type, with a `Content-Range` inside each part.',
      'Video and audio players rely on it to seek without downloading the whole file, PDF viewers use it to fetch a page at a time, and download managers use it to resume (`curl -C -` or `wget -c`). A server may ignore `Range` and send the full file with 200, so clients must check which status they got.',
    ],
    cache: 'Yes. 206 is heuristically cacheable under RFC 9110 §15.1, and caches can combine stored ranges of one representation when the validators match.',
    retry: 'Yes. Request the missing range again, with `If-Range` carrying the ETag so you never stitch together bytes from two versions of the file.',
    headers: [
      { name: 'Content-Range', note: 'Says which bytes these are and the full length: `bytes 1048576-2097151/52428800`.' },
      { name: 'Accept-Ranges', note: '`Accept-Ranges: bytes` on normal responses advertises that range requests will work.' },
      {
        name: 'If-Range',
        note: 'Request header holding an ETag or date. If the file has changed, the server ignores the range and sends the whole new version with 200.',
      },
    ],
    fixHeading: 'Serving ranges correctly',
    owner: [
      'nginx and Apache answer byte ranges for static files with no configuration. Generated content needs the application to handle `Range` itself; Express does it for `res.sendFile()` and `express.static`, but not for a stream you pipe by hand.',
      'Answer a range that starts past the end of the file with [416 Range Not Satisfiable](/http-status/416/) and `Content-Range: bytes */52428800`.',
      'Safari will not play MP4 video from a server that ignores ranges. If a video plays in Chrome but not on an iPhone, check that the server answers `Range: bytes=0-1` with a 206.',
    ],
    example: `HTTP/1.1 206 Partial Content
Date: Tue, 30 Jun 2026 21:36:02 GMT
Content-Type: video/mp4
Content-Range: bytes 1048576-2097151/52428800
ETag: "clip-2041-v3"

(1,048,576 bytes of video)`,
    related: [416, 200, 304],
    compare: [
      '206 vs 200: a 200 is the complete file, a 206 the slice that was requested. If a client sent `Range` and got 200, either the server does not support ranges or the `If-Range` validator no longer matched, and the body is the full current file.',
      '206 vs 416: a 416 means the requested range does not overlap the file at all, typically because a resumed download thinks the file is longer than it is. Unlike a [304](/http-status/304/), which sends nothing because the client copy is current, a 206 always delivers real bytes.',
    ],
    tools: ['hash-generator', 'base64-file', 'unix-timestamp-converter'],
  },
  {
    code: 207,
    name: 'Multi-Status',
    kind: 'official',
    source: 'RFC 4918 §11.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc4918#section-11.1',
    short: 'WebDAV: an XML body reports a separate status for each resource involved',
    answer:
      'A 207 means the response contains several results at once, one status per resource, in an XML body; it is how WebDAV reports a batch operation.',
    description:
      'HTTP 207 Multi-Status is the WebDAV reply listing a status per resource. How the XML multistatus body works, PROPFIND examples, and why a 207 can hide failures.',
    meaning: [
      'RFC 4918 §11.1 defines 207 Multi-Status as status for multiple independent operations, and §13 specifies the body: an XML `multistatus` element holding one `response` per resource, each with an `href` and either a `status` or a `propstat` block. A `PROPFIND` listing a folder returns 207, as do `PROPPATCH`, and `COPY`, `MOVE` or `DELETE` on a collection when some members fail.',
      'You meet it through WebDAV clients: CalDAV and CardDAV calendar and contact sync, Nextcloud and ownCloud file sync, and the network drive features of Windows Explorer and the macOS Finder.',
    ],
    cache: 'No. A 207 reflects the state of many resources at one moment.',
    retry: 'Read the body first. A 207 can mix 200, 403 and 423 results, so retry only the members that failed, and only where their status suggests it will help.',
    headers: [
      {
        name: 'Content-Type',
        note: '`application/xml` or `text/xml` with a charset; the body is the `DAV:multistatus` document.',
      },
      {
        name: 'Depth',
        note: 'Request header deciding how far a `PROPFIND` reaches: `0` for the resource itself, `1` for its immediate children, `infinity` for everything below.',
      },
    ],
    fixHeading: 'Working with 207 responses',
    owner: [
      'Never read the top-level 207 as overall success. Parse each `response` element; a DELETE on a folder can come back 207 with the folder intact because one file inside was [423 Locked](/http-status/423/).',
      "Servers commonly refuse `Depth: infinity` on PROPFIND for performance; Apache's `mod_dav` controls this with `DavDepthInfinity`, which is off by default.",
    ],
    example: `HTTP/1.1 207 Multi-Status
Date: Wed, 11 Nov 2026 10:48:26 GMT
Content-Type: application/xml; charset=utf-8

<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:">
  <d:response>
    <d:href>/dav/projects/harbour-survey/notes.md</d:href>
    <d:status>HTTP/1.1 200 OK</d:status>
  </d:response>
  <d:response>
    <d:href>/dav/projects/harbour-survey/draft.docx</d:href>
    <d:status>HTTP/1.1 423 Locked</d:status>
  </d:response>
</d:multistatus>`,
    related: [208, 424, 423],
    compare: [
      '207 vs 200: a 200 means the single operation succeeded; a 207 only means the server is reporting several outcomes, any of which can be an error. [424 Failed Dependency](/http-status/424/) appears inside 207 bodies for operations skipped because an earlier one failed.',
      '[208 Already Reported](/http-status/208/) is the companion code found inside a multistatus body when a collection is reachable through more than one binding, so that it is listed only once.',
    ],
    tools: ['json-formatter', 'url-encoder-decoder', 'text-diff'],
  },
  {
    code: 208,
    name: 'Already Reported',
    kind: 'official',
    source: 'RFC 5842 §7.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc5842#section-7.1',
    short: 'WebDAV: this resource was already listed earlier in the same multistatus reply',
    answer:
      'A 208 means a WebDAV server is skipping a resource it has already listed in the same response, because the resource is reachable through more than one path.',
    description:
      'HTTP 208 Already Reported appears inside WebDAV multistatus bodies so a bound collection is not listed twice. Where RFC 5842 defines it and how clients read it.',
    meaning: [
      'RFC 5842, the WebDAV Binding Extensions, lets one collection appear at several URLs, much like hard links in a file system. That causes trouble for a `PROPFIND` with `Depth: infinity`: the same subtree would be listed once per binding, and a binding cycle would never end. §7.1 defines 208 Already Reported to stop the repetition: the first binding is reported normally, and each later binding gets a 208 with none of its descendants listed.',
      'You will not see 208 as the status line of a response. It appears as the status of an entry inside a [207 Multi-Status](/http-status/207/) body, and only from servers that implement bindings, which few general-purpose WebDAV servers do.',
    ],
    cache: 'No. It only has meaning inside one multistatus document.',
    retry: "Nothing to retry. The resource's details are already in the same body under its first URL.",
    headers: [
      {
        name: 'Depth',
        note: '`Depth: infinity` on a PROPFIND is the request that makes the server walk the whole tree and run into repeated bindings.',
      },
    ],
    fixHeading: 'Reading 208 entries',
    owner: [
      'In a client, map each 208 entry back to the resource already listed rather than treating it as missing or failed.',
      'If a server returns [508 Loop Detected](/http-status/508/) for the same request instead, it found a binding cycle and abandoned the whole operation rather than reporting around it.',
    ],
    example: `HTTP/1.1 207 Multi-Status
Date: Wed, 05 Aug 2026 23:14:39 GMT
Content-Type: application/xml; charset=utf-8

<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:">
  <d:response>
    <d:href>/teams/design/shared/</d:href>
    <d:propstat>
      <d:prop><d:displayname>shared</d:displayname></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/projects/rebrand/assets/</d:href>
    <d:propstat>
      <d:prop><d:displayname>shared</d:displayname></d:prop>
      <d:status>HTTP/1.1 208 Already Reported</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`,
    exampleHeading: 'Example 208 inside a 207 Multi-Status body',
    related: [207, 508],
    compare: [
      '208 vs 207: the 207 is the response itself; 208 is one possible status for an entry inside it.',
      '208 vs 508: both come from RFC 5842 and both deal with bindings. A 208 notes a repeat and carries on, while a 508 aborts because the server detected an infinite loop.',
    ],
    tools: ['json-formatter', 'text-diff', 'url-encoder-decoder'],
  },
  {
    code: 226,
    name: 'IM Used',
    kind: 'official',
    source: 'RFC 3229 §10.4.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc3229#section-10.4.1',
    short: 'Delta encoding: the body is a diff or other transformation of the current version',
    answer:
      'A 226 means the server has answered with a delta, a set of changes against a version the client already holds, instead of sending the whole resource again.',
    description:
      'HTTP 226 IM Used is the reply to a delta-encoded GET under RFC 3229. How A-IM, IM and Delta-Base work, the feed-delta idea behind it, and why it is so rare.',
    meaning: [
      'RFC 3229 §10.4.1 defines 226 IM Used as the server having fulfilled a GET for the resource with a response that is the result of one or more instance manipulations applied to the current instance. In plain terms: the client says which version it has (`If-None-Match` with that version\'s ETag) and which diff formats it understands (`A-IM: vcdiff`), and the server replies with only the changes.',
      'Its best-known proposed use was RSS and Atom feeds, where an `A-IM: feed` request would return only the entries added since the last fetch, saving the bandwidth of re-downloading an unchanged feed every half hour. Support never became widespread, and modern compression plus conditional requests covers much of the same ground.',
    ],
    cache: 'Not heuristically cacheable, and a cache that does not implement RFC 3229 cannot sensibly reuse a delta as if it were the full resource.',
    retry: 'If the client cannot apply the delta, it should repeat the GET without `A-IM` to fetch the complete current version.',
    headers: [
      {
        name: 'A-IM',
        note: 'Request header listing the instance manipulations the client accepts, such as `vcdiff`, `diffe` or `gzip`.',
      },
      { name: 'IM', note: 'Response header naming the manipulations actually applied.' },
      {
        name: 'Delta-Base',
        note: 'The ETag of the version the delta was computed against, which must match a copy the client holds.',
      },
    ],
    fixHeading: 'Supporting delta encoding',
    owner: [
      'Only answer 226 when the `If-None-Match` ETag names a version you still have a base for; otherwise fall back to a normal 200 with the full body.',
      'Weigh it against simpler options. ETag revalidation with [304](/http-status/304/) already avoids resending unchanged content, and Brotli or zstd compression shrinks whatever remains.',
    ],
    example: `HTTP/1.1 226 IM Used
Date: Wed, 20 May 2026 18:22:13 GMT
ETag: "price-list-v88"
IM: vcdiff
Delta-Base: "price-list-v87"
Content-Type: text/csv

(vcdiff-encoded changes between v87 and v88)`,
    related: [304, 200],
    compare: [
      '226 vs 304: a 304 says nothing has changed, so nothing is sent. A 226 says something has changed and sends only the difference.',
      '226 vs 200: when the client lacks a usable base version, or the server keeps no history, the answer is an ordinary [200](/http-status/200/) carrying the full resource.',
    ],
    tools: ['text-diff', 'hash-generator', 'json-formatter'],
  },
  {
    code: 300,
    name: 'Multiple Choices',
    kind: 'official',
    source: 'RFC 9110 §15.4.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.1',
    short: 'Several representations exist; the client or user should pick one',
    answer:
      'A 300 means the URL has more than one version available, such as different languages or formats, and the server is asking the client to choose.',
    description:
      'HTTP 300 Multiple Choices offers several representations of one URL. What RFC 9110 says, the optional Location for a preferred choice, and why sites rarely use it.',
    meaning: [
      'RFC 9110 §15.4.1 defines 300 Multiple Choices as the target resource having more than one representation, each with its own more specific identifier, with information about the alternatives provided so the user or user agent can pick one and follow its link. If the server has a preferred choice, it should put that in `Location`, and user agents may follow it automatically.',
      "There is no standard format for the list of choices, so browsers just render whatever body comes back. Sites therefore pick a variant themselves, from `Accept-Language` or a cookie, and show the alternatives as ordinary links; even Wikipedia's disambiguation pages are served as 200.",
    ],
    cache: 'Yes. 300 is in the heuristically cacheable set in RFC 9110 §15.1.',
    retry: 'Do not repeat the request; follow one of the listed alternatives or the `Location` header.',
    headers: [
      {
        name: 'Location',
        note: "Optional. Names the server's preferred alternative, which a user agent may follow straight away.",
      },
    ],
    fixHeading: 'When to send 300',
    visitor: ['A page listing several versions of the same document is working as intended; pick the language or format you want.'],
    owner: [
      'For language or format selection, prefer serving the best match from `Accept-Language` or `Accept` with links to the alternatives, plus `hreflang` alternates for search engines.',
      'If you do return 300, include a `Location` for the default choice so automated clients have somewhere to go.',
    ],
    example: `HTTP/1.1 300 Multiple Choices
Date: Tue, 06 Oct 2026 14:07:51 GMT
Location: /manuals/tide-gauge/en.pdf
Content-Type: text/html; charset=utf-8

<ul>
  <li><a href="/manuals/tide-gauge/en.pdf">English (PDF)</a></li>
  <li><a href="/manuals/tide-gauge/fr.pdf">Français (PDF)</a></li>
  <li><a href="/manuals/tide-gauge/en.html">English (HTML)</a></li>
</ul>`,
    related: [302, 406, 200],
    compare: [
      '300 vs 302: a 302 makes the choice for the client and redirects; a 300 hands the choice back. Most sites prefer a 302 or a direct 200 because request headers give them a good enough guess.',
      '300 vs 406: [406 Not Acceptable](/http-status/406/) is what proactive negotiation returns when none of the representations matches the client\'s `Accept` headers. A 300 is closer to the opposite case: several acceptable options and no clear winner.',
    ],
    tools: ['url-encoder-decoder', 'url-cleaner', 'slug-generator'],
  },
  {
    code: 301,
    name: 'Moved Permanently',
    kind: 'official',
    source: 'RFC 9110 §15.4.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.2',
    short: 'The resource has a new permanent URL; update links and bookmarks',
    answer:
      'A 301 means the page has moved permanently to the URL in the Location header, and browsers and search engines should use the new address from now on.',
    title: '301 Redirect: Moved Permanently Explained',
    description:
      'HTTP 301 Moved Permanently sends visitors and search engines to a new URL for good. nginx, Apache and Cloudflare rules, redirect loops, caching, and 301 vs 308.',
    meaning: [
      'RFC 9110 §15.4.2 defines 301 Moved Permanently as the target resource having been given a new permanent URI, with future references expected to use it. The server should send that URI in `Location`, and clients follow it automatically. For historical reasons a user agent may change a POST into a GET when following a 301; if that would break the request, [308 Permanent Redirect](/http-status/308/) is the variant that forbids the change.',
      'It is the workhorse of site moves: HTTP to HTTPS, `www` to the bare domain, a renamed slug, a merged article, a new domain after a rebrand. Search engines treat it as a strong signal to transfer indexing and link signals from the old URL to the new one, and Google handles 301 and 308 the same way.',
      'Browsers take the permanence literally. Because a 301 is heuristically cacheable, Chrome and Firefox can keep a redirect with no expiry, so a 301 sent by mistake keeps firing for returning visitors even after you remove it from the server.',
    ],
    cache: 'Yes. 301 is heuristically cacheable (RFC 9110 §15.1), and browsers keep it for a long time unless `Cache-Control` sets a limit.',
    retry: 'Follow the `Location` header rather than repeating the request, and update any stored link to the new URL.',
    headers: [
      {
        name: 'Location',
        note: 'The new URL. It may be relative, but absolute URLs avoid surprises behind proxies that rewrite the host.',
      },
      {
        name: 'Cache-Control',
        note: 'Add `max-age=3600` while testing a new redirect, so a mistake expires in an hour rather than lingering in browsers indefinitely.',
      },
    ],
    visitor: [
      "If a page bounces between addresses and the browser stops with `ERR_TOO_MANY_REDIRECTS`, clear the site's cookies, then its cached files, and try again.",
      'If an old bookmark keeps taking you to the wrong place, the browser may be replaying a cached 301. A private window bypasses that cache and shows what the server does now.',
    ],
    owner: [
      "nginx: `return 301 https://example.com$request_uri;` in a server block catches every path and keeps the query string. Apache: `Redirect permanent /pricing-2025/ /pricing/`, or in `.htaccess`, `RewriteRule ^pricing-2025/?$ /pricing/ [R=301,L]`. Express: `res.redirect(301, '/pricing/')`, since `res.redirect()` on its own sends a 302.",
      'On Cloudflare, use a Redirect Rule or Bulk Redirects for domain-wide moves. Beware the classic loop: with SSL/TLS set to Flexible, Cloudflare fetches from your origin over plain HTTP, the origin answers with its own 301 to HTTPS, and the browser goes round until it gives up. Setting the mode to Full (strict) ends the loop.',
      'Redirect each old URL to its closest new equivalent in one hop. Chains (A to B to C) slow every visit, and sending everything to the homepage looks like a soft 404 to search engines.',
      'Test with `curl -sI http://old.example.com/page` and read the `Location` before announcing a migration; browsers hide redirects and cache them.',
    ],
    example: `HTTP/1.1 301 Moved Permanently
Date: Tue, 15 Dec 2026 06:58:34 GMT
Location: https://www.harbourlights.example/menu/
Content-Type: text/html; charset=utf-8
Cache-Control: max-age=3600`,
    related: [302, 308, 307, 410],
    compare: [
      '301 vs 302: a 301 says the move is permanent, so search engines shift rankings to the new URL and browsers may cache the redirect. A 302 says the old URL remains the real one, so search engines keep indexing it and browsers do not cache the hop unless told to.',
      '301 vs 308: both are permanent, but 308 requires the client to repeat the same method and body. For page moves the difference rarely matters, because browsers navigate with GET; for API endpoints that receive POST or PUT, use 308. Its temporary sibling, [307](/http-status/307/), plays the same role for 302. When a page is gone for good with no replacement, a [410](/http-status/410/) is more honest than a 301 to the homepage.',
    ],
    tools: ['url-cleaner', 'dns-lookup', 'url-encoder-decoder'],
  },
  {
    code: 302,
    name: 'Found',
    kind: 'official',
    source: 'RFC 9110 §15.4.3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.3',
    aka: ['Moved Temporarily'],
    short: 'The resource is temporarily at another URL; keep using the original',
    answer:
      'A 302 means the page is temporarily available at a different URL, so the browser goes there now but should keep using the original address in future.',
    title: '302 Redirect: HTTP 302 Found Meaning and Uses',
    description:
      'HTTP 302 Found is a temporary redirect: follow Location now, keep the old URL. Why POST becomes GET, 302 vs 303 vs 307, SEO effects, and server examples.',
    meaning: [
      'RFC 9110 §15.4.3 defines 302 Found as the target resource residing temporarily under a different URI. The client follows `Location` for this request but should continue using the original URI for future ones, since the redirect may change. HTTP/1.0 (RFC 1945) called it Moved Temporarily, and that name still turns up in older servers and libraries.',
      'The spec allows, for historical reasons, a user agent to change POST into GET when following a 302, and every browser does. Early browsers implemented it that way against the original intent, the behaviour became entrenched, and HTTP/1.1 added 303 to name the rewrite explicitly and 307 to forbid it.',
      "302 is the default redirect in a lot of software: Express's `res.redirect()`, PHP's `header('Location: ...')` unless a 201 or another 3xx status has already been set, and most framework login flows. That makes it the code behind sign-in bounces, region detection, A/B test splits and short-lived campaign links.",
    ],
    cache: 'Not by default. A 302 is stored only when `Cache-Control` or `Expires` explicitly allows it.',
    retry: 'Follow `Location` for this request, and go back to the original URL next time.',
    headers: [
      {
        name: 'Location',
        note: 'Where to go for this request only. Relative values are resolved against the URL that was requested.',
      },
      {
        name: 'Cache-Control',
        note: 'Normally absent; add `no-store` if a CDN in front of you caches everything and would otherwise freeze a per-user redirect.',
      },
      {
        name: 'Set-Cookie',
        note: 'Often travels with a 302 after sign-in, so the next request to `Location` arrives with the new session.',
      },
    ],
    visitor: [
      'A redirect loop (`ERR_TOO_MANY_REDIRECTS`) on a sign-in page usually means a session cookie is being rejected. Clear cookies for the site and check that your browser is not blocking cookies for it.',
      'If you keep landing on a country or language version you did not want, look for a region selector; the site is guessing from your IP address or `Accept-Language`.',
    ],
    owner: [
      'Use 302 for genuinely temporary moves: maintenance pages, an out-of-stock product pointing to its category, seasonal URLs. For a permanent change, switch to [301](/http-status/301/) so search engines consolidate signals on the new URL.',
      'After a form POST, prefer [303 See Other](/http-status/303/), which states the switch to GET outright; with a 302 it depends on the client, and non-browser HTTP libraries disagree on whether to keep the POST.',
      "nginx: `return 302 /maintenance.html;`. Apache: `Redirect temp /shop/ /shop-closed/` or a rewrite with `[R=302,L]`; a bare `[R]` flag also means 302. Express: `res.redirect('/login?next=/billing')`.",
      'Watch for open redirects. A sign-in handler that sends users to any `next=` URL can be abused for phishing, so allow only relative paths or a list of your own hosts.',
    ],
    example: `HTTP/1.1 302 Found
Date: Tue, 29 Sep 2026 19:41:06 GMT
Location: /login?next=%2Faccount%2Finvoices
Set-Cookie: flash=signin-required; Path=/; HttpOnly; Secure; SameSite=Lax
Content-Length: 0`,
    related: [303, 307, 301],
    compare: [
      "302 vs 303 vs 307: all three are temporary. A 303 always means 'fetch the result with GET', a 307 means 'repeat exactly the same request elsewhere', and 302 is the older, ambiguous code that browsers treat like 303 for POST. In new code, pick 303 or 307 according to the behaviour you want.",
      '302 vs 301: the difference is permanence. A 302 keeps search engines indexing the original URL and stops browsers caching the hop; a 301 moves both to the new address. Google may eventually treat a 302 left in place for months as permanent, but only as a weak signal, so do not rely on it.',
    ],
    tools: ['url-encoder-decoder', 'url-cleaner', 'jwt-decoder'],
  },
  {
    code: 303,
    name: 'See Other',
    kind: 'official',
    source: 'RFC 9110 §15.4.4',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.4',
    short: 'Fetch the result from another URL with GET; the classic after-POST redirect',
    answer:
      'A 303 means the server has handled your request and is sending you to another URL to fetch with GET, typically to show the result of a form submission.',
    description:
      'HTTP 303 See Other redirects to a result page that must be fetched with GET. The Post/Redirect/Get pattern, Rails Turbo and fetch behaviour, and 303 vs 302 vs 307.',
    meaning: [
      'RFC 9110 §15.4.4 defines 303 See Other as a redirect to a different resource, named in `Location`, that provides an indirect response to the original request. The client retrieves it with GET (or HEAD), whatever method it used first. After a POST, the 303 points at a resource representing the result, so the browser shows a normal page that can be reloaded or bookmarked.',
      'That is the Post/Redirect/Get pattern: submit an order, receive a 303 to `/orders/58213/confirmation`, load it with GET. Refreshing the confirmation page then repeats a harmless GET instead of resubmitting the form and charging the card twice. A 303 in reply to a GET means the server has no transferable representation of the target but can point to a related one; linked-data publishers use it to separate a thing from a document about it.',
    ],
    cache: 'No, unless the response carries explicit freshness. The page it points to is cached on its own terms.',
    retry: 'Do not resend the original POST; it has already been processed. Fetch the `Location` URL with GET.',
    headers: [
      {
        name: 'Location',
        note: "The result or status resource to load with GET, for example the new order's confirmation page.",
      },
    ],
    fixHeading: 'Using 303 for form submissions',
    owner: [
      "Answer successful form POSTs with 303. In Express: `res.redirect(303, '/orders/58213/confirmation')`; in Rails: `redirect_to order_path(@order), status: :see_other`. Turbo in Rails 7 and later expects exactly this after a form submission.",
      "With `fetch()`, a 303 is followed automatically and the method becomes GET; read `response.url` to see where you ended up, or pass `redirect: 'manual'` to handle it yourself.",
      'On validation errors, do not redirect at all. Re-render the form with a 4xx such as [422](/http-status/422/) so the user input and the error messages survive.',
    ],
    example: `HTTP/1.1 303 See Other
Date: Wed, 18 Nov 2026 03:36:59 GMT
Location: /orders/58213/confirmation
Content-Length: 0`,
    related: [302, 307, 201],
    compare: [
      '303 vs 302: both switch POST to GET in browsers, but 303 says so in the spec while 302 only permits it for historical reasons. Non-browser clients behave more consistently with 303.',
      '303 vs 307: opposite intents. A 307 asks the client to repeat the same POST at another URL; a 303 says the POST is done and the client should go and GET the outcome. For an API that creates a resource, [201 Created](/http-status/201/) with `Location` usually beats a 303, since the client gets the result without a second request.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'uuid-generator'],
  },
  {
    code: 304,
    name: 'Not Modified',
    kind: 'official',
    source: 'RFC 9110 §15.4.5',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.5',
    short: 'Your cached copy is still valid; no body is sent',
    answer:
      "A 304 means the copy already in your browser's cache is still current, so the server confirms it without sending the file again.",
    title: 'HTTP 304 Not Modified: Caching, ETags and Fixes',
    description:
      'HTTP 304 Not Modified tells a client its cached copy is still good. How ETag, If-None-Match and Last-Modified work, why 304s fail behind gzip, and stale-page fixes.',
    meaning: [
      'RFC 9110 §15.4.5 defines 304 Not Modified as the answer to a conditional GET or HEAD whose condition evaluated false: the server would have sent a 200, but the client already holds an identical representation. The client either sent `If-None-Match` with an ETag it stored earlier or `If-Modified-Since` with a `Last-Modified` date, and the server found no change.',
      'A 304 has no body; the message stops right after its header section. It must still carry whichever of `Cache-Control`, `Content-Location`, `Date`, `ETag`, `Expires` and `Vary` a 200 would have included, because the client uses them to refresh the stored copy (RFC 9111 §4.3.4). The payoff is large: revalidating a 900 KB script costs a few hundred bytes instead of the whole file.',
      'Despite its place in the 3xx class, a 304 moves nothing. It is a cache success, not an error, and effectively sends the client back to the copy it already has.',
    ],
    cache: 'A 304 is not stored as a response of its own; caches use it to freshen the stored 200 it validated, updating headers and expiry.',
    retry: 'Nothing to retry. To force a full download, send the request without validators, which is what a hard reload does.',
    headers: [
      {
        name: 'ETag',
        note: 'The validator being compared. Strong (`"v3-9f2c"`) or weak (`W/"v3-9f2c"`); `If-None-Match` uses weak comparison, so either produces a 304.',
      },
      { name: 'Last-Modified', note: 'Date-based validator, accurate to one second; the client echoes it in `If-Modified-Since`.' },
      { name: 'Cache-Control', note: 'Should be repeated on the 304 so the refreshed copy gets the right new lifetime.' },
      { name: 'Vary', note: 'Must match what the 200 sent, or caches can mix up variants of the same URL.' },
    ],
    visitor: [
      'A 304 is never a problem in itself. If a page looks out of date, do a hard reload (Ctrl+Shift+R, or Cmd+Shift+R on a Mac), which skips revalidation and fetches every file fresh.',
    ],
    owner: [
      "Make sure validators survive compression. nginx turns a strong ETag into a weak one when it gzips a response, which still works; Apache's `mod_deflate` appends `-gzip` to the ETag, so check that a request echoing that value really returns 304 and not a full 200.",
      "Express sends weak ETags and 304s automatically for `res.send()` and `res.json()` by comparing the request's validators with the generated body; switch this off with `app.set('etag', false)` only if a proxy in front handles it.",
      'If deploys do not show up, the problem is usually freshness, not 304. Files with a long `max-age` are reused without asking the server at all. Fingerprint asset names (`app.4f1e9c.js`) and serve HTML with `Cache-Control: no-cache` so it is always revalidated.',
      'Load balancers can defeat ETags. If each backend derives ETags from inode numbers, as older Apache `FileETag` defaults did, the same file has a different ETag on every server and revalidation fails much of the time; base them on size and modification time instead.',
    ],
    example: `HTTP/1.1 304 Not Modified
Date: Wed, 01 Jul 2026 11:29:17 GMT
ETag: "v3-9f2c"
Cache-Control: public, max-age=600
Vary: Accept-Encoding`,
    related: [200, 412, 206],
    compare: [
      '304 vs 200: in DevTools, `200 (from disk cache)` or `(memory cache)` means the browser reused its copy without contacting the server; a 304 means it asked and was told the copy is current. Both avoid re-downloading the body, but only the 304 costs a round trip.',
      '304 vs 412: the same validators drive both. `If-None-Match` on a GET produces a 304 when the ETag matches; on a PUT or DELETE, a failed condition produces [412 Precondition Failed](/http-status/412/), which protects against overwriting someone else\'s change. A [206](/http-status/206/) is the other way a cache saves bytes, by fetching only part of a file.',
    ],
    tools: ['hash-generator', 'unix-timestamp-converter', 'url-cleaner'],
  },
  {
    code: 305,
    name: 'Use Proxy',
    kind: 'official',
    state: 'deprecated',
    source: 'RFC 9110 §15.4.6',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.6',
    short: 'Deprecated: access the resource through the proxy named in Location',
    answer:
      'A 305 means the server wants the request repeated through a particular proxy; the code is deprecated, and browsers do not act on it for security reasons.',
    description:
      'HTTP 305 Use Proxy told clients to retry through a given proxy. Why RFC 7231 deprecated it, how browsers treat it today, and what replaces it for proxy setup.',
    meaning: [
      'RFC 9110 §15.4.6 records 305 Use Proxy as defined in an earlier version of HTTP and now deprecated. Under RFC 2616 it told the client that the requested resource must be accessed through the proxy given in `Location`, and the client was expected to repeat the request through that proxy.',
      'The flaw is that it let any server, or anyone able to tamper with an unencrypted response, reconfigure a client and route later traffic through a machine of their choosing. RFC 7231 deprecated it over those concerns about in-band proxy configuration, and mainstream browsers do not act on it.',
    ],
    cache: 'No.',
    retry: 'Do not follow the proxy suggestion. Treat a 305 as an error and contact whoever runs the server.',
    headers: [
      { name: 'Location', note: 'Under the old definition, the URI of the proxy to use, not of the resource.' },
    ],
    fixHeading: 'Configuring proxies without 305',
    owner: [
      'Configure proxies out of band: a PAC file, WPAD on managed networks, the operating system proxy settings, or the `HTTPS_PROXY` and `NO_PROXY` environment variables most command-line tools read.',
      'If a legacy appliance sends 305, replace the behaviour with a transparent gateway or an explicit proxy setting; no current client will follow it.',
    ],
    example: `HTTP/1.1 305 Use Proxy
Date: Tue, 14 Apr 2026 08:44:21 GMT
Location: http://proxy.branch-office.example:3128/`,
    related: [306, 407],
    compare: [
      '305 vs 306: 306 was a related idea, Switch Proxy, which asked clients to use a different proxy for subsequent requests; it never reached a standard and is now reserved.',
      '[407 Proxy Authentication Required](/http-status/407/) is the live proxy-related code, sent by a proxy you are already configured to use when it wants credentials.',
    ],
    tools: ['what-is-my-ip', 'webrtc-leak-test', 'dns-lookup'],
  },
  {
    code: 306,
    name: 'Switch Proxy (Unused)',
    kind: 'reserved',
    source: 'RFC 9110 §15.4.7',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.7',
    short: 'Reserved and unused; once proposed as Switch Proxy',
    answer:
      'A 306 means nothing in current HTTP: the code is reserved and has been unused since a 1990s draft briefly gave it the name Switch Proxy.',
    title: 'HTTP 306 Switch Proxy: Unused and Reserved',
    description:
      'HTTP 306 is a reserved, unused status code. Its history as Switch Proxy, why RFC 9110 keeps it out of use, and what to do if a server ever sends one.',
    meaning: [
      'RFC 9110 §15.4.7 says only that the 306 status code was defined in a previous version of the specification, is no longer used, and is reserved. IANA lists it as (Unused), which means it cannot be assigned to anything new.',
      'The earlier definition came from an Internet-Draft on proxy redirection, where 306 Switch Proxy told a client to send subsequent requests through the proxy it named. RFC 2616 already listed the code as unused in 1999, and its companion [305 Use Proxy](/http-status/305/) was later deprecated over the same security worries.',
    ],
    cache: 'No caching behaviour of its own; a client that does not recognise 306 handles it as a generic 300.',
    retry: 'Retrying will not help; a server sending 306 is broken or running custom code.',
    headers: [
      {
        name: 'Location',
        note: 'Any `Location` on a 306 means nothing to current clients, which fall back to treating the response as a 300.',
      },
    ],
    fixHeading: 'If you see a 306',
    owner: [
      'Find the component that emitted it, usually custom middleware or a proxy rule with a typo in the status number, and change it to the redirect you meant, most likely 302 or 307.',
      'Never pick 306 for an application-specific meaning. Reserved codes stay reserved so that a future specification can reuse them without colliding with old deployments.',
    ],
    example: `HTTP/1.1 306 Switch Proxy
Date: Wed, 25 Mar 2026 17:10:45 GMT
Content-Length: 0`,
    related: [305, 300, 418],
    compare: [
      '306 vs 305: both concerned proxies and neither is usable today. 305 is formally deprecated; 306 never had a ratified meaning.',
      '306 vs 418: [418](/http-status/418/) is the other reserved code, kept out of circulation because a joke made it too widely deployed rather than because it was retired. A client that receives either falls back on the class: 306 behaves as a [300](/http-status/300/), 418 as a 400.',
    ],
    tools: ['url-encoder-decoder', 'dns-lookup', 'what-is-my-ip'],
  },
  {
    code: 307,
    name: 'Temporary Redirect',
    kind: 'official',
    source: 'RFC 9110 §15.4.8',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.8',
    short: 'Temporarily at another URL; repeat the same method and body there',
    answer:
      'A 307 means the resource is temporarily at another URL and the client must repeat the exact same request there, keeping the method and body unchanged.',
    title: '307 Temporary Redirect: Meaning and HSTS Redirects',
    description:
      'HTTP 307 Temporary Redirect repeats the same method and body at a new URL. Why Chrome shows 307 Internal Redirect for HSTS, 307 vs 302, and when APIs need it.',
    meaning: [
      'RFC 9110 §15.4.8 defines 307 Temporary Redirect: the resource is temporarily at another URI, and the user agent must not change the request method when it follows the redirect. A POST stays a POST, with the same body. As with 302, the client keeps using the original URI for future requests.',
      "HTTP/1.1 introduced 307 to resolve the ambiguity of 302: browsers had turned POST into GET on a 302 for so long that the behaviour could not be undone, so a new code was needed for 'same request, different place'. It suits shedding load to another region, a temporary maintenance host for an API, or moving a webhook receiver for a few hours.",
      "Most people meet it in Chrome DevTools as `307 Internal Redirect`. That one never came from a server: when a site is on the browser's HSTS list, Chrome rewrites `http://` to `https://` internally and records the step as a 307 with the header `Non-Authoritative-Reason: HSTS`. Seeing it means HSTS is working.",
    ],
    cache: 'No, unless the response explicitly allows it with `Cache-Control` or `Expires`.',
    retry: 'Yes, at the new location: repeat the identical request to the `Location` URL, and keep using the original URL afterwards.',
    headers: [
      { name: 'Location', note: 'The temporary URL. The client resends the same method, headers and body there.' },
      {
        name: 'Non-Authoritative-Reason',
        note: 'Never sent by servers. Chrome adds `Non-Authoritative-Reason: HSTS` to its synthetic 307 so DevTools can explain the internal upgrade.',
      },
    ],
    visitor: [
      'A `307 Internal Redirect` in DevTools is the browser upgrading to HTTPS by itself. There is nothing to fix.',
      'If a site sends you round in circles, treat it like any redirect loop: clear the cookies and cached files for that site, or try a private window.',
    ],
    owner: [
      'Use 307 when the method matters. A JSON order POSTed to `/api/v1/orders` that gets a 302 may arrive at the new URL as a bodiless GET in some clients; with 307 it arrives intact.',
      '`fetch()` cannot resend a request body supplied as a stream, so a 307 in reply to a streaming upload fails with a network error. Upload a `Blob` or string instead, or point clients at the new URL directly.',
      "Express: `res.redirect(307, 'https://eu-west.api.example.net' + req.originalUrl)`. nginx: `return 307 https://standby.example.net$request_uri;`. Apache: `Redirect 307 /api/ https://standby.example.net/api/`.",
      'Next.js redirects with `permanent: false` produce 307 rather than 302 for this reason, so a 307 in your logs may come from framework config rather than your own code.',
      'For HSTS itself, send `Strict-Transport-Security: max-age=31536000; includeSubDomains` over HTTPS. After a first secure visit, the browser performs the internal 307 and plain HTTP requests never leave the machine.',
    ],
    example: `HTTP/1.1 307 Temporary Redirect
Date: Thu, 03 Dec 2026 15:52:28 GMT
Location: https://eu-west.api.example.net/v1/orders
Content-Length: 0`,
    related: [308, 302, 303],
    compare: [
      "307 vs 308: identical method-preserving rules; the only difference is permanence. 307 is for 'go there this time', 308 for 'go there from now on', which also lets browsers cache the redirect and search engines move the URL in their index.",
      '307 vs 302: in theory 302 also meant same request, new place, but browsers convert POST to GET on a 302. If the method must survive, 307 is the only safe temporary redirect. When you want the method to change, the explicit choice is [303 See Other](/http-status/303/).',
    ],
    tools: ['url-encoder-decoder', 'dns-lookup', 'url-cleaner'],
  },
  {
    code: 308,
    name: 'Permanent Redirect',
    kind: 'official',
    source: 'RFC 9110 §15.4.9',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.4.9',
    short: 'Permanently at a new URL; repeat the same method and body there',
    answer:
      'A 308 means the resource now lives permanently at a new URL, and the client must send the same request there without changing the method or body.',
    title: '308 Permanent Redirect vs 301: Meaning and Uses',
    description:
      'HTTP 308 Permanent Redirect moves a URL for good while keeping the method and body. How it differs from 301, Next.js trailing-slash 308s, and server config.',
    meaning: [
      'RFC 9110 §15.4.9 defines 308 Permanent Redirect as the target resource having a new permanent URI, with the user agent forbidden from changing the method when following it. It first appeared in RFC 7538 in 2015 as the permanent counterpart to 307, closing the last gap in the redirect table: a permanent move guaranteed to keep a POST a POST.',
      'Search engines treat a 308 like a 301, passing indexing signals to the new URL, and browsers cache it in the same way. Frameworks have adopted it as their default permanent redirect: Next.js uses 308 for `permanent: true` redirects and for its automatic trailing-slash normalisation, which is why `/pricing/` becoming `/pricing` shows up as a 308 on many sites.',
      'Support is universal in current browsers. The last notable holdout was Internet Explorer 11 on Windows 7 and 8.1, which did not follow 308, one reason older guides still recommend 301 for web pages.',
    ],
    cache: 'Yes. Like 301, a 308 may be stored without explicit freshness under RFC 9110 §15.1, so browsers can keep it indefinitely.',
    retry: 'Follow `Location` with the same method and body, and update stored links and configuration to the new URL.',
    headers: [
      {
        name: 'Location',
        note: 'The new permanent URL for the request. Clients replay the same method, headers and body against it.',
      },
      {
        name: 'Cache-Control',
        note: 'Optional, but a modest `max-age` while you test protects returning visitors from a mistake you later need to undo.',
      },
    ],
    visitor: [
      'A 308 is a normal permanent redirect and needs no action. If an old bookmark lands somewhere odd, update it to the address you end up on.',
    ],
    owner: [
      'Choose 308 over 301 for API endpoints and any URL that receives POST, PUT or PATCH. A client posting to a moved `/v1/payments` endpoint keeps its body with 308; with 301 it may arrive as an empty GET.',
      "nginx: `return 308 https://api.example.org$request_uri;`. Apache: `Redirect 308 /v1/ https://api.example.org/v1/`. Express: `res.redirect(308, '/v2/payments')`. Cloudflare Redirect Rules let you pick 308 from the status list.",
      'Check old HTTP clients before switching. Some embedded devices, scripts built on very old libraries, and IE11 on older Windows treat 308 as an unknown 3xx and stop, so keep 301 where those clients matter and the method is always GET.',
      'Do not chain a 308 behind a 301 or 302. An earlier hop can still rewrite the method, losing the guarantee you added the 308 for.',
    ],
    example: `HTTP/1.1 308 Permanent Redirect
Date: Wed, 21 Oct 2026 01:05:36 GMT
Location: https://api.example.org/v2/payments
Content-Type: text/plain
Cache-Control: max-age=86400

Moved to https://api.example.org/v2/payments`,
    related: [301, 307, 302],
    compare: [
      '308 vs 301: both are permanent and treated alike by search engines. The difference is the method: a 301 lets clients turn POST into GET, a 308 forbids it. For ordinary web pages fetched with GET, either works.',
      '308 vs 307: the same rules for keeping the method, with a different lifetime. Use [307](/http-status/307/) while a move is temporary and 308 once it is final. The older [302](/http-status/302/) is the temporary, method-changing code that neither should be confused with.',
    ],
    tools: ['url-cleaner', 'url-encoder-decoder', 'slug-generator'],
  },
  {
    code: 400,
    name: 'Bad Request',
    kind: 'official',
    source: 'RFC 9110 §15.5.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.1',
    short: 'The server could not or would not process a malformed or invalid request',
    answer:
      'A 400 means the server refused to process the request because something in it looked wrong: broken syntax, invalid framing, a bad parameter or a header it could not parse.',
    title: '400 Bad Request Error: Causes and How to Fix It',
    description:
      'A 400 Bad Request means the server rejected a malformed request. Common causes such as oversized cookies, bad JSON and broken URLs, with fixes for nginx and Express.',
    meaning: [
      'RFC 9110 §15.5.1 defines 400 Bad Request as the server being unable or unwilling to process a request because of something it perceives to be a client error, and gives three examples: malformed request syntax, invalid request message framing and deceptive request routing. It is the catch-all of the 4xx class. When nothing more specific fits, a server falls back to 400.',
      'On the wire that covers a lot of ground. A space inside the path, a `Content-Length` that disagrees with the body, a request carrying both `Content-Length` and `Transfer-Encoding` (a request-smuggling pattern that careful servers reject outright), a JSON body with a trailing comma, or an HTTP/1.1 request with no `Host` header all earn a 400. The last one is mandatory: RFC 9112 §3.2 says a server must answer 400 to an HTTP/1.1 request that lacks `Host` or carries more than one.',
      'Browsers show a 400 most often for a reason unrelated to the page itself: a cookie jar that has grown too large for the server to accept. nginx words that error as "400 Bad Request: Request Header Or Cookie Too Large", which is its internal [494](/http-status/494/) sent out as a plain 400.',
    ],
    cache: 'No. A 400 is not heuristically cacheable, so a cache keeps one only when `Cache-Control` explicitly allows it.',
    retry: 'Not unchanged. The same bytes produce the same 400, so change the request first: clear cookies, fix the body or correct the URL.',
    headers: [
      {
        name: 'Content-Type',
        note: 'For an API, `application/problem+json` (RFC 9457) with a `detail` member naming the field or position that failed is far more useful than a bare status line.',
      },
      {
        name: 'Connection',
        note: 'A server that can no longer trust the framing of a bad request should send `Connection: close` and drop the connection, because it cannot tell where the next request would begin.',
      },
    ],
    visitor: [
      'Clear the cookies for that one site. In Chrome, open the site information icon at the left of the address bar and delete its cookies and site data. Oversized or corrupted cookies are the most common cause of a 400 on an ordinary website.',
      'Retype the address instead of pasting it. A `%` that is not followed by two hex digits, or a space copied from a document, makes the request invalid; the [URL decoder](/tools/url-encoder-decoder/) points at the exact broken escape.',
      'If an upload fails with 400, look for unusual characters in the file name and try a smaller file. Some servers report an oversized upload as a 400 instead of a 413.',
      'Turn off extensions that rewrite requests, such as header modifiers and some privacy add-ons, and try again in a private window.',
    ],
    owner: [
      'Read the error log, not just the access log. nginx records the reason there, for example `client sent invalid request while reading client request line` or `client sent too long header line`.',
      'For header and cookie size, raise `large_client_header_buffers` in nginx (the default `4 8k` means no single header line may exceed 8 KB) or `LimitRequestFieldSize` in Apache (8,190 bytes by default), then find out why the cookies grew so large.',
      'In Express, `express.json()` answers malformed JSON with a 400 whose error type is `entity.parse.failed`. Add an error handler that turns it into a readable message, and validate bodies against a schema so clients learn which field is wrong. Pasting a failing body into the [JSON formatter](/tools/json-formatter/) shows the exact line.',
      'Behind a load balancer, compare what the client sent with what reached the app. AWS Application Load Balancers answer malformed requests, and headers beyond their size limits, with their own 400, so the application never sees the request and its logs stay empty.',
      'Send 400 only when nothing narrower fits: 401 for credentials, 413 for body size, 415 for content type, and [422](/http-status/422/) for well-formed data that fails validation.',
    ],
    example: `HTTP/1.1 400 Bad Request
Date: Mon, 09 Nov 2026 22:47:15 GMT
Content-Type: application/problem+json
Connection: close

{"type":"https://api.example.com/problems/invalid-json","title":"Request body is not valid JSON","status":400,"detail":"Unexpected token } at line 4, column 1"}`,
    related: [422, 415, 413, 404],
    compare: [
      '400 vs 422: the dividing line is whether the server could read the request at all. A body that is not valid JSON is a 400; valid JSON whose `email` field holds `"not-an-email"` is a 422, at least in APIs that follow that convention. Rails, Laravel and the GitHub API all use 422 for validation failures, while plenty of other APIs return 400 for both.',
      '400 vs 415: if the body parses but arrives labelled `text/plain` at an endpoint that accepts only `application/json`, the specific answer is [415](/http-status/415/). A request that is too large belongs to 413 or 431 rather than the generic 400.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'base64-encoder-decoder'],
  },
  {
    code: 401,
    name: 'Unauthorized',
    kind: 'official',
    source: 'RFC 9110 §15.5.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.2',
    short: 'Valid credentials are missing or were rejected; authenticate and try again',
    answer:
      'A 401 means the request needs valid credentials: you are not signed in, or the password, cookie or token that was sent is missing, expired or wrong.',
    title: 'HTTP 401 Unauthorized: Meaning, Causes and Fixes',
    description:
      'HTTP 401 Unauthorized means credentials are missing or rejected. How WWW-Authenticate works, why tokens expire early, and 401 vs 403 for APIs.',
    meaning: [
      'RFC 9110 §15.5.2 defines 401 Unauthorized as the server refusing the request because it lacks valid authentication credentials for the target resource. The name is a historical slip: the code is about authentication (who you are), not authorisation (what you are allowed to do). A server that sends it must include at least one `WWW-Authenticate` challenge naming the scheme it accepts, such as `Basic`, `Bearer` or `Digest`.',
      'When the request already carried credentials, a 401 says they were refused. APIs return it for an expired JWT, a revoked API key or a token signed by the wrong issuer. Browsers react to a `Basic` or `Digest` challenge on a page load by showing their own username and password dialog, which is why a misconfigured realm produces a login box that keeps coming back however many times you fill it in.',
    ],
    cache: 'No. A 401 is not heuristically cacheable, and a shared cache must not reuse a response to a request that carried `Authorization` unless the response explicitly allows it (RFC 9111 §3.5).',
    retry: 'Yes, once, with new or refreshed credentials. Repeating the request with the same token fails again, and a run of failures can trigger an account lockout.',
    headers: [
      {
        name: 'WWW-Authenticate',
        note: 'Required. Carries one or more challenges, for example `Bearer realm="orders", error="invalid_token", error_description="The access token expired"` in the format RFC 6750 §3 sets out for OAuth bearer tokens.',
      },
      {
        name: 'Authorization',
        note: 'The request header the client answers with: `Bearer` plus a token, or `Basic` plus the Base64 encoding of `user:password`, which is encoding rather than encryption and needs HTTPS.',
      },
    ],
    visitor: [
      'Sign in again. A session cookie that expired, or one cleared when a private window closed, is the most common cause.',
      'If the browser login box keeps reappearing, the username or password is wrong for that realm. On a work intranet, the account may also lack access to that particular server.',
      "Clear the site's cookies if you are signed in and still see 401 errors; a stale cookie from an older session can be sent ahead of the fresh one.",
    ],
    owner: [
      'Always send `WWW-Authenticate` with a 401. Without it the response breaks the spec, and some HTTP clients will not retry with credentials at all.',
      "Decode the token the client sent and compare its `exp`, `nbf`, `aud` and `iss` claims with what the API expects; the [JWT decoder](/tools/jwt-decoder/) shows them as readable dates. A clock difference of a minute between issuer and API can make a brand-new token look expired, so allow a small leeway in the verifier.",
      'Check that every proxy forwards the `Authorization` header. Apache in front of PHP-FPM drops it unless you add `CGIPassAuth On`, and some load balancers strip it on redirects between hosts.',
      'For nginx Basic auth, confirm the `auth_basic_user_file` path exists and is readable by the worker user; an unreadable file fails every login with a 500, a wrong password with a 401.',
      'Let CORS preflights through. Browsers send `OPTIONS` without credentials, so auth middleware that answers the preflight with 401 stops the real request from ever being sent.',
    ],
    example: `HTTP/1.1 401 Unauthorized
Date: Thu, 17 Dec 2026 04:21:37 GMT
WWW-Authenticate: Bearer realm="orders", error="invalid_token", error_description="The access token expired"
Content-Type: application/problem+json
Cache-Control: no-store

{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Token expired at 2026-12-17T04:00:00Z"}`,
    related: [403, 407, 511, 400],
    compare: [
      '401 vs 403: a 401 says "I do not know who you are; authenticate and ask again", while a 403 says "I know who you are, or it makes no difference, and the answer is no". Signing in fixes a 401 but never a 403. For an API the rule of thumb is: missing or invalid token, 401; valid token without the scope or role the endpoint needs, 403.',
      '407 is the same challenge issued by a proxy between you and the site, using `Proxy-Authenticate` and `Proxy-Authorization` in place of the usual pair. A captive portal that answers with 511 also wants a login, but for the network you are on rather than the site you asked for.',
    ],
    tools: ['jwt-decoder', 'base64-encoder-decoder', 'hmac-generator'],
  },
  {
    code: 402,
    name: 'Payment Required',
    kind: 'official',
    source: 'RFC 9110 §15.5.3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.3',
    short: 'Reserved for future use; some services send it over an unpaid bill or declined card',
    answer:
      'A 402 means payment is needed before the request can go ahead; the code was set aside for digital payments in 1997 and has never been standardised, so each service uses it in its own way.',
    description:
      'HTTP 402 Payment Required has been reserved for future use since 1997. How Stripe, Shopify and Cloudflare use it today, and what to do when an API answers with one.',
    meaning: [
      'RFC 9110 §15.5.3 says only that 402 Payment Required is reserved for future use. It has carried that note since RFC 2068 introduced it in 1997, when pay-per-page micropayments looked imminent, and no standard has ever defined how a client should pay or what the response ought to contain.',
      'Services fill the gap themselves. Stripe returns 402 when the parameters were valid but the request still failed, typically a declined card. Shopify answers 402 for a store frozen over an unpaid bill. Cloudflare\'s pay-per-crawl scheme, announced in 2025, replies to AI crawlers with 402 and a price, and the x402 proposal uses the code to ask software agents for small stablecoin payments.',
    ],
    cache: 'No. It is not heuristically cacheable, and a payment state can change at any moment.',
    retry: 'Only once the money problem is solved: another card, a settled invoice or an upgraded plan.',
    headers: [
      {
        name: 'Content-Type',
        note: 'With no standard payment mechanism, the body is where a service explains what is owed and where to pay, usually as JSON with a billing link or an error code.',
      },
    ],
    visitor: [
      'On a website, a 402 usually means a subscription has lapsed or the content sits behind a paywall. Sign in and check the account\'s billing page.',
      'In an app that relies on a paid API, the app operator\'s own account may be in arrears. Report it; nothing on your device will change the answer.',
    ],
    owner: [
      'If calls to a third-party API start failing with 402, check its dashboard for a failed card, an exhausted prepaid balance or a free allowance that has run out.',
      'Before adopting 402 in your own API, document exactly what the body contains. Generic HTTP clients have no built-in handling for it, which is why many APIs report "your plan does not include this" as a 403 with a clear error code instead.',
    ],
    example: `HTTP/1.1 402 Payment Required
Date: Wed, 21 Oct 2026 10:05:52 GMT
Content-Type: application/json

{"error":{"type":"card_error","code":"card_declined","message":"Your card was declined."}}`,
    related: [403, 429, 401],
    compare: [
      '402 vs 403: both refuse, but a 402 implies that paying would change the outcome. Because 402 has no agreed meaning, many SaaS products return [403](/http-status/403/) for features outside your plan. When the limit is a free-tier quota of requests rather than a bill, [429](/http-status/429/) is the more common reply.',
    ],
  },
  {
    code: 403,
    name: 'Forbidden',
    kind: 'official',
    source: 'RFC 9110 §15.5.4',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.4',
    short: 'The server understood the request and refuses it; other credentials will not help',
    answer:
      'A 403 means the server understood the request but refuses to carry it out, and signing in again or retrying with the same credentials will not change that.',
    title: '403 Forbidden Error: What It Means and How to Fix It',
    description:
      'A 403 Forbidden means the server refuses the request. How file permissions, missing index files, IP rules and WAFs cause it, and how 403 differs from 401 and 404.',
    meaning: [
      'RFC 9110 §15.5.4 defines 403 Forbidden as a server that understood the request but refuses to fulfil it. If the request carried credentials, the server considers them insufficient, and the client should not repeat the request with the same ones. The server may explain the refusal in the body, or answer [404](/http-status/404/) instead when it would rather not admit the resource exists.',
      'On a web server, a 403 nearly always comes from configuration rather than application code: a directory with no index file and listings switched off, a file the server process cannot read, a `deny` rule matching your address, or a web application firewall deciding the request looks hostile. In an API it usually means the token is valid but lacks the role or scope the endpoint requires.',
      'Sites behind Cloudflare add their own variants. A WAF custom rule shows the "Sorry, you have been blocked" page with a 403 status, and Cloudflare error 1020 (Access denied) is the same kind of firewall match.',
    ],
    cache: 'No. A 403 is not heuristically cacheable, although a CDN told to cache errors can keep a fixed permission problem visible for a few minutes.',
    retry: 'Not with the same request and credentials. Something has to change first: file permissions, the account\'s role, or the network the request comes from.',
    headers: [
      {
        name: 'WWW-Authenticate',
        note: 'Usually absent, and its absence is part of the signal that signing in again is not expected to help. OAuth bearer APIs are the exception: RFC 6750 §3.1 has them return 403 with `error="insufficient_scope"` in this header when a valid token lacks a scope.',
      },
      {
        name: 'CF-Ray',
        note: 'On a Cloudflare block page, the Ray ID identifies the exact event in the site\'s Security Events log. Quote it when asking the owner to unblock you.',
      },
    ],
    visitor: [
      'If the page used to work, your IP address may have been blocked or flagged. Try another network such as mobile data, or switch off a VPN whose shared exit address may be on a blocklist. [What is my IP](/tools/what-is-my-ip/) shows the address the site sees.',
      'On a Cloudflare "you have been blocked" page, copy the Ray ID and send it to the site owner. Only they can allow the request.',
      'Sign in with an account that has access, or ask an administrator to grant it. A 403 after signing in means the account itself lacks permission.',
      'Check that the URL points at a page rather than a folder. Requests for paths like `/uploads/` are deliberately refused on many sites.',
    ],
    owner: [
      'Check permissions and ownership. The worker user (`www-data`, `nginx` or `apache`) needs read permission on files and execute permission on every parent directory; 644 for files and 755 for directories is the usual baseline. nginx logs `(13: Permission denied)` in its error log when this is the cause.',
      'A directory request with no index file returns 403 when listings are off, and nginx logs `directory index of "/var/www/site/docs/" is forbidden`. Add an `index.html`, fix the `index` directive, or turn on `autoindex on;` for that location if a listing is what you want.',
      'In Apache 2.4, access control lives in `Require`. A leftover `Order deny,allow` block from 2.2, or a missing `Require all granted` in the `<Directory>` section, forbids everything beneath it. `Options -Indexes` gives a 403 for folder listings, which is normally intended.',
      'Review IP rules. nginx checks `allow` and `deny` lines in order and the first match wins, so a `deny all;` placed above an `allow` blocks everyone. Express behind a proxy needs `app.set("trust proxy", ...)`, or every client appears to come from the proxy\'s address. The [subnet calculator](/tools/subnet-calculator/) confirms whether an address sits inside a CIDR range.',
      'With Cloudflare in front, search Security Events by Ray ID to see whether a managed rule, a custom rule or Bot Fight Mode issued the block, then add a skip rule for the legitimate traffic.',
      'On SELinux systems such as RHEL and Fedora, files moved into the web root can keep the wrong security label. A 403 despite correct Unix permissions is the hint, and `restorecon -Rv /var/www/html` resets the context.',
    ],
    example: `HTTP/1.1 403 Forbidden
Date: Fri, 16 Oct 2026 14:22:08 GMT
WWW-Authenticate: Bearer error="insufficient_scope", scope="invoices:write"
Content-Type: application/json

{"error":"insufficient_scope","message":"This token can read invoices but not create them"}`,
    related: [401, 404, 451, 429],
    compare: [
      '403 vs 401: the test is whether signing in could help. A 401 asks for credentials and has to say how to send them; a 403 has already made up its mind. An API that returns 403 for an expired token sends clients the wrong signal, because refreshing the token would have fixed it, and that situation is a [401](/http-status/401/).',
      '403 vs 404: either can protect a private resource, but only a 404 hides that it exists. When the refusal is for legal reasons, [451](/http-status/451/) says so explicitly, and a block that lifts once a client slows down is really a 429.',
    ],
    tools: ['what-is-my-ip', 'subnet-calculator', 'jwt-decoder'],
  },
  {
    code: 404,
    name: 'Not Found',
    kind: 'official',
    source: 'RFC 9110 §15.5.5',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.5',
    short: 'Nothing exists at this URL, or the server will not say whether anything does',
    answer:
      'A 404 means the server could not find anything at the URL you requested, or has chosen not to reveal whether something exists there.',
    description:
      'A 404 Not Found means nothing answers at that URL. What the spec says, soft 404s, caching, and how to find and fix broken links in nginx, Apache and Express.',
    meaning: [
      'RFC 9110 §15.5.5 defines 404 Not Found as the origin server either not finding a current representation for the target resource or not being willing to disclose that one exists. The code says nothing about whether the absence is temporary or permanent; that is the job of [410 Gone](/http-status/410/), which promises the resource is not coming back.',
      'Servers send a 404 when no route, file or database row matches the path: a deleted post, a typo, a product ID that was never issued, or an asset the last build failed to produce. Because the spec lets a 404 mean "not telling", many services use it in place of 403 for private resources. GitHub answers 404 for a private repository you cannot see, so outsiders cannot even confirm that the repository name exists.',
      'A 404 is a verdict on the path, not the domain. If the hostname does not resolve, there is no HTTP exchange at all and the browser shows a DNS failure such as `DNS_PROBE_FINISHED_NXDOMAIN`; a [DNS lookup](/tools/dns-lookup/) tells the two situations apart.',
    ],
    cache: 'Yes. A 404 is heuristically cacheable (RFC 9110 §15.1), so browsers and CDNs may store it even without freshness headers. Send `Cache-Control` to keep that lifetime short.',
    retry: 'Repeating the identical request is pointless unless the content is about to be published. Correct the URL first.',
    headers: [
      {
        name: 'Cache-Control',
        note: 'Decides how long a CDN keeps the miss. A short `max-age=60` stops a file that was briefly absent from being reported missing for hours after you upload it.',
      },
      {
        name: 'Content-Type',
        note: 'Error pages for people are `text/html`; an API should answer with JSON, ideally `application/problem+json` (RFC 9457), naming the resource it could not find.',
      },
    ],
    visitor: [
      'Check the address for typos, stray punctuation or a trailing bracket picked up when the link was pasted. Paths are case-sensitive on most servers, so `/About` and `/about` can be different pages.',
      'Trim the path one segment at a time from the right until a page loads, then navigate from there or use the site search.',
      'If you followed a link from another site, the page has probably moved or been removed. Search the site for its title, or look the old URL up at web.archive.org.',
      'A 404 on every page of a site that worked yesterday usually means a broken deployment. Nothing on your side will fix it; try again later.',
    ],
    owner: [
      "Find what is missing before fixing anything. In a combined-format access log, `awk '$9 == 404 {print $7}' access.log | sort | uniq -c | sort -rn | head` lists the most requested missing paths; Google Search Console shows the same under Pages, Not found (404).",
      'When you move or rename a page, redirect the old path with a [301](/http-status/301/): `location = /old-post/ { return 301 /new-post/; }` in nginx, or `Redirect 301 /old-post/ /new-post/` in Apache.',
      'Make sure the error page carries a real 404 status. A friendly "page not found" served with 200 is a soft 404: Google flags it in Search Console and the dead URL lingers in search results. In Express, end the route chain with `app.use((req, res) => res.status(404).render("404"))`.',
      'Single-page apps behind a catch-all rewrite to `index.html` answer every unknown path with 200. Return 404 from the server for routes the app does not know, or have the client router render a `noindex` not-found view.',
      'After moving from Windows hosting to Linux, check the case of every link: IIS treats `/Images/Logo.png` and `/images/logo.png` as the same file, nginx and Apache do not. Paths with spaces or accents must also be percent-encoded consistently; the [URL encoder](/tools/url-encoder-decoder/) shows the exact form.',
    ],
    example: `HTTP/1.1 404 Not Found
Date: Thu, 17 Dec 2026 03:12:09 GMT
Content-Type: text/html; charset=utf-8
Cache-Control: public, max-age=300

<!doctype html>
<title>Page not found</title>
<p>Nothing lives at /blog/2019/old-post/. Try the archive.</p>`,
    related: [410, 403, 301, 400],
    compare: [
      '404 vs 410: both say nothing is at the URL, but 410 adds that the absence is deliberate and permanent. Google treats the two almost the same, although a 410 can get a URL dropped from the index a little sooner. Use 410 when you removed something on purpose, and 404 when there is just nothing to serve.',
      '404 vs 403: a 403 admits the resource exists and refuses access, while a 404 reveals nothing at all. Choose 404 when the existence of the resource is itself sensitive. And where 400 means the request was malformed, 404 means it was well formed but pointed at nothing.',
    ],
    tools: ['url-encoder-decoder', 'url-cleaner', 'dns-lookup'],
  },
  {
    code: 405,
    name: 'Method Not Allowed',
    kind: 'official',
    source: 'RFC 9110 §15.5.6',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.6',
    short: 'The URL exists but does not accept this HTTP method; Allow lists the ones it does',
    answer:
      'A 405 means the URL exists but does not accept the HTTP method you used, such as a POST sent to a page that only answers GET.',
    description:
      'HTTP 405 Method Not Allowed means the URL rejects that method. Why form posts and missing routes cause it, the required Allow header, and nginx and Express fixes.',
    meaning: [
      'RFC 9110 §15.5.6 defines 405 Method Not Allowed as a method that the origin server knows but that the target resource does not support. The server must send an `Allow` header listing the methods the resource does support, which hands the client everything it needs to correct itself.',
      'Typical triggers are a form that POSTs to a static HTML file, a `DELETE` sent to a collection that only takes `GET` and `POST`, or a webhook provider posting to a URL that your framework registered for GET only. nginx answers 405 whenever a POST reaches a static file, because its static handler serves only GET and HEAD.',
      'The difference from [501 Not Implemented](/http-status/501/) is scope: 405 says this resource does not take the method, 501 says the server does not support the method anywhere.',
    ],
    cache: 'Yes, heuristically (RFC 9110 §15.1). A CDN may hold a 405 without explicit freshness headers, so purge it after adding a method to a route.',
    retry: 'Not with the same method. Read `Allow` and resend using one of the listed methods, or fix the URL if the request went to the wrong endpoint.',
    headers: [
      {
        name: 'Allow',
        note: 'Required. A comma-separated list such as `Allow: GET, HEAD, OPTIONS`. An empty value is legal and means the resource currently accepts no methods at all, for example while disabled by configuration.',
      },
      {
        name: 'Access-Control-Allow-Methods',
        note: 'The CORS counterpart for browsers. A preflight `OPTIONS` request that gets a 405 makes the browser block the real request with a CORS error, even when the real method would have worked.',
      },
    ],
    visitor: [
      'Go back to the site\'s home page and repeat the action from there instead of reloading the result page. Revisiting a bookmarked form result often produces a 405.',
      'If a login or search form on a site fails with 405, the site is misconfigured. Report it to the owner; nothing in your browser causes this one.',
    ],
    owner: [
      'Look at the `Allow` header in the failing response to see which methods the route really registered. In Express, `app.get("/api/orders", ...)` does not answer `POST /api/orders`, and by default Express replies 404 to a method it has no handler for, so add a fallback that sends 405 with `Allow` if you want the precise code.',
      'On static sites served by nginx, point form `action` attributes at an application endpoint. Note that restricting methods with `limit_except GET { deny all; }` answers with 403, not 405.',
      'Watch for redirects that change the method. If `POST /api/orders` receives a 301 to `/api/orders/`, many clients follow it as a GET, which then hits a POST-only route; correct the URL or use a [308](/http-status/308/), which preserves the method.',
      'In Laravel, a 405 straight after adding a route often means a stale route cache; run `php artisan route:clear` (or rebuild with `route:cache`) after changing routes.',
      'Answer `OPTIONS` on every route that browsers call cross-origin, with `Access-Control-Allow-Methods` listing the real methods.',
    ],
    example: `HTTP/1.1 405 Method Not Allowed
Date: Tue, 08 Dec 2026 05:33:41 GMT
Allow: GET, HEAD, OPTIONS
Content-Type: application/json

{"error":"method_not_allowed","message":"DELETE is not supported on /v1/invoices; use GET"}`,
    related: [501, 404, 403, 308],
    compare: [
      '405 vs 501: a [501](/http-status/501/) is server-wide, for a method the server does not implement at all, while a 405 concerns one resource that could accept other methods. Both are cacheable by default, which is rare among error codes.',
      '405 vs 404: a 405 confirms that the resource exists, information a 404 would keep back. Since Express answers 404 for a path that exists only under another method, which of the two a client sees depends on the framework more than on HTTP.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'jwt-decoder'],
  },
  {
    code: 406,
    name: 'Not Acceptable',
    kind: 'official',
    source: 'RFC 9110 §15.5.7',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.7',
    short: 'No available version matches the Accept headers the client sent',
    answer:
      'A 406 means the server has the resource but cannot supply it in any format, language or encoding that the request\'s Accept headers said were acceptable.',
    description:
      'HTTP 406 Not Acceptable means no version of a resource matches the Accept headers. How content negotiation causes it, and fixing strict APIs and ModSecurity blocks.',
    meaning: [
      'RFC 9110 §15.5.7 defines 406 Not Acceptable as the target resource having no current representation that the user agent would accept, judged by the proactive negotiation headers in the request: `Accept`, `Accept-Encoding` and `Accept-Language`. The server should describe the representations it does have, so the user or client can choose one.',
      'The spec also allows a server to ignore those headers and send its default representation, and most servers do exactly that, which makes a 406 rare on ordinary websites. It turns up mainly in APIs that enforce `Accept: application/json` strictly, and on shared hosting where ModSecurity rules are set to reject suspicious requests with 406 rather than 403.',
    ],
    cache: 'No, not heuristically. Any explicitly cached response that depends on negotiation needs `Vary: Accept` so it is not served to the wrong client.',
    retry: 'Yes, with broader Accept headers, for example by adding `*/*` or one of the media types the response lists.',
    headers: [
      {
        name: 'Accept',
        note: 'The request header that usually triggers it. `Accept: application/xml` sent to a JSON-only API is the textbook case.',
      },
      {
        name: 'Vary',
        note: 'Tells caches which request headers shaped the response, so a negotiated variant is never handed to a client that asked for something else.',
      },
    ],
    visitor: [
      'A 406 on a normal website, often when a form is submitted, usually means a security filter on the host disliked the submission. Rephrase text that looks like code or SQL and try again, then tell the site owner.',
    ],
    owner: [
      'In an API, accept `*/*` and a missing `Accept` header as "anything", and fall back to your default type. Keep 406 for clients that explicitly ask only for a format you cannot produce.',
      'On shared hosting, search the ModSecurity audit log at the request\'s timestamp for the rule ID that fired, then ask the host to disable that rule for the affected path.',
      'In Express, `res.format({ json: ..., html: ... })` sends 406 automatically when nothing in `Accept` matches a listed type, unless you supply a `default` handler.',
    ],
    example: `HTTP/1.1 406 Not Acceptable
Date: Thu, 10 Dec 2026 11:18:26 GMT
Content-Type: application/json
Vary: Accept

{"error":"not_acceptable","available":["application/json","text/csv"]}`,
    related: [415, 300, 400],
    compare: [
      '406 vs 415: they mirror each other. A 406 is about the response format the client will accept, a [415](/http-status/415/) about the request body format the server will accept. A client sending XML to a JSON-only endpoint gets 415; a client demanding an XML reply from it gets 406.',
      '[300 Multiple Choices](/http-status/300/) is the reactive alternative: instead of refusing, the server lists the variants it has and lets the client pick.',
    ],
  },
  {
    code: 407,
    name: 'Proxy Authentication Required',
    kind: 'official',
    source: 'RFC 9110 §15.5.8',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.8',
    short: 'A proxy between client and server wants credentials before forwarding the request',
    answer:
      'A 407 means a proxy server sitting between you and the website wants you to authenticate with the proxy itself before it will pass the request on.',
    description:
      'HTTP 407 Proxy Authentication Required comes from a proxy, not the website. How Proxy-Authenticate works and how to fix 407s in curl, npm and on office networks.',
    meaning: [
      'RFC 9110 §15.5.8 describes 407 Proxy Authentication Required as similar to [401](/http-status/401/), except that the client has to authenticate to use a proxy. The proxy must send a `Proxy-Authenticate` header with a challenge, and the client answers by repeating the request with `Proxy-Authorization`.',
      'You meet it almost only on corporate and school networks that force traffic through an explicit proxy such as Squid or Zscaler, often using NTLM or Kerberos. Browsers on a domain-joined machine answer the challenge with the signed-in Windows account; command-line tools and package managers often cannot, which is why `npm install` or `pip install` fails with 407 while the browser works fine.',
    ],
    cache: 'No. It is a challenge about the credentials on one connection, not about the resource.',
    retry: 'Yes, with valid `Proxy-Authorization` credentials, which most clients add automatically once the proxy is configured.',
    headers: [
      {
        name: 'Proxy-Authenticate',
        note: 'Required. Names the scheme the proxy accepts, for example `Basic realm="corp-proxy"`, or `Negotiate` for Kerberos.',
      },
      {
        name: 'Proxy-Authorization',
        note: 'The client\'s answer. Unlike `Authorization`, it is consumed by the proxy and not forwarded to the website.',
      },
    ],
    visitor: [
      'Enter your network or Windows account details when the browser asks for proxy credentials.',
      'If every site fails with 407 on a personal laptop, check the system proxy settings. A proxy left configured from a work or school network will keep challenging you at home.',
    ],
    owner: [
      'Give command-line tools the proxy explicitly. `HTTPS_PROXY=http://user:pass@proxy.corp.example:8080` works for curl, pip and many others, and npm reads `npm config set https-proxy`. Percent-encode special characters in the password, since an `@` or `:` inside it breaks the URL; the [URL encoder](/tools/url-encoder-decoder/) produces the safe form.',
      'For NTLM or Kerberos proxies that a tool cannot speak, a local helper such as Cntlm or px can authenticate on its behalf.',
      'In Squid, 407s despite valid credentials usually mean the `auth_param` helper is failing; the cache log shows its errors.',
    ],
    example: `HTTP/1.1 407 Proxy Authentication Required
Date: Mon, 30 Nov 2026 01:04:59 GMT
Proxy-Authenticate: Basic realm="corp-proxy"
Content-Type: text/html

<html><body><p>Sign in to the corporate proxy to continue.</p></body></html>`,
    related: [401, 511, 403],
    compare: [
      '407 vs 401: the same mechanism at a different hop. A 401 comes from the site you asked for and uses `WWW-Authenticate`; a 407 comes from the proxy in the middle and uses `Proxy-Authenticate`. [511](/http-status/511/) is the captive-portal cousin, where the network wants a login through a web page rather than an HTTP challenge.',
    ],
    tools: ['url-encoder-decoder', 'base64-encoder-decoder', 'what-is-my-ip'],
  },
  {
    code: 408,
    name: 'Request Timeout',
    kind: 'official',
    source: 'RFC 9110 §15.5.9',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.9',
    short: 'The server stopped waiting for the client to finish sending its request',
    answer:
      'A 408 means the server waited too long for your browser or app to finish sending the request and closed the exchange rather than wait any longer.',
    description:
      'HTTP 408 Request Timeout means the server gave up waiting for the request itself. Why idle sockets and stalled uploads trigger it, plus nginx and Node limits.',
    meaning: [
      'RFC 9110 §15.5.9 defines 408 Request Timeout as the server not receiving a complete request message within the time it was prepared to wait. The client may repeat the request, on a new connection if the old one is no longer usable, as happens in HTTP/1.1 once the boundary between requests is lost.',
      'That makes it unusual among timeouts: the slow party is the client, not the server. It fires when headers trickle in too slowly, when an upload stalls part way, or when a browser opens a connection speculatively and never sends anything on it. Apache access logs are full of 408 entries with an empty request line for that last reason; browsers preconnect to sites they expect you to visit, and the server eventually closes the unused sockets.',
      'Servers may also send an unsolicited 408 on an idle keep-alive connection just before closing it. Clients that reuse connections are expected to resend on a fresh one, so visitors rarely see the page at all.',
    ],
    cache: 'No. It describes the timing of one connection, not anything about the resource.',
    retry: 'Yes. RFC 9110 explicitly allows the client to repeat the request, opening a new connection if needed.',
    headers: [
      {
        name: 'Connection',
        note: 'Usually `close`, because a server sending 408 has decided to shut the connection rather than keep waiting for the rest of the request.',
      },
    ],
    visitor: [
      'Reload the page. A single 408 is almost always a stalled connection, and a fresh request usually goes straight through.',
      'If uploads keep failing with 408, upload bandwidth is the likely bottleneck. Use a wired connection, pause cloud backups or other uploads, or compress the file first.',
      'On congested hotel, aircraft or mobile networks with heavy packet loss, a VPN adds overhead; try with it switched off.',
    ],
    owner: [
      'In nginx, `client_header_timeout` and `client_body_timeout` (60 seconds each by default) govern 408s. The body timeout applies between two successive reads, not to the whole upload, so a slow but steady transfer survives while a stalled one is cut off. nginx often closes the socket without writing a response, so the 408 may only ever appear in the access log.',
      'In Apache, `mod_reqtimeout` sets the limits through `RequestReadTimeout`, while the core `Timeout` directive (60 seconds by default) covers other waits. Floods of 408 lines with a request of `-` are browser preconnects and can be ignored.',
      'In Node.js, `server.headersTimeout` (60 seconds) and `server.requestTimeout` (300 seconds by default since Node 18) answer slow clients with a 408 and close the connection.',
      'Many 408s from many addresses at once can be a slowloris-style attack holding connections open. Lower the header timeout and cap connections per address with nginx `limit_conn`.',
    ],
    example: `HTTP/1.1 408 Request Timeout
Date: Sat, 05 Dec 2026 19:41:12 GMT
Connection: close
Content-Type: text/html

<html><body><h1>408 Request Timeout</h1><p>The request body stopped arriving after 60 seconds.</p></body></html>`,
    related: [504, 499, 524, 413],
    compare: [
      '408 vs 504: they blame opposite ends. A 408 says the client was too slow to send its request; a [504](/http-status/504/) says a server further upstream was too slow to answer it. If the request reached your application at all, the timeout you are chasing is not a 408.',
      'When the roles flip and the client gives up waiting for nginx, nginx logs [499](/http-status/499/) instead. Cloudflare\'s [524](/http-status/524/) is another variant: its edge giving up on a slow origin.',
    ],
    tools: ['what-is-my-ip', 'dns-lookup', 'image-compressor'],
  },
  {
    code: 409,
    name: 'Conflict',
    kind: 'official',
    source: 'RFC 9110 §15.5.10',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.10',
    short: 'The request clashes with the current state of the resource, such as an edit conflict',
    answer:
      'A 409 means the request could not be completed because it clashes with the current state of the resource, for example two people saving the same record or signing up with an email that is already taken.',
    description:
      'HTTP 409 Conflict means a request clashes with the resource\'s current state. Edit conflicts, duplicate records, and how 409 compares with 412 and 422 in API design.',
    meaning: [
      'RFC 9110 §15.5.10 defines 409 Conflict as a request that could not be completed because of a conflict with the current state of the target resource, in a situation the user might be able to resolve before resubmitting. The server should include enough information for the user to recognise the source of the conflict. The RFC\'s own example is a versioned PUT whose changes clash with an earlier edit made by someone else.',
      'APIs use it for three families of problem. Duplicates: registering an email address that already has an account, or creating an object whose unique name is taken. Version clashes: saving an edit based on version 7 when the record is already at version 8. Invalid transitions: cancelling an order that has shipped, or deleting a folder that still holds files. Kubernetes returns 409 with "the object has been modified" when an update carries a stale `resourceVersion`, and the GitHub API answers 409 when two branches cannot be merged cleanly.',
    ],
    cache: 'No. The conflict depends on state that can change with the next request.',
    retry: 'Not blindly. Fetch the current state, reconcile the change, then send a new request; repeating the same body hits the same conflict.',
    headers: [
      {
        name: 'Content-Type',
        note: 'The body should explain the clash, naming the duplicate field or including the current version so the client can merge its change.',
      },
      {
        name: 'ETag',
        note: 'Not required on the 409 itself, but servers that hand out ETags let careful clients send `If-Match` next time and get a precise 412 before anything is written.',
      },
    ],
    visitor: [
      'Reload to pick up the latest version, then make your change again. Someone else, or you in another tab, probably saved first.',
      'If a sign-up fails with 409, an account with that email or username already exists. Try signing in or resetting the password instead.',
    ],
    owner: [
      'Return what is needed to resolve the conflict: the field at fault, the current version or ETag, and ideally the current representation.',
      'Map database unique-constraint violations to 409 instead of letting them surface as a 500. In PostgreSQL that is SQLSTATE `23505` (unique_violation); in MySQL it is error 1062, duplicate entry.',
      'For edit conflicts, prefer optimistic concurrency with ETags and `If-Match`, so the check happens atomically before the write. Add [428 Precondition Required](/http-status/428/) if you want to refuse unconditional writes altogether.',
      'Be careful with retried creates. A POST that timed out may have succeeded, so the retry meets a 409 caused by the client\'s own first attempt. An idempotency key lets the server return the original result instead.',
    ],
    example: `HTTP/1.1 409 Conflict
Date: Wed, 25 Nov 2026 08:09:33 GMT
Content-Type: application/problem+json

{"type":"https://api.example.com/problems/edit-conflict","title":"Document changed since you loaded it","status":409,"current_version":8,"your_version":7}`,
    related: [412, 422, 428, 400],
    compare: [
      '409 vs 412: both can report a lost update, but [412 Precondition Failed](/http-status/412/) answers a conditional request whose `If-Match` no longer matches, checked before anything is written. A 409 is a broader judgement about state, used when the client sent no precondition or when the clash is about something other than versions, such as a duplicate username.',
      '409 vs 422: a [422](/http-status/422/) says the data is invalid in itself, like an email field that holds no email address; a 409 says the data is fine but collides with something that already exists. The same sign-up form can produce either one.',
    ],
    tools: ['json-formatter', 'uuid-generator', 'jwt-decoder'],
  },
  {
    code: 410,
    name: 'Gone',
    kind: 'official',
    source: 'RFC 9110 §15.5.11',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.11',
    short: 'The resource was removed on purpose and is not coming back',
    answer:
      'A 410 means the page or resource used to exist but has been removed deliberately and permanently, and the server would like links to it taken down.',
    description:
      'HTTP 410 Gone tells browsers and search engines a page was removed for good. When to use 410 over 404 or a redirect, and how to send it from nginx and Apache.',
    meaning: [
      'RFC 9110 §15.5.11 defines 410 Gone as access to the target resource no longer being available at the origin server, in a condition likely to be permanent. If the server does not know whether the condition is permanent, it ought to use [404](/http-status/404/) instead. The code exists mainly to help with web maintenance, by telling recipients that the removal was intentional and that remote links should go.',
      'The RFC\'s own examples are limited-time promotions and pages belonging to people who have left an organisation. Modern uses include discontinued products with no replacement, retracted articles, spam pages injected during a compromise and since cleaned up, and API versions switched off at the end of their deprecation period.',
      'Search engines read 410 as a firmer signal than 404. Google has said both lead to removal from its index and that the difference is small, with 410 sometimes processed a little faster. Neither counts against a site.',
    ],
    cache: 'Yes, heuristically cacheable (RFC 9110 §15.1). That suits a permanent condition, but a mistaken 410 can stick in caches, so test pattern rules before deploying them.',
    retry: 'No. The server has said the removal is permanent, and crawlers eventually stop asking.',
    headers: [
      {
        name: 'Cache-Control',
        note: 'An explicit lifetime. Long values are reasonable for a genuine removal; keep them short while a cleanup is still being checked.',
      },
      {
        name: 'Sunset',
        note: 'Before an endpoint starts answering 410, the `Sunset` header (RFC 8594) on its normal responses announces the date it will be withdrawn.',
      },
    ],
    visitor: [
      'There is nothing to fix: the owner removed the page on purpose. Look for a successor through the site\'s search or home page.',
      'To read the old content, try the Internet Archive\'s Wayback Machine, whose existing snapshots are unaffected by a later 410.',
    ],
    owner: [
      'nginx: `location = /spring-sale-2025/ { return 410; }`, or retire a whole section with `location ^~ /forum/ { return 410; }`.',
      'Apache: `Redirect gone /spring-sale-2025/`, or for a pattern `RedirectMatch gone ^/forum/`. In mod_rewrite, the `[G]` flag does the same.',
      'Express: `app.use("/v1", (req, res) => res.status(410).json({ error: "API v1 was retired on 2026-06-30; use /v2" }))` covers every path under the old version.',
      'If a close replacement exists, a [301](/http-status/301/) to it serves visitors better and passes most of the link value along. Do not redirect everything to the home page; Google treats that as a soft 404 anyway.',
      'After a hack, answer 410 for the thousands of injected spam URLs. They drop out of the index faster than if they redirect or return 200.',
    ],
    example: `HTTP/1.1 410 Gone
Date: Tue, 15 Dec 2026 23:59:01 GMT
Content-Type: text/html; charset=utf-8
Cache-Control: public, max-age=86400

<!doctype html>
<title>Offer ended</title>
<p>The spring 2025 sale has finished and this page has been retired.</p>`,
    related: [404, 301, 451],
    compare: [
      '410 vs 404: a 404 is the default whenever something is missing; a 410 is the deliberate statement that it was removed and will stay removed. When in doubt about permanence, the spec says to fall back to 404.',
      '410 vs 301: when the content lives on elsewhere, redirect to it, and keep 410 for content with no successor. When a page is withdrawn because of a court order or a legal demand, [451](/http-status/451/) states that reason explicitly.',
    ],
    tools: ['url-cleaner', 'url-encoder-decoder', 'dns-lookup'],
  },
  {
    code: 411,
    name: 'Length Required',
    kind: 'official',
    source: 'RFC 9110 §15.5.12',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.12',
    short: 'The server refuses a request body that does not declare its size',
    answer:
      'A 411 means the server will not accept the request because it carries, or might carry, a body without a Content-Length header saying how big that body is.',
    description:
      'HTTP 411 Length Required means the server wants a Content-Length header with the request. Why chunked uploads and empty POSTs trigger it, and how to fix the client.',
    meaning: [
      'RFC 9110 §15.5.12 defines 411 Length Required as the server refusing to accept a request without a defined `Content-Length`. The client may repeat the request once it adds a valid length.',
      'HTTP/1.1 lets a client stream a body of unknown size with `Transfer-Encoding: chunked`, and some servers and proxies refuse to buffer such uploads, demanding the size up front instead. The other common trigger is a POST or PUT with no body at all and no `Content-Length: 0`; Google\'s front ends famously reply 411 with "POST requests require a Content-length header". HTTP/2 and HTTP/3 frame bodies themselves, so this is essentially an HTTP/1.1 problem.',
    ],
    cache: 'No.',
    retry: 'Yes, as soon as the request includes a valid `Content-Length`.',
    headers: [
      {
        name: 'Content-Length',
        note: 'The fix. For an empty body, send `Content-Length: 0` explicitly rather than leaving the header out.',
      },
      {
        name: 'Transfer-Encoding',
        note: '`chunked` is the alternative some servers refuse. It does not exist in HTTP/2 or HTTP/3.',
      },
    ],
    fixHeading: 'Fixing a 411 in your client',
    owner: [
      'In curl, `curl -X POST https://api.example.net/jobs/42/run` sends no body and no length. Add `-d ""` so curl sends `Content-Length: 0`.',
      'When an upload streams from a Node.js stream or a generator, the client cannot know the size and falls back to chunked encoding. Read the file size first and set `Content-Length` yourself, or buffer small payloads.',
      'nginx has accepted chunked request bodies since version 1.3.9, so a 411 in front of a modern nginx usually comes from an older proxy or appliance in the path.',
    ],
    example: `HTTP/1.1 411 Length Required
Date: Mon, 02 Nov 2026 12:30:44 GMT
Content-Type: text/html; charset=UTF-8
Connection: close

<p>POST requests require a Content-Length header.</p>`,
    related: [413, 400, 415],
    compare: [
      '411 vs 413: a 411 objects that the size is unknown, a [413](/http-status/413/) that it is known and too big. A server with an upload limit sometimes demands the length precisely so it can enforce that limit before reading a single body byte.',
    ],
    tools: ['json-formatter', 'base64-file', 'hash-generator'],
  },
  {
    code: 412,
    name: 'Precondition Failed',
    kind: 'official',
    source: 'RFC 9110 §15.5.13',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.13',
    short: 'A condition in If-Match or a similar header was false, so nothing was changed',
    answer:
      'A 412 means the request carried a condition, such as "only save this if the record has not changed since I read it", and the condition turned out false, so the server did nothing.',
    description:
      'HTTP 412 Precondition Failed means an If-Match or If-Unmodified-Since condition was false. How it prevents lost updates, and how clients should handle it with ETags.',
    meaning: [
      'RFC 9110 §15.5.13 defines 412 Precondition Failed as one or more conditions in the request header fields evaluating to false when tested on the server. It lets a client make a change that applies only if the resource is still in the state the client expects, which prevents the lost-update problem where two editors overwrite each other.',
      'The conditions come from `If-Match`, `If-Unmodified-Since` and `If-None-Match`. For GET and HEAD, a failed `If-None-Match` yields [304](/http-status/304/) instead, because there the condition is about caching; for PUT, POST and DELETE, a failed condition yields 412. `If-None-Match: *` on a PUT means "create only if nothing is there yet", and a 412 then says the resource already exists. Amazon S3 uses exactly that for conditional writes, failing a `PutObject` with 412 when the key is taken.',
    ],
    cache: 'No.',
    retry: 'Not as it stands. Fetch the current representation and its new `ETag`, reapply the change, then send it with the new validator.',
    headers: [
      {
        name: 'If-Match',
        note: 'The usual precondition for safe updates: `If-Match: "v41"` makes the write succeed only while the current ETag is still `"v41"`.',
      },
      {
        name: 'If-Unmodified-Since',
        note: 'The date-based equivalent. Its one-second resolution can miss two edits made within the same second, so ETags are safer.',
      },
      {
        name: 'If-None-Match',
        note: 'With `*`, guards a create; with specific tags on an unsafe method, fails the request when the resource still matches one of them.',
      },
    ],
    fixHeading: 'Handling a 412',
    owner: [
      'On the client, treat 412 as an edit conflict: show what changed, or merge automatically when the two edits touch different fields.',
      'On the server, evaluate preconditions before doing any work, in the order RFC 9110 §13.2.2 lays down, and use strong comparison for `If-Match`.',
      'Weak ETags (`W/"..."`) never satisfy `If-Match`, so a server that emits only weak validators turns every conditional update into a 412.',
    ],
    example: `HTTP/1.1 412 Precondition Failed
Date: Thu, 03 Dec 2026 15:52:07 GMT
Content-Type: application/json

{"error":"precondition_failed","message":"Record changed since version v41; reload and retry","current_etag":"\\"v42\\""}`,
    related: [409, 428, 304],
    compare: [
      '412 vs 409: a 412 is the precise, machine-checkable form of an edit conflict, triggered by a condition the client chose to send. A [409](/http-status/409/) covers clashes the client did not guard against. Servers that insist on conditions answer [428](/http-status/428/) to any write that arrives without one.',
    ],
    tools: ['hash-generator', 'json-formatter', 'unix-timestamp-converter'],
  },
  {
    code: 413,
    name: 'Content Too Large',
    kind: 'official',
    source: 'RFC 9110 §15.5.14',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.14',
    aka: ['Payload Too Large', 'Request Entity Too Large'],
    short: 'The request body is bigger than the server is willing to accept',
    answer:
      'A 413 means the file or data you sent is larger than the server allows, so it refused the upload instead of processing it.',
    title: '413 Request Entity Too Large: How to Fix It',
    description:
      'HTTP 413 Content Too Large, which nginx calls Request Entity Too Large, means an upload exceeded a limit. Fixes for nginx, Apache, PHP, Express and Cloudflare.',
    meaning: [
      'RFC 9110 §15.5.14 defines 413 Content Too Large as the server refusing a request because its content is larger than the server is willing or able to process. The server may terminate the request or close the connection, and if the condition is temporary it should send `Retry-After`. The name has changed twice: Request Entity Too Large in RFC 2616, Payload Too Large in RFC 7231, and Content Too Large now, although nginx\'s built-in error page still uses the oldest wording.',
      'Every layer in front of an application has its own limit, and the smallest one wins. A 20 MB video can pass the browser and then be refused by Cloudflare, an nginx reverse proxy or the application framework, each producing a 413 that looks slightly different. Working out which layer answered is most of the job.',
    ],
    cache: 'No.',
    retry: 'Only with a smaller body, or after the delay in `Retry-After` if the server said the limit was temporary.',
    headers: [
      {
        name: 'Retry-After',
        note: 'Sent when the limit is temporary, for example while storage is being freed, telling the client when it may try again.',
      },
      {
        name: 'Connection',
        note: 'Often `close`. The rest of the oversized body is still in flight and the server has no intention of reading it.',
      },
      {
        name: 'Expect',
        note: 'A client that sends `Expect: 100-continue` learns about the limit from the headers alone, before transmitting any of the body.',
      },
    ],
    visitor: [
      'Make the file smaller. Compress photos with the [image compressor](/tools/image-compressor/), export video at a lower bitrate, or split a large PDF before uploading it.',
      'Check the site\'s stated upload limit. If your file is under it and still fails, the server is configured more strictly than advertised and only the owner can change that.',
    ],
    owner: [
      'nginx: `client_max_body_size` defaults to `1m`, one megabyte. Set it in the `http`, `server` or `location` block that handles uploads, for example `client_max_body_size 50m;`, and reload. A "413 Request Entity Too Large" page signed nginx means this is the limit you hit.',
      'Apache: `LimitRequestBody` caps the body. Since Apache 2.4.54 the default is 1 GiB; earlier versions had no limit unless you set one.',
      'PHP: raise both `upload_max_filesize` (default 2M) and `post_max_size` (default 8M), keeping the second larger than the first. PHP does not send a 413 when these are exceeded, it silently discards the upload, so a 413 points at the web server in front of it.',
      'Express: `express.json()` and `express.urlencoded()` default to a 100 KB limit and reply 413 with the error type `entity.too.large`. Raise it per route, as in `express.json({ limit: "5mb" })`, rather than globally.',
      'Cloudflare caps proxied request bodies by plan: 100 MB on Free and Pro, 200 MB on Business, and 500 MB by default on Enterprise. Larger uploads need to bypass the proxy, for example by sending them straight to object storage with a pre-signed URL.',
    ],
    example: `HTTP/1.1 413 Request Entity Too Large
Server: nginx
Date: Fri, 11 Dec 2026 06:14:53 GMT
Content-Type: text/html
Connection: close

<html>
<head><title>413 Request Entity Too Large</title></head>
<body>
<center><h1>413 Request Entity Too Large</h1></center>
<hr><center>nginx</center>
</body>
</html>`,
    related: [431, 414, 411, 507],
    compare: [
      '413 vs 431 vs 414: three size limits on three parts of a request. A 413 is about the body, a [431](/http-status/431/) about the header fields (cookies, usually) and a [414](/http-status/414/) about the URL. Raising one setting never fixes the others.',
      '413 vs 507: [507 Insufficient Storage](/http-status/507/) means the server would accept that size in principle but has run out of room to store it.',
    ],
    tools: ['image-compressor', 'image-resizer', 'split-pdf'],
  },
  {
    code: 414,
    name: 'URI Too Long',
    kind: 'official',
    source: 'RFC 9110 §15.5.15',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.15',
    aka: ['Request-URI Too Long', 'Request-URI Too Large'],
    short: 'The URL, usually its query string, is longer than the server will accept',
    answer:
      'A 414 means the address you requested is longer than the server is willing to read, usually because of an enormous query string.',
    description:
      'HTTP 414 URI Too Long means the URL exceeds the server\'s limit. Why redirect loops and long query strings cause it, real length limits, and server settings.',
    meaning: [
      'RFC 9110 §15.5.15 defines 414 URI Too Long as the server refusing a request because the target URI is longer than it is willing to interpret. The spec names the usual culprits: a form that should have used POST turned into a GET with a huge query string, a redirect loop that keeps adding to the URI, and an attack probing for buffer overflows.',
      'RFC 9110 §4.1 recommends supporting URIs of at least 8,000 octets, and real limits sit close to that. nginx returns 414 when the request line exceeds one `large_client_header_buffers` buffer (8 KB by default), and Apache\'s `LimitRequestLine` defaults to 8,190 bytes.',
    ],
    cache: 'Yes, heuristically cacheable (RFC 9110 §15.1); the same over-long URL will always fail the same way.',
    retry: 'Not with the same URL. Shorten it, or send the data in a POST body.',
    headers: [
      {
        name: 'Location',
        note: 'If the 414 arrives at the end of a redirect chain, the `Location` headers along that chain usually show one parameter being appended again and again.',
      },
    ],
    visitor: [
      'Clear the site\'s cookies and start again from its home page. A 414 straight after signing in is often a redirect loop that keeps appending a return-address parameter.',
      'Strip tracking parameters from a pasted link before opening it; the [URL cleaner](/tools/url-cleaner/) removes them in one step.',
    ],
    owner: [
      'Move large inputs such as filters, ID lists and search payloads out of the query string and into a POST body. GraphQL clients that hit 414 with GET queries should fall back to POST.',
      'Raise limits only when the long URLs are legitimate: `large_client_header_buffers 4 16k;` in nginx, or `LimitRequestLine 16380` in Apache.',
      'Hunt for re-encoding loops. A login redirect that percent-encodes the current URL into a parameter grows on every pass, because each `%` becomes `%25`, and the [URL encoder](/tools/url-encoder-decoder/) makes the doubling easy to see.',
    ],
    example: `HTTP/1.1 414 URI Too Long
Date: Sun, 22 Nov 2026 17:26:38 GMT
Content-Type: text/plain; charset=utf-8
Connection: close

Request line exceeded 8190 bytes.`,
    related: [431, 413, 400],
    compare: [
      '414 vs 431: both are size limits on the part of the request that arrives before the body. A 414 concerns the request line itself; a [431](/http-status/431/) concerns header fields. nginx reports an over-long header as a 400 page reading "Request Header Or Cookie Too Large" rather than a 431, which can make the two easy to confuse in logs. The body has a separate limit again, reported as 413.',
    ],
    tools: ['url-cleaner', 'url-encoder-decoder', 'json-formatter'],
  },
  {
    code: 415,
    name: 'Unsupported Media Type',
    kind: 'official',
    source: 'RFC 9110 §15.5.16',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.16',
    short: 'The request body\'s Content-Type or encoding is not one this endpoint accepts',
    answer:
      'A 415 means the server refused the request because the body is in a format it does not accept, usually because the Content-Type header is missing or wrong.',
    description:
      'HTTP 415 Unsupported Media Type means the server rejects the body\'s format. Fix a missing or wrong Content-Type in fetch, curl, Express, Spring and file uploads.',
    meaning: [
      'Under RFC 9110 §15.5.16, a 415 Unsupported Media Type answer means the origin server will not service the request since the content arrives in a format that this method, on this resource, does not support. The problem can lie in the `Content-Type` header, in the `Content-Encoding`, or in the data itself once inspected. The response should say what would have worked: `Accept-Encoding` for an unsupported compression, `Accept` for an unsupported media type.',
      'Most 415s are a header problem rather than a data problem. `fetch()` given a JSON string as its body sends `Content-Type: text/plain;charset=UTF-8` unless you set the header yourself, and curl\'s `-d` flag sends `application/x-www-form-urlencoded`. An endpoint that parses only `application/json` then refuses a perfectly good JSON document.',
      'Frameworks differ in strictness. Spring and ASP.NET Core return 415 automatically when a controller declares that it consumes JSON and the header says otherwise. Express does not: `express.json()` skips bodies whose type does not match, leaving `req.body` empty or undefined and producing a confusing error further down instead.',
    ],
    cache: 'No.',
    retry: 'Yes, after correcting `Content-Type` or converting the body to a format listed in the response\'s `Accept` header.',
    headers: [
      {
        name: 'Content-Type',
        note: 'The request header the server judges. JSON APIs expect `application/json`; an HTML form upload uses `multipart/form-data` with a boundary that the browser fills in.',
      },
      {
        name: 'Accept',
        note: 'In a 415 response, lists the media types the endpoint would have accepted.',
      },
      {
        name: 'Accept-Encoding',
        note: 'In a 415 response, names the content codings the server can decode when the problem was a compressed body, such as a gzip upload it cannot unpack.',
      },
      {
        name: 'Accept-Patch',
        note: 'For PATCH endpoints, RFC 5789 recommends listing the supported patch formats, for example `application/merge-patch+json`.',
      },
    ],
    visitor: [
      'Uploading a format the site does not support, such as an iPhone HEIC photo where only JPEG and PNG are allowed, can produce a 415. Convert it with the [image converter](/tools/image-converter/) and upload again.',
      'Make sure the file really is what its extension claims. A PNG renamed to `.jpg` is caught by servers that inspect the bytes rather than the name.',
    ],
    owner: [
      'Set the header explicitly in `fetch`: `headers: { "Content-Type": "application/json" }` alongside `body: JSON.stringify(data)`. In curl, add `-H "Content-Type: application/json"`, or use `--json` (curl 7.82 and later), which sets both `Content-Type` and `Accept`.',
      'Never set `Content-Type` by hand for a `FormData` body. The browser has to add the multipart boundary itself, and a hand-written `multipart/form-data` without one breaks parsing on the server.',
      'Accept sensible variants: `application/json; charset=utf-8` is still JSON, and some APIs also need `application/vnd.api+json` or `application/merge-patch+json`.',
      'In Express, return an explicit 415 when `req.is("application/json")` is false, instead of letting an empty body fail validation later with a misleading message.',
    ],
    example: `HTTP/1.1 415 Unsupported Media Type
Date: Mon, 07 Dec 2026 13:03:19 GMT
Accept: application/json, application/merge-patch+json
Content-Type: application/problem+json

{"title":"Unsupported Media Type","status":415,"detail":"Expected application/json but received text/plain;charset=UTF-8"}`,
    related: [406, 400, 422],
    compare: [
      '415 vs 406: mirror images. A 415 rejects the format of what the client sent; a [406](/http-status/406/) refuses because the server cannot produce any format the client said it would take back.',
      '415 vs 400: when the type label is right but the JSON inside is broken, the answer is a plain 400. When the JSON is valid but its values fail validation, many APIs prefer [422](/http-status/422/).',
    ],
    tools: ['json-formatter', 'image-converter', 'base64-file'],
  },
];

export const HTTP_STATUSES: HttpStatus[] = [...ENTRIES].sort((a, b) => a.code - b.code);

export const STATUS_BY_CODE = new Map(HTTP_STATUSES.map((s) => [s.code, s]));
