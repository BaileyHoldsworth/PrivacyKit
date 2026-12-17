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

export const HTTP_STATUS_UPDATED = '2026-12-18';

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
  {
    code: 416,
    name: 'Range Not Satisfiable',
    kind: 'official',
    source: 'RFC 9110 §15.5.17',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.17',
    aka: ['Requested Range Not Satisfiable'],
    short: 'The requested byte range lies outside the file, or the ranges were rejected',
    answer:
      'A 416 means the client asked for a part of a file that does not exist, such as bytes beyond its end, so the server could not send that range.',
    description:
      'HTTP 416 Range Not Satisfiable means a requested byte range falls outside the file. Why resumed downloads and changed files trigger it, and the Content-Range fix.',
    meaning: [
      'RFC 9110 §15.5.17 defines 416 Range Not Satisfiable as none of the ranges in the request\'s `Range` header overlapping the current extent of the representation, or the set of ranges being rejected as invalid or as an excessive number of small or overlapping pieces. For bytes, "no overlap" means every requested range starts at or beyond the current length.',
      'The classic trigger is a resumed download: a download manager asks for `Range: bytes=1048576-` on a file that is already complete locally, or that the server has since replaced with a shorter version. Video players can hit it too, when seeking past the end of a file whose length changed while it was being watched.',
    ],
    cache: 'No, although a cache holding the complete file can answer a valid range itself.',
    retry: 'Yes, after dropping the `Range` header or recalculating the range from the length given in `Content-Range`.',
    headers: [
      {
        name: 'Content-Range',
        note: 'Should carry the current length as `bytes */47022`, which tells the client how big the file really is.',
      },
      {
        name: 'Range',
        note: 'The request header at fault, for example `bytes=50000-` against a 47,022-byte file.',
      },
    ],
    visitor: [
      'If a download refuses to resume, delete the partial file and start the download again from scratch.',
    ],
    owner: [
      'Send `Content-Range: bytes */<length>` with every 416 so clients can correct themselves; nginx and Apache already do this for static files.',
      'If files change in place, give them versioned URLs or strong ETags, and have clients send `If-Range`, so a changed file comes back whole as a 200 instead of as a mismatched slice.',
      'Ignoring `Range` and answering 200 with the complete body is always legal, and it is the simplest fallback for dynamically generated content.',
    ],
    example: `HTTP/1.1 416 Range Not Satisfiable
Date: Tue, 24 Nov 2026 03:38:50 GMT
Content-Range: bytes */47022
Content-Type: text/plain

Requested range starts beyond the end of the 47022-byte file.`,
    related: [206, 200, 412],
    compare: [
      '416 vs 206: [206 Partial Content](/http-status/206/) is the success case, a range the server could satisfy, and 416 the failure. A server may also skip ranges entirely and answer [200](/http-status/200/) with the whole file, which every range-aware client has to handle.',
    ],
    tools: ['hash-generator', 'base64-file', 'url-encoder-decoder'],
  },
  {
    code: 417,
    name: 'Expectation Failed',
    kind: 'official',
    source: 'RFC 9110 §15.5.18',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.18',
    short: 'A server in the chain could not meet the Expect header, usually 100-continue',
    answer:
      'A 417 means the request included an Expect header, almost always `Expect: 100-continue`, and a server or proxy along the way could not honour it.',
    description:
      'HTTP 417 Expectation Failed means a server could not honour the Expect header. Why Expect: 100-continue trips older proxies, and how to fix curl and .NET clients.',
    meaning: [
      'RFC 9110 §15.5.18 defines 417 Expectation Failed as the expectation in the request\'s `Expect` header not being met by at least one of the inbound servers. HTTP defines a single expectation, `100-continue`, which asks the server to approve the headers before the client sends a large body.',
      'Any other value in `Expect` may be answered with 417, and so may `100-continue` itself when an old HTTP/1.0 proxy in the path does not understand it. That was a familiar failure for .NET Framework clients, which added `Expect: 100-continue` to POST requests by default, sitting behind older Squid proxies.',
    ],
    cache: 'No.',
    retry: 'Yes, without the `Expect` header; the client then sends the body straight away.',
    headers: [
      {
        name: 'Expect',
        note: 'The request header being refused. `100-continue` is the only standard value; anything else is likely to fail.',
      },
    ],
    fixHeading: 'Fixing a 417',
    owner: [
      'In curl, pass `-H "Expect:"` (an empty value) to stop it adding the header to large uploads.',
      'In .NET Framework, set `ServicePointManager.Expect100Continue = false`; in modern .NET, set `ExpectContinue = false` on the request\'s headers.',
      'On your own server or proxy, accept `100-continue` and either answer 100 or go straight to the final status. Refusing it with 417 breaks clients for no gain.',
    ],
    example: `HTTP/1.1 417 Expectation Failed
Date: Wed, 18 Nov 2026 09:12:30 GMT
Content-Type: text/plain
Connection: close

Unsupported expectation: 100-continue`,
    related: [100, 400, 411],
    compare: [
      '417 vs 100: [100 Continue](/http-status/100/) is the answer a client hopes for when it sends `Expect: 100-continue`, and 417 is the refusal. A server that does not care about the expectation can skip both and reply with the final status.',
    ],
  },
  {
    code: 418,
    name: "I'm a Teapot",
    kind: 'reserved',
    source: 'RFC 9110 §15.5.19, from RFC 2324 §2.3.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.19',
    short: "An April Fools' joke from RFC 2324, now reserved so it can never be reassigned",
    answer:
      "A 418 means \"I'm a teapot\": a joke status from a 1998 April Fools' RFC about coffee pots, which HTTP now formally reserves so that no real meaning can ever be given to it.",
    title: "418 I'm a Teapot: The Joke HTTP Status Code",
    description:
      "HTTP 418 I'm a teapot began as a 1998 April Fools' joke and is now reserved by RFC 9110. Where it came from, the Save 418 campaign, and whether you should send it.",
    meaning: [
      '418 comes from RFC 2324, the Hyper Text Coffee Pot Control Protocol, published by Larry Masinter on 1 April 1998 as a parody of the way HTTP was being stretched to control everything. Its section 2.3.2 says any attempt to brew coffee with a teapot should result in the error "418 I\'m a teapot", and that the body may be short and stout. RFC 7168 extended the protocol to tea in 2014, also on 1 April.',
      'It was never registered as a real status, but so much software shipped it as an Easter egg that the number became impossible to reuse. RFC 9110 §15.5.19 therefore lists 418 as (Unused) and reserved in the IANA registry: it cannot be assigned to anything else for now, it could be reclaimed one day if the 4xx range ever ran out, and implementations are asked not to squat on it for their own purposes.',
      'The reservation followed a 2017 attempt by Mark Nottingham, then chair of the IETF HTTP working group, to have 418 removed from Node.js, Go and ASP.NET on the grounds that a joke should not occupy a real code. The backlash, under the banner "Save 418", kept it in Node and Go. Python added `HTTPStatus.IM_A_TEAPOT` in version 3.9, Go has `http.StatusTeapot`, and Spring has `HttpStatus.I_AM_A_TEAPOT`.',
    ],
    cache: 'No. It is not heuristically cacheable, and it has no defined semantics for a cache to rely on.',
    retry: 'Retrying changes nothing. If a real site sends it, the server has decided to refuse you, often because it believes you are a bot.',
    headers: [],
    visitor: [
      'On Google, `google.com/teapot` answers 418 on purpose as an Easter egg; nothing is broken.',
      'If an ordinary site answers 418, it has probably classified your request as automated. Slow down, switch off unusual extensions or a VPN, and try again; if it persists, contact the site.',
    ],
    fixHeading: 'Should you ever send a 418?',
    owner: [
      'Not in production. Clients do not know what to do with it, monitoring files it as a generic 4xx, and RFC 9110 asks implementations not to use it for non-standard purposes. Pick the real code that describes the refusal: 403 for a blocked client, [429](/http-status/429/) for too many requests, 400 for a malformed one.',
      "As an Easter egg on a hidden path or an April Fools' route it is harmless, and most frameworks already ship a constant for it.",
      'If your logs show 418s you never wrote, look at middleware and firewall rules. Some bot-mitigation setups use 418 as a deliberately recognisable refusal code.',
    ],
    example: `HTTP/1.1 418 I'm a teapot
Date: Wed, 01 Apr 2026 08:00:00 GMT
Content-Type: text/plain; charset=utf-8

I am a teapot and cannot brew coffee. Short and stout, as RFC 2324 permits.`,
    related: [501, 404, 403, 429],
    compare: [
      '418 vs 501: the joke version of a real distinction. In HTCPCP, a teapot refusing to brew coffee is a device saying it cannot do what was asked. In real HTTP, a server that does not support a method at all says [501 Not Implemented](/http-status/501/), and a resource that does not accept one says 405.',
      '418 vs 404: a few sites send 418 where a 404 belongs, to make hidden paths look playful. People enjoy it, but crawlers and monitoring see an error that is neither "missing" nor "forbidden" and have to guess.',
    ],
    tools: ['random-number-generator', 'what-is-my-ip', 'url-encoder-decoder'],
  },
  {
    code: 421,
    name: 'Misdirected Request',
    kind: 'official',
    source: 'RFC 9110 §15.5.20',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.20',
    short: 'This connection cannot serve that hostname; retry on a fresh connection',
    answer:
      'A 421 means the request reached, over an existing connection, a server that cannot answer for that hostname, so the client should retry on a new connection.',
    description:
      'HTTP 421 Misdirected Request means a connection was reused for a hostname it cannot serve. HTTP/2 connection coalescing, SNI mismatches and reverse proxy fixes.',
    meaning: [
      'RFC 9110 §15.5.20 defines 421 Misdirected Request as a request directed at a server that is unable or unwilling to produce an authoritative response for the target URI, either because the URI does not match an origin the server is configured for or because it does not match the connection it arrived on. A client may retry on a different connection, even for a non-idempotent method.',
      'It exists because of HTTP/2 connection coalescing. When one certificate covers several hostnames and they resolve to the same address, browsers reuse a single connection for all of them. If the server behind it handles those names differently, for example with different TLS settings, it answers 421 to push the browser onto a dedicated connection. Apache httpd also uses 421 when a request\'s `Host` does not match the SNI name the TLS connection was opened with, which can break reverse proxies that do not pass SNI to the backend.',
    ],
    cache: 'No.',
    retry: 'Yes, on a different connection, whatever the method; RFC 9110 explicitly allows it.',
    headers: [
      {
        name: 'Host',
        note: 'Compared with the TLS SNI name of the connection. A mismatch is the usual reason a server refuses.',
      },
    ],
    visitor: [
      'Reload the page. Browsers normally retry a 421 on a new connection by themselves, so seeing the error at all points to a server misconfiguration; report it if it persists.',
    ],
    owner: [
      'Avoid one certificate covering hostnames that the same address cannot fully serve. A wildcard certificate across differently configured virtual hosts invites coalescing and therefore 421s.',
      'When nginx proxies to an HTTPS backend, `proxy_ssl_server_name on;` makes it send the right SNI name; without it, backends that compare SNI with `Host` can answer 421.',
      'Servers can state exactly which origins a connection serves with the HTTP/2 `ORIGIN` frame (RFC 8336).',
    ],
    example: `HTTP/2 421
date: Thu, 19 Nov 2026 21:07:44 GMT
content-type: text/html; charset=iso-8859-1

<h1>Misdirected Request</h1><p>The client needs a new connection for this request as the requested host name does not match the Server Name Indication (SNI) in use for this connection.</p>`,
    related: [400, 525, 502],
    compare: [
      '421 vs 400: both reject the request, but a 421 says the request itself was fine and merely went down the wrong connection, so resending it elsewhere will work. A TLS failure between Cloudflare and an origin shows up as [525](/http-status/525/) instead, before any request is exchanged.',
    ],
    tools: ['dns-lookup', 'whois-lookup', 'what-is-my-ip'],
  },
  {
    code: 422,
    name: 'Unprocessable Content',
    kind: 'official',
    source: 'RFC 9110 §15.5.21',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.21',
    aka: ['Unprocessable Entity'],
    short: 'The body is well formed but its contents fail validation or cannot be processed',
    answer:
      'A 422 means the server understood the format of what you sent and could parse it, but the data inside did not make sense, such as a missing required field or a date in the past.',
    title: '422 Unprocessable Entity: Meaning, Causes and Fixes',
    description:
      'HTTP 422 Unprocessable Content, long called Unprocessable Entity, means valid syntax but invalid data. How Rails, Laravel and FastAPI use it, and 422 vs 400.',
    meaning: [
      'RFC 9110 §15.5.21 defines 422 Unprocessable Content as the server understanding the content type of the request (so 415 would be wrong) and finding its syntax correct, yet being unable to process the instructions it contains. The RFC\'s example is an XML body that is well formed but semantically wrong. WebDAV introduced the code in RFC 4918 as 422 Unprocessable Entity; RFC 9110 moved it into core HTTP in 2022 and renamed it, matching the renaming of 413.',
      'It has become the standard validation-failure code in several large ecosystems. Ruby on Rails renders `status: :unprocessable_entity` (spelled `:unprocessable_content` in newer Rack versions) when a model fails validation. Laravel answers 422 with an `errors` object keyed by field when a form request fails. FastAPI returns 422 automatically when a request does not match its Pydantic model, and the GitHub REST API sends 422 with "Validation Failed" and a list of the problems.',
      'Hotwire Turbo made the code mandatory in Rails forms: Turbo ignores a 200 response to a form submission that does not redirect, so a re-rendered form with errors must come back as 422 to appear on screen at all.',
    ],
    cache: 'No.',
    retry: 'Not unchanged. Correct the fields named in the response body and submit again.',
    headers: [
      {
        name: 'Content-Type',
        note: 'Ideally `application/problem+json` carrying a list of field errors, so a client can show each message beside the right input.',
      },
    ],
    visitor: [
      'Check the form again for a highlighted field: a required box left empty, a date typed in the wrong format, or a value outside the allowed range.',
      'If a form fails with 422 and shows no message, reload the page before submitting again. In Rails apps, a page left open too long fails the CSRF check, which Rails reports as 422.',
    ],
    owner: [
      'Return every validation error at once, keyed by field, rather than stopping at the first, so users can fix a form in one pass.',
      'Keep the line between 400 and 422 consistent across your API: 400 for bodies that cannot be parsed, 422 for parsed bodies that break the rules. Document the split you choose, because some well-known APIs use 400 for both.',
      'In Rails, a CSRF failure raises `ActionController::InvalidAuthenticityToken` and answers 422 by default. Check session cookies and cached form pages before blaming validation.',
      'With Turbo, render failed forms with `status: :unprocessable_entity` so the errors actually display instead of the response being silently dropped.',
      'In FastAPI, override the `RequestValidationError` handler if your clients expect 400 for invalid input.',
    ],
    example: `HTTP/1.1 422 Unprocessable Content
Date: Fri, 20 Nov 2026 02:55:17 GMT
Content-Type: application/problem+json

{"title":"Validation failed","status":422,"errors":[{"field":"start_date","message":"must be on or after 2026-11-20"},{"field":"email","message":"is not a valid address"}]}`,
    related: [400, 409, 415],
    compare: [
      '422 vs 400: a 400 means the server could not make sense of the request at all, such as broken JSON or bad framing; a 422 means it parsed the request and rejected what it said. Many APIs use 400 for both, which is legal, but 422 gives clients one extra bit of information about where the fault lies.',
      '422 vs 409: when data is valid on its own but collides with existing state, such as a username that is already taken, [409 Conflict](/http-status/409/) is the better fit. When the server cannot accept the body\'s format at all, the answer is [415](/http-status/415/).',
    ],
    tools: ['json-formatter', 'regex-tester', 'jwt-decoder'],
  },
  {
    code: 423,
    name: 'Locked',
    kind: 'official',
    source: 'RFC 4918 §11.3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc4918#section-11.3',
    short: 'WebDAV: the resource is locked by another client or session',
    answer:
      'A 423 means the file or folder is locked, usually because another user or program holds a WebDAV lock on it, so the change you asked for cannot be made yet.',
    description:
      'HTTP 423 Locked is a WebDAV code for a file locked by another client. Why Nextcloud, SharePoint and mapped network drives return it, and how to clear stale locks.',
    meaning: [
      'RFC 4918 §11.3 defines 423 Locked as the source or destination resource of a method being locked, and asks for a precondition code in the body such as `lock-token-submitted` or `no-conflicting-lock`. Locks are taken with the WebDAV `LOCK` method and released with `UNLOCK`, and each carries a token that the holder must present when changing the resource.',
      'Outside dedicated WebDAV clients, you meet it in file-sync products built on WebDAV. Nextcloud and ownCloud answer 423 when a file is locked during sync or editing, and Office documents opened over WebDAV hold their locks until they are closed. A client that crashes can leave a lock behind until its timeout runs out.',
    ],
    cache: 'No.',
    retry: 'Yes, once the lock is released or expires; retrying immediately usually fails again.',
    headers: [
      {
        name: 'Lock-Token',
        note: 'Returned when a lock is created. The holder sends the token back in an `If` header to modify the locked resource.',
      },
      {
        name: 'Timeout',
        note: 'Sent by the client with `LOCK` to request a duration such as `Second-3600`; abandoned locks expire when it runs out.',
      },
    ],
    visitor: [
      'Close the file in any other app or on any other device that might have it open, wait a few minutes, then try again.',
    ],
    owner: [
      'Find the holder with a `PROPFIND` for the `lockdiscovery` property, then send `UNLOCK` with its token if that client is gone.',
      'In Nextcloud, persistent 423s often come from stale rows in the `oc_file_locks` table. Using Redis for transactional file locking, as Nextcloud recommends, avoids most of them.',
    ],
    example: `HTTP/1.1 423 Locked
Date: Mon, 16 Nov 2026 06:48:21 GMT
Content-Type: application/xml; charset=utf-8

<?xml version="1.0" encoding="utf-8"?>
<d:error xmlns:d="DAV:"><d:lock-token-submitted><d:href>/remote.php/dav/files/mia/Budget-2027.xlsx</d:href></d:lock-token-submitted></d:error>`,
    related: [409, 424, 207],
    compare: [
      '423 vs 409: both refuse a change because of state, but 423 names the cause exactly: a lock. A [409](/http-status/409/) covers other clashes. When one locked file makes a multi-part WebDAV operation fail, the other parts report [424 Failed Dependency](/http-status/424/).',
    ],
    tools: ['hash-generator', 'unix-timestamp-converter', 'url-encoder-decoder'],
  },
  {
    code: 424,
    name: 'Failed Dependency',
    kind: 'official',
    source: 'RFC 4918 §11.4',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc4918#section-11.4',
    short: 'WebDAV: this part failed because another action it depended on failed',
    answer:
      'A 424 means this part of a request was not carried out because another part it depended on failed first; it usually appears inside a WebDAV multi-status reply.',
    description:
      'HTTP 424 Failed Dependency is a WebDAV code for an action skipped because another part of the request failed. How it shows in PROPPATCH and 207 Multi-Status bodies.',
    meaning: [
      'RFC 4918 §11.4 defines 424 Failed Dependency as a method that could not be performed on the resource because the requested action depended on another action, and that action failed. The RFC\'s example is `PROPPATCH`, which is atomic: if one property change fails, every other change in the same request fails with 424 too, so nothing is half applied.',
      'You rarely see it as a top-level status. It shows up inside a [207 Multi-Status](/http-status/207/) XML body, next to the single entry that carries the real error, such as a 403 for an attempt to change a protected property. Some batch APIs outside WebDAV borrow 424 informally, to mark an operation that never ran because a previous step went wrong.',
    ],
    cache: 'No.',
    retry: 'Fix the action that actually failed, which the same response reports, then resend the whole request.',
    headers: [
      {
        name: 'Content-Type',
        note: 'Normally `application/xml`, since the 424 sits inside a multistatus document listing each property\'s own status.',
      },
    ],
    fixHeading: 'Dealing with a 424',
    owner: [
      'Look for the entry in the same response that is not a 424. That one is the root cause, and every 424 next to it is collateral damage.',
      'When designing a batch API, report each operation\'s own status and mark skipped ones clearly, as WebDAV does, rather than failing the whole batch with one generic error.',
    ],
    example: `HTTP/1.1 207 Multi-Status
Date: Tue, 01 Dec 2026 18:30:02 GMT
Content-Type: application/xml; charset=utf-8

<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:">
  <d:response>
    <d:href>/docs/plan.odt</d:href>
    <d:propstat><d:prop><d:getetag/></d:prop><d:status>HTTP/1.1 403 Forbidden</d:status></d:propstat>
    <d:propstat><d:prop><x:owner xmlns:x="urn:example"/></d:prop><d:status>HTTP/1.1 424 Failed Dependency</d:status></d:propstat>
  </d:response>
</d:multistatus>`,
    exampleHeading: 'Example multi-status reply containing a 424',
    related: [207, 423, 409],
    compare: [
      '424 vs 207: the [207](/http-status/207/) is the envelope and 424 one of the results inside it. A 424 never explains itself; it always points at a sibling failure, often a 403 or a [423 Locked](/http-status/423/).',
    ],
    tools: ['json-formatter', 'hash-generator', 'url-encoder-decoder'],
  },
  {
    code: 425,
    name: 'Too Early',
    kind: 'official',
    source: 'RFC 8470 §5.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc8470#section-5.2',
    short: 'The server will not risk acting on a request sent in replayable TLS early data',
    answer:
      'A 425 means the server would not process the request yet because it arrived in TLS 1.3 early data, which an attacker could replay; the client should resend it once the handshake completes.',
    description:
      'HTTP 425 Too Early protects against replayed TLS 1.3 early data (0-RTT) requests. How the Early-Data header works, when to send 425, and the matching nginx settings.',
    meaning: [
      'RFC 8470 §5.2 defines 425 Too Early as the server being unwilling to risk processing a request that might be replayed. TLS 1.3 lets a returning client send its first request inside the handshake, known as 0-RTT or early data, saving a round trip. The price is that early data can be captured and sent again, so a request such as `POST /transfer` must never be acted on twice.',
      'The same RFC defines the `Early-Data: 1` request header so that a CDN or reverse proxy terminating TLS can tell the origin a request came in early. An origin that judges the request unsafe to replay answers 425, and the client retries after the handshake. User agents are expected to retry automatically, so people essentially never see the page.',
    ],
    cache: 'No. RFC 8470 states that a 425 is not cacheable by default.',
    retry: 'Yes, and automatically, but the retry must not itself be sent in early data.',
    headers: [
      {
        name: 'Early-Data',
        note: 'Added by an intermediary with the value `1` when it forwards a request that arrived in TLS early data.',
      },
    ],
    fixHeading: 'Using 425 safely',
    owner: [
      'Enable 0-RTT only if you can classify requests. GET requests without side effects are generally fine to accept early; anything that changes state should get a 425.',
      'In nginx, `ssl_early_data on;` turns 0-RTT on, and `proxy_set_header Early-Data $ssl_early_data;` passes the flag upstream so the application can decide.',
      'Send 425 only when the request really did arrive in early data or carries `Early-Data: 1`. Otherwise the client has no reason to expect a retry to behave any differently.',
    ],
    example: `HTTP/1.1 425 Too Early
Date: Sun, 29 Nov 2026 12:12:12 GMT
Content-Type: text/plain

Resend this payment request after the TLS handshake completes.`,
    related: [503, 408, 400],
    compare: [
      '425 vs 503: both invite a retry, but a 425\'s retry is certain to work as soon as the handshake has finished, while a [503](/http-status/503/) depends on the server recovering. [408](/http-status/408/) also asks for a retry, for a different reason: the request took too long to arrive.',
    ],
    tools: ['what-is-my-ip', 'dns-lookup', 'hash-generator'],
  },
  {
    code: 426,
    name: 'Upgrade Required',
    kind: 'official',
    source: 'RFC 9110 §15.5.22',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.5.22',
    short: 'The server will only handle this request after the client switches protocols',
    answer:
      'A 426 means the server will not handle the request over the current protocol and is telling the client, in the Upgrade header, which protocol to switch to first.',
    description:
      'HTTP 426 Upgrade Required means the server insists on a different protocol, named in the Upgrade header. Common with WebSocket endpoints hit by plain HTTP requests.',
    meaning: [
      'RFC 9110 §15.5.22 defines 426 Upgrade Required as the server refusing to perform the request using the current protocol while being willing to do so after the client upgrades to a different one. The server must send an `Upgrade` header naming the protocol or protocols it requires.',
      'The commonest real case is a WebSocket endpoint receiving an ordinary HTTP request, for example from a health check or from a browser tab pointed at the `https://` form of a `wss://` address. The Node.js `ws` package answers such requests with 426 when it runs its own HTTP server. Some APIs also borrow 426 to tell outdated app versions to update, which stretches the meaning, since the protocol has not changed.',
    ],
    cache: 'No.',
    retry: 'Yes, using the protocol named in `Upgrade`; for WebSockets that means a proper handshake with `Connection: Upgrade` and `Upgrade: websocket`.',
    headers: [
      {
        name: 'Upgrade',
        note: 'Required. Names the protocol the server insists on, such as `websocket`.',
      },
      {
        name: 'Connection',
        note: 'Must also name `Upgrade`; intermediaries strip connection-level fields such as `Upgrade` unless `Connection` lists them.',
      },
    ],
    fixHeading: 'Fixing a 426',
    owner: [
      'For WebSocket endpoints behind nginx, pass the upgrade through: `proxy_http_version 1.1;`, `proxy_set_header Upgrade $http_upgrade;` and `proxy_set_header Connection "upgrade";`. Without them nginx sends a plain HTTP/1.0 request upstream, and the backend answers 426 or 400.',
      'Point health checks at a normal HTTP route rather than the WebSocket path, or treat the 426 there as the expected healthy answer.',
      'If you use 426 to retire old app versions, include a body that tells users where to update; the `Upgrade` header still has to name a protocol.',
    ],
    example: `HTTP/1.1 426 Upgrade Required
Date: Fri, 27 Nov 2026 16:16:41 GMT
Upgrade: websocket
Connection: Upgrade
Content-Type: text/plain

This endpoint only speaks WebSocket.`,
    related: [101, 505, 400],
    compare: [
      '426 vs 101: [101 Switching Protocols](/http-status/101/) is the success that follows a correct upgrade request; 426 is the server demanding one. [505](/http-status/505/) differs again: there the HTTP version itself is unsupported, not the application protocol on top of it.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'dns-lookup'],
  },
  {
    code: 428,
    name: 'Precondition Required',
    kind: 'official',
    source: 'RFC 6585 §3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc6585#section-3',
    short: 'The server requires a conditional request, such as one carrying If-Match',
    answer:
      'A 428 means the server refuses to apply a change unless the request is conditional, typically carrying an If-Match header that proves you edited the latest version.',
    description:
      'HTTP 428 Precondition Required means the server only accepts conditional writes. How it prevents lost updates, and how to resend the change with an ETag in If-Match.',
    meaning: [
      'RFC 6585 §3 defines 428 Precondition Required as the origin server requiring the request to be conditional. Its purpose is the lost-update problem: a client reads a resource, changes it and writes it back while someone else has modified it in the meantime. Requiring a condition lets the server confirm the client is working on the current copy. The response should explain how to resubmit successfully.',
      'It is the enforcement half of optimistic concurrency. [412](/http-status/412/) handles a condition that turned out false, and 428 handles one that is missing. An API that adopts it makes every PUT, PATCH and DELETE carry `If-Match`, so two clients editing the same record cannot silently overwrite each other.',
    ],
    cache: 'No. RFC 6585 §3 forbids caches from storing it.',
    retry: 'Yes: GET the resource, take its `ETag`, and resend the change with `If-Match` set to that value.',
    headers: [
      {
        name: 'If-Match',
        note: 'What the server wants to see on the retry, for example `If-Match: "3f9a1c"`.',
      },
      {
        name: 'ETag',
        note: 'The validator a client must fetch first, normally from a GET or HEAD on the same URL.',
      },
    ],
    fixHeading: 'Responding to a 428',
    owner: [
      'On the client, fetch the resource before writing and keep its `ETag` alongside the data being edited; send it back in `If-Match` when saving.',
      'On the server, explain the fix in the body, as RFC 6585 recommends: name the header you require and where the value comes from.',
      'Introduce 428 carefully on an existing API. Every older client that writes without conditions starts failing at once, so announce it and allow a transition period.',
    ],
    example: `HTTP/1.1 428 Precondition Required
Date: Thu, 26 Nov 2026 04:44:09 GMT
Content-Type: application/json
Cache-Control: no-store

{"error":"precondition_required","message":"Send If-Match with the ETag from GET /v3/profiles/7781 to update this profile"}`,
    related: [412, 409, 304],
    compare: [
      '428 vs 412: a 428 means you sent no condition, a [412](/http-status/412/) that you sent one and it failed. Together they replace the vaguer [409](/http-status/409/) for version conflicts.',
    ],
    tools: ['hash-generator', 'json-formatter', 'uuid-generator'],
  },
  {
    code: 429,
    name: 'Too Many Requests',
    kind: 'official',
    source: 'RFC 6585 §4',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc6585#section-4',
    short: 'The client sent too many requests in a given time; slow down and retry later',
    answer:
      'A 429 means you have sent too many requests in a short time and the server is rate limiting you; wait, ideally as long as the Retry-After header says, before trying again.',
    title: '429 Too Many Requests: Rate Limits and How to Fix It',
    description:
      'HTTP 429 Too Many Requests means you hit a rate limit. How Retry-After and RateLimit headers work, backoff that helps, and nginx, Express and Cloudflare setup.',
    meaning: [
      'RFC 6585 §4 defines 429 Too Many Requests as the user having sent too many requests in a given amount of time: rate limiting. The response should explain the condition and may include `Retry-After`. The RFC deliberately leaves open how the server identifies the user and how it counts, whether per IP address, API key, account or endpoint, over a fixed window or a sliding one.',
      'That freedom is why 429s feel inconsistent. One API allows 5,000 requests an hour per token, a login form five attempts a minute per address, and a CDN a burst of 100 requests in ten seconds. Shared addresses make it worse: everyone behind the same office NAT, mobile carrier gateway or VPN exit counts as one client to an IP-based limit, so one heavy user can get a whole building blocked.',
      'A 429 is never stored by caches, so a rate-limit response cannot leak to other users through a CDN. Before RFC 6585 there was no standard code at all, and Twitter\'s API famously used an unofficial 420 "Enhance Your Calm" for the same purpose.',
    ],
    cache: 'Never. RFC 6585 §4 forbids caches to keep a 429.',
    retry: 'Yes, after waiting. Honour `Retry-After` if it is present; otherwise back off exponentially with random jitter rather than retrying in a tight loop.',
    headers: [
      {
        name: 'Retry-After',
        note: 'Either a number of seconds (`Retry-After: 30`) or an HTTP date. Clients that ignore it and retry at once usually extend their own block.',
      },
      {
        name: 'RateLimit',
        note: 'From the IETF draft draft-ietf-httpapi-ratelimit-headers, paired with `RateLimit-Policy`, reporting the remaining quota and when it resets. Earlier drafts used separate `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` fields, which many libraries still send, and some APIs use vendor names such as GitHub\'s `x-ratelimit-remaining`.',
      },
    ],
    visitor: [
      'Wait a minute or two before reloading. Every reload counts as another request against the limit.',
      'On a VPN, a shared office network or mobile data, many people may share your public address. Switching networks often clears an IP-based limit, and [What is my IP](/tools/what-is-my-ip/) reveals which public address the site is counting.',
      'For a login page, repeated failed attempts start a lockout window. Reset the password instead of guessing again.',
    ],
    owner: [
      'Always include `Retry-After`. Well-behaved clients and SDKs read it and pause exactly as long as needed instead of guessing.',
      'nginx `limit_req` rejects excess requests with 503 by default. Add `limit_req_status 429;` so clients see the correct code, and use `burst=` with `nodelay` to absorb short spikes without queueing them.',
      'In Express, the `express-rate-limit` middleware returns 429 and can emit standard `RateLimit` headers through its `standardHeaders` option. Behind a proxy, set `app.set("trust proxy", 1)`, or every client shares the proxy\'s address and one busy user blocks everyone.',
      'Cloudflare rate limiting rules answer 429 by default. Plans with advanced rate limiting can count by header, cookie or API key instead of IP address, which keeps users behind one NAT from being punished together.',
      'As a client, retry with exponential backoff and jitter, for example 1, 2, 4 and 8 seconds each plus a random fraction, and cap the number of attempts. Spread scheduled jobs away from the top of the hour, when everyone else\'s cron jobs fire; the [cron expression parser](/tools/cron-parser/) shows exactly when a schedule runs.',
    ],
    example: `HTTP/1.1 429 Too Many Requests
Date: Sat, 12 Dec 2026 00:00:04 GMT
Retry-After: 56
RateLimit-Limit: 120
RateLimit-Remaining: 0
RateLimit-Reset: 56
Content-Type: application/json

{"error":"rate_limited","message":"120 requests per minute exceeded; retry in 56 seconds"}`,
    related: [503, 403, 402],
    compare: [
      '429 vs 503: a 429 blames the client\'s request rate, while a [503](/http-status/503/) says the server as a whole is overloaded or down for maintenance. Both may carry `Retry-After`. nginx\'s habit of sending 503 for rate-limited requests blurs that line, which is a good reason to change the default.',
      '429 vs 403: a 403 is a refusal that waiting will not fix, whereas a 429 lifts once the window passes. Some services escalate from one to the other, answering 429 at first and then blocking an address with [403](/http-status/403/) when it keeps ignoring `Retry-After`.',
    ],
    tools: ['what-is-my-ip', 'cron-parser', 'unix-timestamp-converter'],
  },
  {
    code: 431,
    name: 'Request Header Fields Too Large',
    kind: 'official',
    source: 'RFC 6585 §5',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc6585#section-5',
    short: 'The request headers, often its cookies, are larger than the server allows',
    answer:
      'A 431 means the headers your browser or app sent, most often its cookies, add up to more than the server is willing to read.',
    description:
      'HTTP 431 Request Header Fields Too Large usually means oversized cookies. Why localhost dev servers and Node.js hit it, and how to clear cookies or raise limits.',
    meaning: [
      'RFC 6585 §5 defines 431 Request Header Fields Too Large as the server being unwilling to process a request because its header fields are too large, either all together or a single field, in which case the response should name it. The request may be resubmitted with smaller headers, and servers under attack may drop connections instead.',
      'Cookies are the usual culprit, because browsers send every cookie for a host with every request. Local development is the classic case: every project you have ever run on `localhost` shares that host\'s cookie jar, and Node.js, which caps headers at 16 KB by default, starts answering 431 once enough of them pile up. Bearer tokens stuffed with claims and group memberships are the other common cause.',
    ],
    cache: 'No; under RFC 6585 §5, a 431 may not be kept in any cache.',
    retry: 'Yes, after shrinking the headers, which usually means clearing cookies.',
    headers: [
      {
        name: 'Cookie',
        note: 'Usually the largest request header. Browsers allow about 4 KB per cookie, and a site that sets a dozen cookies on its parent domain sends them all on every request.',
      },
      {
        name: 'Authorization',
        note: 'JWTs grow with every claim added to them; the [JWT decoder](/tools/jwt-decoder/) shows what is making a token large.',
      },
    ],
    visitor: [
      'Clear cookies for the site (or for `localhost`, if you are developing locally), then reload.',
    ],
    owner: [
      'In Node.js, raise the limit with `node --max-http-header-size=32768` or the `maxHeaderSize` option of `http.createServer`, but shrinking the cookies is the real fix.',
      'Keep session data on the server and store only an identifier in the cookie, and scope cookies to the narrowest path and domain that works.',
      'nginx never sends 431. It answers an oversized header with its own "Request Header Or Cookie Too Large" error, a 400 that is [494](/http-status/494/) internally and governed by `large_client_header_buffers`.',
    ],
    example: `HTTP/1.1 431 Request Header Fields Too Large
Date: Tue, 17 Nov 2026 10:20:30 GMT
Content-Type: text/plain
Connection: close

Cookie header is 23 KB; the limit is 16 KB.`,
    related: [494, 413, 414, 400],
    compare: [
      '431 vs 413: [413](/http-status/413/) is about the body and 431 about the headers, and they are separate limits with separate settings. On nginx the same condition reaches the browser as a 400 rather than a 431, which is why searches for the cookie error usually lead to [494](/http-status/494/).',
    ],
    tools: ['jwt-decoder', 'base64-encoder-decoder', 'url-cleaner'],
  },
  {
    code: 444,
    name: 'No Response',
    kind: 'unofficial',
    vendor: 'nginx',
    source: 'nginx docs: return directive',
    sourceUrl: 'https://nginx.org/en/docs/http/ngx_http_rewrite_module.html#return',
    short: 'nginx closed the connection without sending any response at all',
    answer:
      'A 444 means nginx deliberately closed the connection without sending anything back; the number only ever appears in nginx\'s own access log.',
    title: 'nginx 444 No Response: Blocking Unwanted Requests',
    description:
      'nginx 444 No Response is a non-standard code that closes the connection without a reply. How return 444 blocks scanners and unknown hosts, and what clients see.',
    meaning: [
      'The nginx documentation for the `return` directive says that the non-standard code 444 closes a connection without sending a response header. Because nothing is sent, the client never receives a 444: it sees a dropped connection, which curl reports as "Empty reply from server" and Chrome as `ERR_EMPTY_RESPONSE`. The number exists only so the event can be configured and logged.',
      'Administrators use it to spend as little as possible on traffic they never want: requests for hostnames the server does not host, scanners probing for `/wp-login.php` on a site that is not WordPress, and user agents belonging to abusive bots.',
    ],
    cache: 'Not applicable; there is no response to cache.',
    retry: 'A client may try again, but it will be dropped again for as long as the rule matches.',
    headers: [],
    visitor: [
      'If a site returns an empty response every time, your request may match a blocking rule, perhaps because of a VPN, an unusual browser, or a script that sends no `Host` header. Try a normal browser on another network.',
    ],
    owner: [
      'The textbook use is a catch-all default server for unknown hostnames: `server { listen 80 default_server; server_name _; return 444; }`. For HTTPS, `ssl_reject_handshake on;` (nginx 1.19.4 and later) refuses the TLS handshake for unknown names, which `return 444` cannot do without a certificate.',
      'Drop probes cheaply with `location ~* \\.(php|aspx?)$ { return 444; }` on a site that runs neither.',
      'Expect 444 entries in the logs from such rules, and keep them apart from [499](/http-status/499/), which records the client hanging up rather than nginx.',
    ],
    example: `203.0.113.77 - - [04/Dec/2026:02:17:45 +0000] "GET /wp-login.php HTTP/1.1" 444 0 "-" "Mozilla/5.0 (compatible; scanner/2.1)"`,
    exampleHeading: 'Example access log line for a 444',
    related: [499, 403, 400],
    compare: [
      '444 vs 403: a [403](/http-status/403/) tells the client it has been refused, which costs a response and confirms a server is listening. A 444 says nothing at all. Prefer 403 for real people who need to know what happened, and 444 for traffic you are sure is hostile.',
    ],
    tools: ['what-is-my-ip', 'whois-lookup', 'subnet-calculator'],
  },
  {
    code: 451,
    name: 'Unavailable For Legal Reasons',
    kind: 'official',
    source: 'RFC 7725 §3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc7725#section-3',
    short: 'Access is blocked because of a legal demand, such as a court order or takedown',
    answer:
      'A 451 means the server is blocking the resource because of a legal demand, such as a court order, a government block or a copyright takedown.',
    description:
      'HTTP 451 Unavailable For Legal Reasons signals censorship or a legal takedown. Its Fahrenheit 451 origin, the blocked-by Link header, and when sites should send it.',
    meaning: [
      'RFC 7725 §3 defines 451 Unavailable For Legal Reasons as a server denying access to a resource as a consequence of a legal demand. The number is a nod to Ray Bradbury\'s novel Fahrenheit 451. The response should explain the demand: who made it, under which law or regulation, and which people and resources it covers. A 451 implies nothing about whether the resource exists.',
      'The server sending it need not be the origin. An internet provider or a national filter can return 451 too, which is why RFC 7725 §4 defines a `Link` header with `rel="blocked-by"` to name whoever is implementing the block. Real-world uses include GitHub repositories disabled after copyright takedowns and, in 2018, American news sites that blocked European visitors rather than comply with the GDPR.',
    ],
    cache: 'Yes. RFC 7725 makes a 451 cacheable by default unless explicit cache controls say otherwise.',
    retry: 'Not from the same place. The block lasts until the legal position changes, and it may apply only in some countries.',
    headers: [
      {
        name: 'Link',
        note: '`Link: <https://filter.example-isp.net>; rel="blocked-by"` identifies the entity implementing the block, which is not necessarily the one that demanded it.',
      },
    ],
    visitor: [
      'The block is deliberate and usually tied to your country. The page may say who demanded it and under which law, which is where any appeal process starts.',
      'Some 451s come from your internet provider rather than the site. [What is my IP](/tools/what-is-my-ip/) shows the public address, and therefore the network, that the blocking server sees.',
    ],
    owner: [
      'Explain the demand in the body as the RFC asks: who made it, under which law, and whom it affects. The Lumen database collects such notices if you want to publish them.',
      'Prefer 451 to 403 or 404 for legally compelled blocks. It tells users and researchers that the content is being withheld rather than missing, which is the transparency the code was created for.',
      'For blocks that apply to some countries only, make sure a CDN caches the 451 per country or not at all; because it is cacheable by default, it could otherwise be served to everyone.',
    ],
    example: `HTTP/1.1 451 Unavailable For Legal Reasons
Date: Mon, 14 Dec 2026 09:41:00 GMT
Link: <https://filter.example-isp.net>; rel="blocked-by"
Content-Type: text/html; charset=utf-8

<!doctype html>
<title>Unavailable for legal reasons</title>
<p>Access from your region is blocked under a court order issued on 3 December 2026.</p>`,
    related: [403, 404, 410],
    compare: [
      '451 vs 403: both refuse access, but a 451 attributes the refusal to legal compulsion rather than the site\'s own policy. Before RFC 7725, blocked pages were usually served as [403](/http-status/403/), which hid the fact that censorship was involved. Unlike [410](/http-status/410/), a 451 makes no claim about permanence.',
    ],
    tools: ['what-is-my-ip', 'whois-lookup', 'dns-lookup'],
  },
  {
    code: 494,
    name: 'Request Header Too Large',
    kind: 'unofficial',
    vendor: 'nginx',
    source: 'nginx source: ngx_http_request.h',
    sourceUrl: 'https://github.com/nginx/nginx/blob/master/src/http/ngx_http_request.h',
    short: 'nginx: a request header or cookie overflowed its buffers; sent to the client as 400',
    answer:
      'A 494 is nginx\'s internal code for a request whose headers or cookies were too large for its buffers; the browser actually receives a 400 page titled "Request Header Or Cookie Too Large".',
    title: '400 Request Header Or Cookie Too Large (nginx 494)',
    description:
      'nginx 494 is behind the 400 Request Header Or Cookie Too Large error. Why big cookies and tokens trigger it, and how to fix it with large_client_header_buffers.',
    meaning: [
      'nginx reads request headers into a buffer of `client_header_buffer_size` (1 KB by default) and, when that is not enough, into up to four larger buffers set by `large_client_header_buffers` (`4 8k` by default). A header line longer than one large buffer, or headers that fill all of them, end the request with nginx\'s internal code 494, `NGX_HTTP_REQUEST_HEADER_TOO_LARGE` in its source.',
      'The client never sees the number. nginx converts it to a 400 Bad Request and serves a special page, "400 Request Header Or Cookie Too Large". The separate code exists so that `error_page 494 /header-too-large.html;` can show a friendlier page for this one cause.',
    ],
    cache: 'No; it reaches the client as a 400, which is not cacheable by default.',
    retry: 'Yes, once the headers shrink, usually by clearing the site\'s cookies.',
    headers: [
      {
        name: 'Cookie',
        note: 'The usual overflow. Each cookie can approach 4 KB, and a site that sets a dozen analytics and session cookies on its parent domain passes 8 KB with ease.',
      },
    ],
    visitor: [
      'Clear cookies for the site, and for its parent domain if it uses subdomains, then reload the page.',
    ],
    owner: [
      'Raise the limit where it is justified: `large_client_header_buffers 4 16k;` in the `http` or `server` block. The large buffers are allocated only when a request needs them, so the cost for ordinary requests is small.',
      'Fix the cause: find which cookies are big (DevTools, Application, Cookies) and move bulky state to the server. Long JWTs in `Authorization` are the other usual suspect.',
      'If nginx proxies to an upstream with its own limit, raising nginx\'s value just moves the error: Node.js, for instance, answers [431](/http-status/431/) beyond 16 KB.',
    ],
    example: `HTTP/1.1 400 Bad Request
Server: nginx
Date: Wed, 09 Dec 2026 15:05:27 GMT
Content-Type: text/html
Connection: close

<html>
<head><title>400 Request Header Or Cookie Too Large</title></head>
<body>
<center><h1>400 Bad Request</h1></center>
<center>Request Header Or Cookie Too Large</center>
<hr><center>nginx</center>
</body>
</html>`,
    exampleHeading: 'What the client receives for a 494',
    related: [431, 400, 414],
    compare: [
      '494 vs 431: the same condition under different labels. RFC 6585 created [431](/http-status/431/) for oversized headers, and Node.js and many other servers send it; nginx sends a 400 instead and keeps 494 for its own configuration.',
    ],
    tools: ['jwt-decoder', 'base64-encoder-decoder', 'url-cleaner'],
  },
  {
    code: 495,
    name: 'SSL Certificate Error',
    kind: 'unofficial',
    vendor: 'nginx',
    source: 'nginx docs: ssl module error processing',
    sourceUrl: 'https://nginx.org/en/docs/http/ngx_http_ssl_module.html#errors',
    short: 'nginx: the client certificate failed verification; sent to the client as 400',
    answer:
      'A 495 is nginx\'s internal code for a client certificate that failed verification in mutual TLS; the client receives a 400 page reading "The SSL certificate error".',
    title: 'nginx 495 SSL Certificate Error: Mutual TLS Fixes',
    description:
      'nginx 495 SSL Certificate Error means a client certificate failed verification in mutual TLS. What the 400 page means, and how to debug ssl_verify_client setups.',
    meaning: [
      'The nginx SSL module documents 495 as one of three non-standard codes for use with `error_page`: an error has occurred during client certificate verification. The redirect happens after the request is fully parsed, so variables such as `$request_uri` are available to it. Without an `error_page`, the client gets a 400 Bad Request page that reads "The SSL certificate error".',
      'It only arises when nginx asks clients for certificates, with `ssl_verify_client on;` or `optional`. Verification fails when the certificate has expired, was issued by a CA that nginx does not trust, appears on the revocation list set with `ssl_crl`, or sits deeper in a chain than `ssl_verify_depth` allows. nginx completes the TLS handshake anyway and reports the failure at the HTTP level.',
    ],
    cache: 'No.',
    retry: 'Only with a valid certificate; the same one fails again.',
    headers: [],
    visitor: [
      'If a site asked your browser to choose a certificate and then showed this error, the one you picked has expired or is not trusted there. Choose another, or ask whoever issued it for a replacement.',
    ],
    owner: [
      'Log `$ssl_client_verify`, which holds `SUCCESS`, `NONE`, or `FAILED:` followed by the OpenSSL reason, such as `FAILED:certificate has expired`.',
      'Check the chain offline with `openssl verify -CAfile ca.pem client.pem` before suspecting nginx.',
      'Send failed clients somewhere useful with `error_page 495 https://help.example.com/certificates;` rather than the bare 400.',
    ],
    example: `HTTP/1.1 400 Bad Request
Server: nginx
Date: Sun, 06 Dec 2026 07:30:15 GMT
Content-Type: text/html
Connection: close

<html>
<head><title>400 The SSL certificate error</title></head>
<body>
<center><h1>400 Bad Request</h1></center>
<center>The SSL certificate error</center>
<hr><center>nginx</center>
</body>
</html>`,
    exampleHeading: 'What the client receives for a 495',
    related: [496, 526, 400],
    compare: [
      '495 vs 496: a 495 means the client sent a certificate that failed; [496](/http-status/496/) means it sent none where one was required. Cloudflare\'s [526](/http-status/526/) is the same failure facing the other way: there it is the origin server\'s certificate that does not validate.',
    ],
    tools: ['hash-generator', 'base64-encoder-decoder', 'unix-timestamp-converter'],
  },
  {
    code: 496,
    name: 'SSL Certificate Required',
    kind: 'unofficial',
    vendor: 'nginx',
    source: 'nginx docs: ssl module error processing',
    sourceUrl: 'https://nginx.org/en/docs/http/ngx_http_ssl_module.html#errors',
    short: 'nginx: a required client certificate was not sent; sent to the client as 400',
    answer:
      'A 496 means nginx required a client certificate and the request arrived without one; what the client actually gets is a 400 page saying "No required SSL certificate was sent".',
    title: 'nginx 496: No Required SSL Certificate Was Sent',
    description:
      'nginx 496 means no required SSL client certificate was sent. Why browsers and API clients leave it out, and how to fix ssl_verify_client and mutual TLS setups.',
    meaning: [
      'The nginx SSL module documents 496 as a client that has not presented the required certificate. It applies when `ssl_verify_client on;` is set and the TLS handshake finishes without a certificate. Unless an `error_page` intercepts it, nginx answers with a 400 Bad Request page that reads "No required SSL certificate was sent".',
      'Common reasons: the certificate is not installed in the browser or operating system store; the client library was never given the certificate and key; a load balancer in front terminates TLS, so the certificate never reaches nginx; or the certificate\'s issuer is missing from the CA list nginx advertises from `ssl_client_certificate`, so the browser has nothing it thinks is acceptable to offer.',
    ],
    cache: 'No.',
    retry: 'Yes, once the client is set up to present its certificate.',
    headers: [],
    visitor: [
      'If you were issued a certificate, as is common for corporate portals and some government services, install it in your browser or operating system certificate store, then restart the browser so it offers it.',
    ],
    owner: [
      'In curl, pass the pair explicitly: `curl --cert client.pem --key client.key https://mtls.example.com/`.',
      'If TLS ends at a load balancer, configure mutual TLS there and pass the result to nginx in a header; nginx cannot verify a certificate it never receives.',
      'Use `ssl_verify_client optional;` with a check on `$ssl_client_verify` when only some paths need certificates, and `error_page 496 /how-to-get-a-certificate.html;` to explain the requirement.',
    ],
    example: `HTTP/1.1 400 Bad Request
Server: nginx
Date: Thu, 12 Nov 2026 23:03:58 GMT
Content-Type: text/html
Connection: close

<html>
<head><title>400 No required SSL certificate was sent</title></head>
<body>
<center><h1>400 Bad Request</h1></center>
<center>No required SSL certificate was sent</center>
<hr><center>nginx</center>
</body>
</html>`,
    exampleHeading: 'What the client receives for a 496',
    related: [495, 401, 403],
    compare: [
      '496 vs 401: both mean "identify yourself", at different layers. A [401](/http-status/401/) asks for HTTP credentials such as a token or password; a 496 concerns the TLS client certificate, which can only be supplied while the connection is set up. A certificate that is present but rejected produces [495](/http-status/495/) instead.',
    ],
    tools: ['hash-generator', 'base64-file', 'what-is-my-ip'],
  },
  {
    code: 497,
    name: 'HTTP Request Sent to HTTPS Port',
    kind: 'unofficial',
    vendor: 'nginx',
    source: 'nginx docs: ssl module error processing',
    sourceUrl: 'https://nginx.org/en/docs/http/ngx_http_ssl_module.html#errors',
    short: 'nginx: plain HTTP arrived on a port that expects HTTPS; sent to the client as 400',
    answer:
      'A 497 means plain HTTP arrived on a port that only speaks HTTPS; nginx tracks it as 497 internally but shows the visitor a 400 error saying "The plain HTTP request was sent to HTTPS port".',
    title: 'The Plain HTTP Request Was Sent to HTTPS Port (497)',
    description:
      'nginx 497 is behind the error "The plain HTTP request was sent to HTTPS port". Why it happens with port 443 and proxies, and the error_page redirect that fixes it.',
    meaning: [
      'The nginx SSL module documents 497 as a regular request sent to the HTTPS port. nginx detects that the first bytes on a TLS-enabled listener are plain HTTP rather than a TLS handshake and, unless an `error_page` intercepts it, answers with a 400 Bad Request page reading "The plain HTTP request was sent to HTTPS port".',
      'It happens when someone types `http://example.com:443/`, when a load balancer forwards plain HTTP to an nginx port configured with `ssl`, or when an application builds links with the wrong scheme for a non-standard port such as 8443.',
    ],
    cache: 'No.',
    retry: 'Yes, over HTTPS: changing `http://` to `https://` fixes it.',
    headers: [
      {
        name: 'Location',
        note: 'If you intercept 497 with `error_page`, the redirect\'s `Location` should be the same URL with `https://`.',
      },
    ],
    visitor: [
      'Change the start of the address from `http://` to `https://` and reload.',
    ],
    owner: [
      'Redirect instead of erroring: `error_page 497 =301 https://$host:$server_port$request_uri;` in the TLS server block sends visitors to the right scheme on the same port.',
      'Check the load balancer\'s target protocol. An AWS target group or Kubernetes ingress sending HTTP to an nginx `listen 443 ssl` port produces a 497 for every single request; send HTTPS or point it at a plain port.',
      'For ordinary traffic on port 80, a separate `server` block with `return 301 https://$host$request_uri;` is cleaner than relying on 497.',
    ],
    example: `HTTP/1.1 400 Bad Request
Server: nginx
Date: Mon, 23 Nov 2026 14:58:37 GMT
Content-Type: text/html
Connection: close

<html>
<head><title>400 The plain HTTP request was sent to HTTPS port</title></head>
<body>
<center><h1>400 Bad Request</h1></center>
<center>The plain HTTP request was sent to HTTPS port</center>
<hr><center>nginx</center>
</body>
</html>`,
    exampleHeading: 'What the client receives for a 497',
    related: [301, 308, 400],
    compare: [
      '497 vs 301: a 497 is nginx catching the mistake after the fact, while a [301](/http-status/301/) or [308](/http-status/308/) from a port 80 server block prevents it for ordinary visitors. HSTS removes the problem altogether for returning browsers, which switch to HTTPS before sending anything.',
    ],
    tools: ['url-cleaner', 'dns-lookup', 'what-is-my-ip'],
  },
  {
    code: 499,
    name: 'Client Closed Request',
    kind: 'unofficial',
    vendor: 'nginx',
    source: 'nginx source: ngx_http_request.h',
    sourceUrl: 'https://github.com/nginx/nginx/blob/master/src/http/ngx_http_request.h',
    short: 'nginx: the client hung up before the server finished; logged only, never sent',
    answer:
      'A 499 is nginx\'s log entry for a request the client abandoned: the browser, app or load balancer closed the connection before nginx could send the response.',
    title: 'nginx 499 Client Closed Request: Causes and Fixes',
    description:
      'nginx 499 Client Closed Request means the client gave up before nginx answered. Why slow upstreams and load balancer timeouts cause it, and how to track it down.',
    meaning: [
      'nginx defines 499 in its source, as `NGX_HTTP_CLIENT_CLOSED_REQUEST` in ngx_http_request.h, for a client that closed the connection while nginx was still processing the request. With the client gone, nothing is sent; the code appears only in the access log, alongside how long the request had been running.',
      'A handful of 499s is normal: people close tabs, mobile apps cancel requests when users navigate away, and browsers abort fetches they no longer need. A spike usually means the server got slow and something in front of it, or the person waiting, ran out of patience. A load balancer with a 60-second idle timeout in front of an nginx that waits 120 seconds for a slow application logs a 499 for every request that runs past the minute.',
    ],
    cache: 'Not applicable; nothing is sent.',
    retry: 'That is up to the client. Retrying a slow request often runs into the same timeout again.',
    headers: [],
    fixHeading: 'Tracking down 499s',
    owner: [
      'Log timings by adding `$request_time` and `$upstream_response_time` to the `log_format`. 499s whose request times cluster at one value, such as 60.000, point to a client or load balancer timeout of exactly that length.',
      'Fix the slow upstream first: profile the endpoint, add caching, or move long work into a background job that answers [202](/http-status/202/).',
      'Order the timeouts so the outermost layer waits longest: the client or load balancer timeout above nginx\'s `proxy_read_timeout`, and that above the application\'s own limit. A slow request then ends in a clear 504 instead of a silent 499.',
      'By default nginx abandons the upstream request when the client leaves. `proxy_ignore_client_abort on;` lets it finish, which matters for requests with side effects such as payments, at the cost of work nobody will read.',
    ],
    example: `198.51.100.23 - - [08/Dec/2026:11:52:06 +0000] "GET /reports/annual?year=2026 HTTP/1.1" 499 0 "https://app.example.com/dashboard" "Mozilla/5.0" rt=60.001 urt=-`,
    exampleHeading: 'Example access log line for a 499',
    related: [504, 408, 444, 502],
    compare: [
      '499 vs 504: the same slow request can end either way. If nginx\'s own `proxy_read_timeout` expires first, it logs and sends a [504](/http-status/504/); if the client gives up first, nginx logs 499 and sends nothing. And 499 vs [408](/http-status/408/): in a 408 the client was too slow to send, in a 499 the server was too slow to answer.',
    ],
    tools: ['what-is-my-ip', 'dns-lookup', 'unix-timestamp-converter'],
  },
  {
    code: 500,
    name: 'Internal Server Error',
    kind: 'official',
    source: 'RFC 9110 §15.6.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.6.1',
    short: 'The server hit an unexpected error and could not complete the request',
    answer:
      'A 500 means something went wrong on the server while it handled your request, typically an unhandled error in the site\'s code or configuration, and it has no more specific code to give.',
    title: '500 Internal Server Error: Causes and How to Fix It',
    description:
      'A 500 Internal Server Error means the server failed unexpectedly. Common causes in PHP, Node.js, .htaccess and databases, where to find the real error, and fixes.',
    meaning: [
      'RFC 9110 §15.6.1 defines 500 Internal Server Error in a single sentence: the server encountered an unexpected condition that prevented it from fulfilling the request. It is the generic server-side failure, the 5xx counterpart of 400, used whenever nothing more specific applies. Production error pages are deliberately vague, because stack traces leak file paths, library versions and sometimes secrets.',
      'Behind it there is almost always an exception nobody caught: a null reference in application code, a failed database query, an environment variable missing after a deployment, or a file the code expected to write but could not. On Apache, a typo in `.htaccess` is a classic cause, since every request under that directory then fails before it reaches the application. On WordPress, a faulty plugin or theme update and an exhausted PHP `memory_limit` account for most cases.',
      'A 500 tells you where to look rather than what broke. The only place that holds the actual error is the server\'s own log, which is why every fix below starts there.',
    ],
    cache: 'No. It is not heuristically cacheable, and caching a transient failure would keep it alive after the fix.',
    retry: 'Sometimes. A one-off failure such as a dropped database connection may succeed on a retry; a bug fails every time until it is fixed. Retry idempotent requests only, with backoff.',
    headers: [
      {
        name: 'Content-Type',
        note: 'Production error responses should be generic HTML or `application/problem+json` with a correlation ID, never a stack trace.',
      },
      {
        name: 'X-Request-Id',
        note: 'Not standard, but common. Quoting the ID from this header or the error page lets the site owner find the exact failure in their logs.',
      },
    ],
    visitor: [
      'Reload once after a few seconds. Brief 500s during a deployment or a database failover often clear by themselves.',
      'If it happens on one action only, such as checkout or a particular search, the bug is in that code path. Try another route to the same goal, and report the time it happened.',
      'Clear the site\'s cookies if every page fails while you are signed in. A corrupted session value can make the server fail on each request.',
    ],
    owner: [
      'Read the error log first: `/var/log/nginx/error.log` and the PHP-FPM log for PHP behind nginx, `/var/log/apache2/error.log` on Debian and Ubuntu or `/var/log/httpd/error_log` on RHEL, or your platform\'s log stream for Node.js. The stack trace there names the file and line.',
      'On Apache, test `.htaccess` changes by commenting out recent lines or renaming the file and seeing whether the 500 goes away. The error log reports `Invalid command` for a directive whose module is not loaded.',
      'For PHP and WordPress, log errors rather than display them: set `WP_DEBUG` and `WP_DEBUG_LOG` to true and `WP_DEBUG_DISPLAY` to false to write `wp-content/debug.log`. Raise `memory_limit` if the log says the allowed memory size was exhausted, and rename the `wp-content/plugins` folder to rule plugins in or out.',
      'In Express, an error thrown inside a route reaches the default handler, which logs it and returns 500. Add your own four-argument error middleware to log with context and send a clean body. Express 4 does not catch rejected promises from async handlers, which can hang the request; Express 5 forwards them to the error handler.',
      'After a deployment, compare environment variables, file permissions and database migrations with the previous release. Most post-deploy 500s are configuration drift, not code.',
      'Return narrower codes where you can: 503 for planned maintenance, 502 or 504 when a dependency failed, and 4xx when the client sent something invalid. Monitoring can then tell failures apart.',
    ],
    example: `HTTP/1.1 500 Internal Server Error
Date: Wed, 02 Dec 2026 20:14:56 GMT
Content-Type: application/problem+json
X-Request-Id: 4f1c9a7e-2b8d-4c35-9e61-0d7a3f5b8c22

{"type":"about:blank","title":"Internal Server Error","status":500,"detail":"Something went wrong on our side. Quote request ID 4f1c9a7e when contacting support."}`,
    related: [502, 503, 504, 501],
    compare: [
      '500 vs 502: a 500 comes from the server that ran your request and failed; a [502](/http-status/502/) comes from a proxy or gateway whose upstream sent back something invalid, or nothing. With nginx in front of an app, a crash mid-request usually shows as 502, while an app that catches its own crash and reports it shows 500.',
      '500 vs 503: a [503](/http-status/503/) signals a planned or capacity-related pause, such as maintenance or overload, and can say when to come back. A 500 says something broke that nobody planned for.',
    ],
    tools: ['json-formatter', 'regex-tester', 'unix-timestamp-converter'],
  },
  {
    code: 501,
    name: 'Not Implemented',
    kind: 'official',
    source: 'RFC 9110 §15.6.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.6.2',
    short: 'The server does not support the functionality, usually the method, the request needs',
    answer:
      'A 501 means the server does not support what the request asks for, most often an HTTP method it does not recognise for any resource at all.',
    description:
      'HTTP 501 Not Implemented means the server does not support the request method or feature at all. How it differs from 405, why it is cacheable, and when to use it.',
    meaning: [
      'RFC 9110 §15.6.2 defines 501 Not Implemented as the server not supporting the functionality required to fulfil the request. It is the right response when the server does not recognise the request method and cannot support it for any resource. Unusually for an error, it is heuristically cacheable.',
      'It is rare in practice. Apache answers unknown methods with 501 and the message "Method Not Implemented", for example when a client sends a misspelt or lower-case method, since method names are case-sensitive. Some APIs also use 501 as a placeholder for endpoints that are documented but not built yet, which stretches its meaning but is common.',
    ],
    cache: 'Yes, heuristically (RFC 9110 §15.1). The absence of a feature is not expected to change from one request to the next.',
    retry: 'Not against the same server. Use a supported method or a different endpoint.',
    headers: [
      {
        name: 'Allow',
        note: 'Not required with 501, but listing the methods the server does handle saves the client a guess.',
      },
    ],
    fixHeading: 'Dealing with a 501',
    owner: [
      'Check the method the client really sends: a typo such as `PSOT`, or a lower-case `post`, is an unknown method to the server.',
      'For unbuilt API endpoints, remember that 501 is cacheable by default. Add `Cache-Control: no-store`, so the endpoint starts working everywhere the moment it ships.',
      'If a CDN or proxy rejects a method such as `PURGE` with 501, the purge has to be done through that provider\'s API instead.',
    ],
    example: `HTTP/1.1 501 Not Implemented
Date: Sat, 28 Nov 2026 11:11:11 GMT
Allow: GET, POST, OPTIONS, HEAD
Content-Type: text/html; charset=iso-8859-1

<h1>Method Not Implemented</h1>
<p>BREW to /index.html not supported.</p>`,
    related: [405, 418, 505],
    compare: [
      '501 vs 405: a [405](/http-status/405/) says this resource does not accept the method but other resources might; a 501 says the server does not support it anywhere. The joke code [418](/http-status/418/) plays on the same idea with a teapot that cannot brew coffee.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'dns-lookup'],
  },
  {
    code: 502,
    name: 'Bad Gateway',
    kind: 'official',
    source: 'RFC 9110 §15.6.3',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.6.3',
    short: 'A proxy or gateway got an invalid response, or none, from the server behind it',
    answer:
      'A 502 means a server acting as a gateway or proxy, such as nginx, a load balancer or a CDN, could not get a valid response from the server behind it.',
    title: '502 Bad Gateway: What It Means and How to Fix It',
    description:
      'A 502 Bad Gateway means a proxy got no valid answer from the server behind it. Fixes for crashed apps, PHP-FPM sockets, nginx upstream errors and AWS load balancers.',
    meaning: [
      'RFC 9110 §15.6.3 defines 502 Bad Gateway as a server, acting as a gateway or proxy, receiving an invalid response from an inbound server it contacted while trying to fulfil the request. The key word is gateway: a 502 is generated by a proxy or load balancer about the server behind it, never by the application that failed.',
      'In a typical stack, nginx or a load balancer forwards requests to an application server such as Node.js, Gunicorn, PHP-FPM or a container. If that process has crashed, is restarting, listens on a different port or socket, or closes the connection mid-response, the proxy has nothing valid to forward. nginx\'s error log says which: `connect() failed (111: Connection refused) while connecting to upstream` means nothing is listening, `upstream prematurely closed connection` means the app died mid-request, and `upstream sent too big header while reading response header from upstream` means the app\'s headers overflowed nginx\'s buffer.',
      'A keep-alive race causes intermittent 502s that are hard to reproduce: the load balancer reuses an idle connection at the very moment the application closes it. It happens when the application\'s keep-alive timeout is shorter than the load balancer\'s idle timeout, a mismatch Node.js invites, because `server.keepAliveTimeout` defaults to 5 seconds while an AWS Application Load Balancer keeps idle connections for 60.',
    ],
    cache: 'No. It reports a transient failure between two servers.',
    retry: 'Often yes for idempotent requests, after a short pause, since a restarting backend is usually back within seconds. Do not blindly repeat a POST; the backend may have processed it before the connection broke.',
    headers: [
      {
        name: 'Server',
        note: 'Shows which layer produced the error page: `nginx`, `cloudflare` or `awselb/2.0` each point to a different hop in the chain.',
      },
    ],
    visitor: [
      'Reload after 30 seconds or so. Many 502s last only as long as an application restart or deployment.',
      'If the error page carries a provider\'s branding, such as a hosting company or CDN, the fault lies between their servers and the site; nothing on your network will fix it.',
      'Check the site\'s status page or an outage tracker before troubleshooting your own connection.',
    ],
    owner: [
      'Read the proxy\'s error log at the time of the 502, then check whether the backend is running with `systemctl status`, `docker ps` or your platform\'s process list. A crash loop or an out-of-memory kill (`dmesg | grep -i oom`) explains most sustained 502s.',
      'Confirm nginx points where the app actually listens. The `proxy_pass` address or `fastcgi_pass` socket must match, for example `unix:/run/php/php8.3-fpm.sock` after a PHP upgrade renamed the socket.',
      'For `upstream sent too big header`, raise `proxy_buffer_size` and `proxy_buffers`, or `fastcgi_buffer_size` for PHP. Large `Set-Cookie` headers from the application are the usual reason.',
      'Fix keep-alive races by making the backend\'s keep-alive timeout longer than the load balancer\'s idle timeout. Behind a 60-second ALB, set `server.keepAliveTimeout = 65000` in Node.js, with `headersTimeout` a little higher.',
      'Behind Cloudflare, check whether the error page carries Cloudflare\'s branding. Cloudflare\'s documentation treats a branded 502 as a problem in its network and an unbranded one as passed through from your origin; origin failures it can classify get the more specific [520](/http-status/520/) to 526 codes instead.',
    ],
    example: `HTTP/1.1 502 Bad Gateway
Server: nginx/1.26.2
Date: Thu, 03 Dec 2026 02:41:19 GMT
Content-Type: text/html
Connection: keep-alive

<html>
<head><title>502 Bad Gateway</title></head>
<body>
<center><h1>502 Bad Gateway</h1></center>
<hr><center>nginx/1.26.2</center>
</body>
</html>`,
    related: [503, 504, 500, 520],
    compare: [
      '502 vs 504: both come from a gateway. A 502 means the upstream answered badly or hung up, a [504](/http-status/504/) that it never answered in time. A refused connection is a 502; a backend still working after 60 seconds is a 504.',
      '502 vs 503: a [503](/http-status/503/) is a deliberate "not now" from a server that knows it is overloaded or in maintenance, while a 502 is an accident between two servers. Load balancers blur the line: an AWS ALB with no healthy targets answers 503, not 502.',
    ],
    tools: ['dns-lookup', 'what-is-my-ip', 'subnet-calculator'],
  },
  {
    code: 503,
    name: 'Service Unavailable',
    kind: 'official',
    source: 'RFC 9110 §15.6.4',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.6.4',
    short: 'The server is temporarily overloaded or down for maintenance; try again later',
    answer:
      'A 503 means the server is temporarily unable to handle requests, because it is overloaded or down for maintenance, and expects to recover.',
    title: '503 Service Unavailable: Causes and How to Fix It',
    description:
      'A 503 Service Unavailable means the server is overloaded or in maintenance. How Retry-After works, why 503 protects SEO during downtime, and fixes for common setups.',
    meaning: [
      'RFC 9110 §15.6.4 defines 503 Service Unavailable as the server being currently unable to handle the request because of a temporary overload or scheduled maintenance, likely to be alleviated after some delay. The server may send `Retry-After` to suggest how long to wait. The RFC also notes that an overloaded server is not obliged to use 503; some just refuse connections.',
      'It is the code to use on purpose. A maintenance page served as 503 tells browsers, crawlers and monitoring that the outage is temporary, whereas the same page served as 200 gets cached and indexed as if it were the site\'s real content. Google recommends 503 for planned downtime and slows its crawling in response, although URLs that stay unavailable for more than a few days can start dropping out of results.',
      'Unplanned 503s come from capacity limits. Load balancers send 503 when no healthy targets remain, such as an AWS Application Load Balancer whose targets all fail health checks or a Kubernetes ingress with no ready pods behind its Service. nginx also sends 503 by default for requests rejected by `limit_req` and `limit_conn`.',
    ],
    cache: 'No, not heuristically; and a maintenance page should say `no-store` so CDNs drop it the moment you are back.',
    retry: 'Yes; it is meant to be temporary. Wait for `Retry-After` if present, otherwise back off exponentially.',
    headers: [
      {
        name: 'Retry-After',
        note: 'Seconds or a date, for example `Retry-After: 3600` for an hour of maintenance. Googlebot and many HTTP clients read it.',
      },
      {
        name: 'Cache-Control',
        note: '`no-store` on maintenance and overload pages stops a CDN from serving the outage after the site has recovered.',
      },
    ],
    visitor: [
      'Wait and retry. Most 503s are deliberate and short, such as a maintenance window or a traffic surge after a launch.',
      'Look for a maintenance notice and an expected return time on the site\'s status page or social accounts.',
    ],
    owner: [
      'For planned maintenance in nginx, serve a static page with the right code: `return 503;` together with `error_page 503 /maintenance.html;` and a `location = /maintenance.html` block that serves the file. Add `add_header Retry-After 3600 always;`, because without `always` nginx omits headers from error responses.',
      'On a load balancer, a 503 usually means no healthy targets. Check health-check results first: a wrong health-check path or a slow application start can mark every instance unhealthy while the app works fine.',
      'If nginx rate limiting is the source, set `limit_req_status 429;` so that rate-limited and overloaded traffic can be told apart; see [429 Too Many Requests](/http-status/429/).',
      'Under real overload, shed load early: return 503 with `Retry-After` from a cheap layer instead of letting requests queue until everything times out.',
      'Keep maintenance windows short for crawlers\' sake, and never serve a maintenance message with status 200.',
    ],
    example: `HTTP/1.1 503 Service Unavailable
Date: Sun, 13 Dec 2026 15:00:00 GMT
Retry-After: 3600
Cache-Control: no-store
Content-Type: text/html; charset=utf-8

<!doctype html>
<title>Down for maintenance</title>
<p>We are upgrading the database and expect to be back by 16:00 UTC.</p>`,
    related: [502, 504, 429, 500],
    compare: [
      '503 vs 502: a 503 is a server, or the load balancer in front of it, saying "not now" on purpose; a [502](/http-status/502/) means a gateway got a broken answer from upstream. Both are usually temporary, but only a 503 can say how long to wait.',
      '503 vs 429: [429](/http-status/429/) blames one client for sending too much, whereas 503 describes the server\'s own condition. A 503 caused by a per-client rate limit is mislabelled.',
    ],
    tools: ['dns-lookup', 'what-is-my-ip', 'cron-parser'],
  },
  {
    code: 504,
    name: 'Gateway Timeout',
    kind: 'official',
    source: 'RFC 9110 §15.6.5',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.6.5',
    short: 'A proxy or gateway gave up waiting for the server behind it to respond',
    answer:
      'A 504 means a server in the middle (nginx, a cloud load balancer, a CDN) waited too long for the server behind it to respond and gave up.',
    title: '504 Gateway Timeout: What It Means and How to Fix It',
    description:
      'A 504 Gateway Timeout means a proxy gave up waiting for the server behind it. How nginx, AWS and Cloudflare timeouts work, and how to fix slow upstream requests.',
    meaning: [
      'Under RFC 9110 §15.6.5, a 504 Gateway Timeout comes from an intermediary that did not get a timely response from an upstream server it needed in order to complete the request. As with 502, the server reporting the error is not the one that failed: it is the proxy that ran out of patience.',
      'Every layer has its own clock. nginx waits 60 seconds by default to connect to an upstream (`proxy_connect_timeout`) and 60 seconds between reads of its response (`proxy_read_timeout`). An AWS Application Load Balancer returns 504 when a target stays silent past its 60-second idle timeout, and Cloudflare waits 125 seconds for an origin before showing its own [524](/http-status/524/). The shortest timeout on the path decides when the user sees an error.',
      'The usual root causes are slow database queries, calls to third-party APIs that hang, report generation inside a request, and a backend so overloaded that requests queue past the deadline. A firewall silently dropping packets between proxy and backend produces 504s too, because the connection attempt never completes.',
    ],
    cache: 'No.',
    retry: 'For idempotent requests, yes, after a pause. The original request may still be running upstream, so retrying a slow write can perform it twice.',
    headers: [
      {
        name: 'Server',
        note: 'Identifies the layer that timed out, whether nginx, a load balancer or a CDN, each with its own timeout settings to check.',
      },
      {
        name: 'Server-Timing',
        note: 'If the backend sends it on normal responses, it shows which internal step, such as database, cache or an external API, is eating the time.',
      },
    ],
    visitor: [
      'Wait a minute and reload. The site\'s backend is slow or stuck, and a later request may go through.',
      'Do not resubmit a payment or order straight after a 504. Check your email or account first, because the first attempt may have completed.',
      'If several unrelated sites time out, the problem may be your network; a [DNS lookup](/tools/dns-lookup/) checks whether a site\'s name still resolves.',
    ],
    owner: [
      'Find the slow step before raising any timeout. nginx logs `upstream timed out (110: Connection timed out) while reading response header from upstream` with the upstream address and request; match it against application logs and the database slow-query log.',
      'If the work genuinely takes long, make it asynchronous: accept the job, return [202](/http-status/202/), and let the client poll. Raising `proxy_read_timeout` to 300 seconds only moves the problem to the next layer.',
      'When longer timeouts are unavoidable, raise them along the whole path with the outermost largest: CDN, then load balancer idle timeout, then nginx `proxy_read_timeout` (or `fastcgi_read_timeout` for PHP), then the application\'s own limit such as PHP\'s `max_execution_time` or Gunicorn\'s `--timeout`.',
      'Check reachability for timeouts while connecting: a security group or firewall that drops traffic to the backend port shows up as 504s during the connect phase, not as 502s.',
    ],
    example: `HTTP/1.1 504 Gateway Time-out
Server: awselb/2.0
Date: Tue, 08 Dec 2026 17:59:03 GMT
Content-Type: text/html
Connection: keep-alive

<html>
<head><title>504 Gateway Time-out</title></head>
<body>
<center><h1>504 Gateway Time-out</h1></center>
</body>
</html>`,
    related: [502, 408, 524, 503],
    compare: [
      '504 vs 502: a [502](/http-status/502/) means the upstream answered with garbage or closed the connection; a 504 means it did not answer in time. A crashed backend gives 502, a hung one 504.',
      '504 vs 408: a [408](/http-status/408/) blames a slow client for not finishing its request, while a 504 blames a slow server behind the gateway. Behind Cloudflare, an origin slower than Cloudflare\'s limit produces a 524 rather than a 504.',
    ],
    tools: ['dns-lookup', 'what-is-my-ip', 'unix-timestamp-converter'],
  },
  {
    code: 505,
    name: 'HTTP Version Not Supported',
    kind: 'official',
    source: 'RFC 9110 §15.6.6',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc9110#section-15.6.6',
    short: 'The server will not handle the HTTP major version used in the request',
    answer:
      'A 505 means the server does not support, or refuses to use, the major HTTP version the request was sent with.',
    description:
      'HTTP 505 HTTP Version Not Supported means the server rejects the request\'s HTTP major version. Why malformed request lines and hand-built clients usually cause it.',
    meaning: [
      'RFC 9110 §15.6.6 defines 505 HTTP Version Not Supported as the server not supporting, or refusing to support, the major version of HTTP used in the request. The response should describe why that version is not supported and which protocols the server does support.',
      'Real clients rarely trigger it, because browsers and libraries move between HTTP/1.1, HTTP/2 and HTTP/3 through TLS ALPN and `Alt-Svc` rather than by sending an unknown version in a request line. A 505 more often points to a broken request line: a script that writes the version incorrectly, a path containing an unencoded space so the server reads part of the URL as the version, or a scanner sending `HTTP/3.0` over plain TCP.',
    ],
    cache: 'No.',
    retry: 'Yes, with a supported version, normally HTTP/1.1, and a correctly formed request line.',
    headers: [
      {
        name: 'Alt-Svc',
        note: 'Advertises alternative protocols such as HTTP/3 on normal responses. It is the proper way to move clients to another version, rather than a 505.',
      },
    ],
    fixHeading: 'Fixing a 505',
    owner: [
      'Print the exact request line your client sends (`curl -v` shows it) and look for spaces in the path; encode them as `%20`, which the [URL encoder](/tools/url-encoder-decoder/) does for you.',
      'A hand-written HTTP client must send exactly `HTTP/1.1` or `HTTP/1.0` in the request line. The protocol name is case-sensitive, so `http/1.1` is invalid.',
      'To offer newer versions, enable HTTP/2 and HTTP/3 on the server and let ALPN and `Alt-Svc` move clients over.',
    ],
    example: `HTTP/1.1 505 HTTP Version Not Supported
Date: Wed, 11 Nov 2026 07:07:07 GMT
Content-Type: text/plain
Connection: close

This server speaks HTTP/1.0 and HTTP/1.1 over TCP, and HTTP/2 via TLS ALPN.`,
    related: [426, 400, 101],
    compare: [
      '505 vs 426: a [426](/http-status/426/) asks the client to switch to a protocol it names, while a 505 rejects the HTTP version that was used. Both are rare compared with [400](/http-status/400/), which most servers send for any malformed request line.',
    ],
    tools: ['url-encoder-decoder', 'dns-lookup', 'what-is-my-ip'],
  },
  {
    code: 506,
    name: 'Variant Also Negotiates',
    kind: 'official',
    source: 'RFC 2295 §8.1',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc2295#section-8.1',
    short: 'Server misconfiguration: a negotiated variant tries to negotiate again',
    answer:
      'A 506 means the server\'s content negotiation is misconfigured: the variant it picked is itself set up to negotiate, a loop the server refuses to follow.',
    description:
      'HTTP 506 Variant Also Negotiates is a rare server misconfiguration from RFC 2295 transparent content negotiation. What it means and how Apache type maps cause it.',
    meaning: [
      'RFC 2295 §8.1 defines 506 Variant Also Negotiates as an internal configuration error: the chosen variant resource is configured to engage in transparent content negotiation itself, so it is not a proper end point of the negotiation. RFC 2295 is an experimental specification from 1998 that let a server describe every variant of a resource, by language or format, and let the client choose.',
      'Almost nothing uses transparent negotiation today, which makes 506 one of the rarest codes. Where it does appear, the source is usually Apache\'s mod_negotiation with a type map (a `.var` file) whose variant points at another negotiable resource, or `MultiViews` combined with a type map so that negotiation recurses.',
    ],
    cache: 'No.',
    retry: 'No. The fault is in the server configuration, and every request for that resource fails until it is corrected.',
    headers: [
      {
        name: 'Alternates',
        note: 'The RFC 2295 header listing the variants of a negotiable resource. A variant named there must not carry an `Alternates` list of its own.',
      },
    ],
    fixHeading: 'Fixing a 506',
    owner: [
      'In Apache, open the type map for the failing URL and make sure every `URI:` entry names a concrete file, not another `.var` map or a name that MultiViews negotiates.',
      'If you do not need transparent negotiation, remove `MultiViews` from `Options` for that directory and serve explicit URLs per language or format.',
    ],
    example: `HTTP/1.1 506 Variant Also Negotiates
Date: Fri, 04 Dec 2026 04:04:04 GMT
Content-Type: text/html; charset=iso-8859-1

<h1>Variant Also Negotiates</h1>
<p>A variant for the requested resource /guide is itself a negotiable resource. This indicates a configuration error.</p>`,
    related: [300, 406, 508],
    compare: [
      '506 vs 300: in transparent negotiation a server can list its variants with [300 Multiple Choices](/http-status/300/) and let the client pick; 506 is what happens when one of those variants turns out to be another list. [508](/http-status/508/) is the WebDAV relative, a loop found while walking bindings.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'dns-lookup'],
  },
  {
    code: 507,
    name: 'Insufficient Storage',
    kind: 'official',
    source: 'RFC 4918 §11.5',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc4918#section-11.5',
    short: 'WebDAV: the server has no room left to store what the request needs',
    answer:
      'A 507 means the server could not complete the request because it has run out of space to store the data, often a full disk or a used-up account quota.',
    description:
      'HTTP 507 Insufficient Storage means the server has no space to store the request\'s data. Why WebDAV, Nextcloud and file-sync quotas trigger it, and how to fix it.',
    meaning: [
      'RFC 4918 §11.5 says a 507 Insufficient Storage response means the method failed because the server is unable to store the representation needed to complete the request. The condition is considered temporary, and if the request came from a user action it must not be repeated until the user asks again.',
      'Defined for WebDAV, it is used by the file-sync and storage services built on it. Nextcloud returns 507 when an upload would take a user over their quota, and other WebDAV servers send it when the disk beneath them fills. Some non-WebDAV APIs borrow it for storage quota errors as well.',
    ],
    cache: 'No.',
    retry: 'Not automatically. Free space or raise the quota first; RFC 4918 says a user-initiated request must not be repeated without a new user action.',
    headers: [
      {
        name: 'Content-Type',
        note: 'WebDAV servers usually return an XML error body. Saying whether a quota or the physical disk is full saves the user guessing.',
      },
    ],
    visitor: [
      'Delete files or empty the trash in the service you are uploading to, or ask its administrator for more space. Deleted files and old versions can count toward the limit in some sync services.',
    ],
    owner: [
      'Check free space wherever the server writes, including temporary upload directories: `df -h` for bytes and `df -i` for inodes, since running out of inodes fills a disk that still shows free bytes.',
      'In Nextcloud, check the user\'s quota under Users, and clear trash and old versions with `occ trashbin:cleanup` and `occ versions:cleanup` if they have grown large.',
    ],
    example: `HTTP/1.1 507 Insufficient Storage
Date: Thu, 05 Nov 2026 13:31:31 GMT
Content-Type: application/xml; charset=utf-8

<?xml version="1.0" encoding="utf-8"?>
<d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns"><s:exception>Sabre\\DAV\\Exception\\InsufficientStorage</s:exception><s:message>Quota of 10 GB exceeded</s:message></d:error>`,
    related: [413, 500, 423],
    compare: [
      '507 vs 413: a [413](/http-status/413/) rejects a request for being bigger than the server will ever accept, whereas a 507 would accept it if there were room. Clearing space fixes a 507 and never a 413.',
    ],
    tools: ['image-compressor', 'split-pdf', 'hash-generator'],
  },
  {
    code: 508,
    name: 'Loop Detected',
    kind: 'official',
    source: 'RFC 5842 §7.2',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc5842#section-7.2',
    short: 'WebDAV: the server found an infinite loop while processing a Depth: infinity request',
    answer:
      'A 508 means the server stopped an operation because it found an infinite loop, typically WebDAV bindings that point back into themselves; some shared hosts reuse the number for resource limits.',
    description:
      'HTTP 508 Loop Detected stops a WebDAV request caught in an infinite binding loop. Also why shared hosts show 508 Resource Limit Is Reached, and how to fix that.',
    meaning: [
      'RFC 5842 §7.2 defines 508 Loop Detected as the server terminating an operation because it met an infinite loop while processing a request with `Depth: infinity`, and it means the whole operation failed. RFC 5842 lets a WebDAV collection contain bindings, extra names for the same resource much like hard links, and a binding can point to a collection that contains the binding itself. Walking that tree for `PROPFIND`, `COPY` or `DELETE` would never end, so the server detects the cycle and gives up.',
      'Most people who see 508 are not using WebDAV at all. Shared hosts running CloudLinux show "508 Resource Limit Is Reached" when an account exceeds its limit on concurrent processes or other resources. That is an unofficial reuse of the number with a different meaning.',
    ],
    cache: 'No.',
    retry: 'For a WebDAV loop, not until the bindings change. For a shared-hosting resource limit, yes, once traffic or the stuck processes die down.',
    headers: [
      {
        name: 'Depth',
        note: 'The WebDAV request header that makes loops possible; `Depth: infinity` asks the server to visit every descendant.',
      },
    ],
    visitor: [
      'On a site hosted on shared hosting, "508 Resource Limit Is Reached" means the site is getting more traffic than its plan allows. Try again in a few minutes.',
    ],
    owner: [
      'For WebDAV, avoid `Depth: infinity` where you can and walk the tree one level at a time; many servers refuse infinite-depth `PROPFIND` anyway.',
      'For the CloudLinux variant, open the hosting panel\'s resource usage page to see which limit was hit. Slow PHP requests that hold processes open, aggressive crawlers and missing page caching are the usual causes, and fixing them often helps more than a bigger plan.',
    ],
    example: `HTTP/1.1 508 Loop Detected
Date: Tue, 10 Nov 2026 18:18:18 GMT
Content-Type: text/plain; charset=utf-8

Loop detected at /shared/projects/archive/projects/ while processing Depth: infinity.`,
    related: [208, 207, 506],
    compare: [
      '508 vs 208: both come from RFC 5842. [208 Already Reported](/http-status/208/) lets a server mention a resource reached through a second binding only once inside a multistatus reply, which is how a well-behaved server copes with repeated paths; 508 is for repetition that would never end.',
    ],
    tools: ['what-is-my-ip', 'dns-lookup', 'url-encoder-decoder'],
  },
  {
    code: 510,
    name: 'Not Extended',
    kind: 'official',
    state: 'obsolete',
    source: 'RFC 2774 §7 (now Historic)',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc2774#section-7',
    short: 'Obsolete: the request lacked an extension declaration the server required',
    answer:
      'A 510 means the server required an HTTP extension that the request did not declare; it comes from an experimental framework that was never widely used and is now marked obsolete.',
    description:
      'HTTP 510 Not Extended came from RFC 2774\'s HTTP Extension Framework, now historic and marked obsoleted by IANA. What it meant, and what to use in its place today.',
    meaning: [
      'RFC 2774 §7 defines 510 Not Extended as the policy for accessing the resource not being met in the request, with the server expected to send back everything the client needs to issue an extended request. The framework, published in 2000, let a client declare mandatory extensions by URI in `Man` and `Opt` headers and mark a request as extended with an `M-` method prefix, as in `M-GET`.',
      'It never caught on. The IETF later moved RFC 2774 to Historic status along with several other unused HTTP experiments, and the IANA registry now lists 510 as obsoleted. New software should not send it.',
    ],
    cache: 'No.',
    retry: 'Only with the extension declarations the server asked for, which almost no modern client can produce.',
    headers: [
      {
        name: 'Man',
        note: 'The RFC 2774 request header that declares a mandatory extension by URI, together with a namespace prefix for that extension\'s own headers.',
      },
    ],
    fixHeading: 'If you meet a 510',
    owner: [
      'Treat it as a sign of very old or unusual middleware, and find which component sends it, since mainstream servers do not.',
      'For a modern API that needs clients to opt in to a feature, use ordinary headers or versioned URLs, and answer 400 or 403 with a clear message when the opt-in is missing.',
    ],
    example: `HTTP/1.1 510 Not Extended
Date: Fri, 06 Nov 2026 22:22:22 GMT
Content-Type: text/plain

This resource requires the extension http://example.org/ext/audit; declare it with a Man header.`,
    related: [426, 501, 400],
    compare: [
      '510 vs 426: both told the client to do something extra before the server would cooperate. [426](/http-status/426/) survives and names a protocol in `Upgrade`, while 510 relied on an extension mechanism that has been retired. For an unsupported feature in general, [501](/http-status/501/) is the living alternative.',
    ],
    tools: ['url-encoder-decoder', 'json-formatter', 'base64-encoder-decoder'],
  },
  {
    code: 511,
    name: 'Network Authentication Required',
    kind: 'official',
    source: 'RFC 6585 §6',
    sourceUrl: 'https://www.rfc-editor.org/rfc/rfc6585#section-6',
    short: 'A captive portal requires you to sign in to the network before browsing',
    answer:
      'A 511 means the network you are on, such as hotel or airport Wi-Fi, wants you to sign in or accept its terms before it lets your traffic through.',
    description:
      'HTTP 511 Network Authentication Required comes from captive portals on hotel, airport and café Wi-Fi. Why it appears and how to reach the login page.',
    meaning: [
      'RFC 6585 §6 defines 511 Network Authentication Required as the client needing to authenticate to gain network access. It is meant for intercepting proxies that control access to a network, not for origin servers. The response should link to a page where the user can sign in, but should not contain the login form itself, because the browser would show that form as if it came from the site originally requested.',
      'In practice most captive portals still hijack requests with redirects or fake pages, the very confusion 511 was designed to avoid. Operating systems work around it by probing a known URL when they join a network (Android expects a 204 from its connectivity check), and newer networks can announce the portal directly through DHCP and router advertisements (RFC 8910) together with the Captive Portal API (RFC 8908).',
    ],
    cache: 'No. RFC 6585 §6 forbids caching a 511, so the portal\'s reply never replaces the real site in any cache.',
    retry: 'Yes, after signing in to the network; the original request then goes through unchanged.',
    headers: [
      {
        name: 'Content-Type',
        note: 'Usually `text/html`: a short page with a link to the portal\'s login form, rather than the form itself.',
      },
    ],
    visitor: [
      'Open any plain `http://` address, or the network\'s login page if you know it, to bring up the sign-in screen. HTTPS sites cannot be intercepted cleanly, which is why they show certificate warnings on captive networks instead.',
      'If the login page never appears, forget the Wi-Fi network and join it again so the device repeats its captive portal check.',
      'Switch off a VPN or custom DNS such as 1.1.1.1 until you have signed in, since some portals only work with their own DNS server.',
    ],
    owner: [
      'Send 511 from the intercepting proxy, never from an origin server, with a body that links to the login page.',
      'Advertise the portal with the RFC 8910 option in DHCP and router advertisements and serve the RFC 8908 API, so devices can show the sign-in screen without guessing.',
    ],
    example: `HTTP/1.1 511 Network Authentication Required
Date: Mon, 07 Dec 2026 07:45:12 GMT
Content-Type: text/html; charset=utf-8
Cache-Control: no-store

<!doctype html>
<title>Sign in to Harbourside Hotel Wi-Fi</title>
<p>Accept the terms at <a href="https://portal.harbourside.example/login">the guest network page</a> to get online.</p>`,
    related: [407, 401, 403],
    compare: [
      '511 vs 407: both mean something between you and the site wants credentials. A [407](/http-status/407/) comes from a configured proxy and uses an HTTP challenge; a 511 comes from a captive portal and points to a web login page. Neither concerns your account on the site you were trying to reach, which would answer [401](/http-status/401/).',
    ],
    tools: ['what-is-my-ip', 'dns-lookup', 'webrtc-leak-test'],
  },
  {
    code: 520,
    name: 'Web Server Returned an Unknown Error',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 520',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-520/',
    short: 'Cloudflare: the origin returned an empty, malformed or unexpected response',
    answer:
      'A 520 means Cloudflare reached the site\'s origin server but got back something it could not use, such as an empty or malformed response or a dropped connection.',
    title: 'Cloudflare Error 520: Causes and How to Fix It',
    description:
      'Cloudflare error 520 means the origin sent an empty, invalid or unexpected reply. Common causes, including crashes, 128 KB headers and HTTP/2, and how to fix them.',
    meaning: [
      'Cloudflare\'s documentation describes 520 as its catch-all for unexpected origin behaviour: the origin web server returned an empty, unknown or unexpected response to Cloudflare. It is Cloudflare\'s own code rather than part of HTTP, and the failure sits between Cloudflare\'s edge and your server; the visitor\'s connection to Cloudflare is fine.',
      'Cloudflare lists the usual causes: an origin that crashed or is misconfigured (it notes that 520s are prevalent with PHP applications that crash the web server); a firewall or security plugin at the origin blocking Cloudflare\'s addresses; response headers larger than 128 KB, often from excessive cookies; an empty response with no status code or body; missing headers or improper error responses; incorrect HTTP/2 configuration at the origin; and Authenticated Origin Pulls switched on while the origin is not set up to accept client certificates.',
      'Diagnose from both sides. In Cloudflare\'s request logs, an `OriginResponseStatus` of 0 with a cache status of miss or expired means Cloudflare tried the origin and got no response. Origin Analytics can also reveal requests where the origin returned 200 but Cloudflare served 520, which points to a malformed response.',
    ],
    cache: 'No. Cloudflare generates it for one failed fetch from the origin.',
    retry: 'A retry may succeed if the origin crash was momentary; persistent 520s need a fix at the origin.',
    headers: [
      {
        name: 'CF-Ray',
        note: 'The Ray ID in this header and at the foot of the error page identifies the request in Cloudflare\'s logs. Include it in any support ticket.',
      },
      {
        name: 'Set-Cookie',
        note: 'On the origin\'s responses, the usual reason headers pass the 128 KB limit. Trim the cookies the application sets.',
      },
    ],
    visitor: [
      'Reload after a minute. A 520 is a problem between Cloudflare and the website\'s server; your browser and connection are working.',
      'If it persists, give the site owner the time, the URL and the Ray ID printed at the bottom of the error page.',
    ],
    owner: [
      'As a quick test, set the DNS record to DNS only (grey cloud) or pause Cloudflare. If the site then fails or misbehaves when reached directly, the problem is entirely at the origin.',
      'Check the origin\'s error logs at the time of the 520 for crashes, segfaults or fatal PHP errors, and make sure the server sends a real status line and headers even when the application fails.',
      'Allow every Cloudflare IP range, published at cloudflare.com/ips, in the origin firewall, `.htaccess` rules and security plugins.',
      'Measure the size of response headers and cut cookies to stay well under 128 KB.',
      'If the origin accepts HTTP/2 but handles it badly, turn off the HTTP/2 to Origin option in Cloudflare\'s Speed settings.',
      'If you enabled Authenticated Origin Pulls, configure the origin to request and accept Cloudflare\'s client certificate, or switch the feature off.',
      'For a support case, collect the full URLs, the Ray IDs, the output of `/cdn-cgi/trace` on your domain, and two HAR files, one with Cloudflare enabled and one with it paused.',
    ],
    example: `HTTP/2 520
date: Fri, 18 Dec 2026 01:20:33 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8f2a61c0bd3e5a17-SYD

<!DOCTYPE html>
<title>example.com | 520: Web server is returning an unknown error</title>`,
    related: [502, 521, 522, 500],
    compare: [
      '520 vs 502: both mean the server behind a proxy answered badly. A [502](/http-status/502/) is the standard code any gateway can send; 520 is Cloudflare\'s own, used when its edge cannot classify the failure as one of its more specific 52x codes.',
      '520 vs 521 and 522: had the origin refused the connection outright, Cloudflare would show [521](/http-status/521/); had it never completed the TCP handshake, [522](/http-status/522/). A 520 means a connection happened and the reply was the problem.',
    ],
    tools: ['dns-lookup', 'what-is-my-ip', 'whois-lookup'],
  },
  {
    code: 521,
    name: 'Web Server Is Down',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 521',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-521/',
    short: 'Cloudflare: the origin refused the connection, so Cloudflare could not reach the site',
    answer:
      'A 521 means Cloudflare tried to connect to the site\'s origin server and the connection was refused, because the web server is offline or is blocking Cloudflare.',
    title: 'Cloudflare Error 521 Web Server Is Down: Fixes',
    description:
      'Cloudflare error 521 means the origin refused Cloudflare\'s connection. Why a stopped web server, blocked Cloudflare IPs or wrong ports cause it, and how to fix it.',
    meaning: [
      'Cloudflare\'s documentation says error 521 occurs when the origin web server refuses connections from Cloudflare. In TCP terms the origin answered the connection attempt with a reset instead of accepting it, which is what a host does when nothing listens on the port or a firewall rejects the traffic.',
      'Cloudflare names two causes: an origin web server application that is offline, and Cloudflare requests being blocked, since security software at the origin may reject legitimate connections from some Cloudflare addresses. The port matters too. In Flexible SSL/TLS mode Cloudflare connects to the origin over HTTP on port 80; in Full or Full (strict) it connects on port 443, so a server listening only on port 80 refuses every request once the mode is changed.',
      'Because a refusal is immediate, a 521 appears quickly. A firewall that silently drops packets rather than rejecting them produces a slow [522](/http-status/522/) instead.',
    ],
    cache: 'No.',
    retry: 'Retrying achieves nothing until the web server is running and reachable from Cloudflare.',
    headers: [
      {
        name: 'CF-Ray',
        note: 'Ties the failure to a Cloudflare data centre and moment, which you can then compare with the origin\'s firewall and service logs.',
      },
    ],
    visitor: [
      'The website\'s server is down or refusing Cloudflare, and there is nothing to fix on your device. Try again later.',
      'If several unrelated sites show it at once, check Cloudflare\'s status page, although a 521 is almost always one site\'s own problem.',
    ],
    owner: [
      'Confirm the web server is running and listening: `systemctl status nginx` (or apache2, httpd), then `ss -ltnp` to see which ports have listeners.',
      'Check the origin\'s logs for crashes or out-of-memory kills around the time of the 521s.',
      'Put Cloudflare\'s published ranges (cloudflare.com/ips) on the allow list in iptables, ufw, the hosting provider\'s firewall and any security plugin. A fail2ban jail that bans one Cloudflare address breaks the site for every visitor routed through it.',
      'Match the SSL/TLS mode to what the origin serves: port 80 for Flexible, port 443 with a certificate for Full and Full (strict). Installing a Cloudflare Origin CA certificate is the easiest way to support the stricter modes.',
      'After moving hosts, check that the A or AAAA record in Cloudflare points at the new server, not at an old machine that no longer runs the site.',
    ],
    example: `HTTP/2 521
date: Wed, 16 Dec 2026 09:58:14 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8f1d07a9e44c2b6e-LHR

<!DOCTYPE html>
<title>shop.example.com | 521: Web server is down</title>`,
    related: [522, 523, 502],
    compare: [
      '521 vs 522: the difference is how the origin failed. In a 521 it actively refused, so the error is quick; in a [522](/http-status/522/) it never answered and Cloudflare timed out. A [523](/http-status/523/) means Cloudflare could not even find a route to the origin\'s address.',
    ],
    tools: ['dns-lookup', 'what-is-my-ip', 'subnet-calculator'],
  },
  {
    code: 522,
    name: 'Connection Timed Out',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 522',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-522/',
    short: 'Cloudflare: the origin did not complete the TCP connection or answer it in time',
    answer:
      'A 522 means Cloudflare gave up waiting while opening a connection to the website\'s origin server, because the server did not answer the attempt or went silent right after it.',
    title: 'Cloudflare Error 522 Connection Timed Out: Fixes',
    description:
      'Cloudflare error 522 means Cloudflare timed out connecting to the origin. The 19-second and 90-second limits, firewall and origin IP causes, and how to fix each one.',
    meaning: [
      'Cloudflare\'s documentation says 522 occurs when Cloudflare times out contacting the origin web server, and that two different timeouts can cause it. Before the TCP connection exists, Cloudflare waits 19 seconds for a SYN+ACK after sending a SYN, resending the SYN at intervals of 1, 1, 1, 1, 1, 2, 4 and 8 seconds. Once the connection is established, it waits 90 seconds for any data above the TCP layer, such as the Server Hello of a TLS handshake.',
      'The most common cause, according to Cloudflare, is a firewall or rate limit at the origin dropping Cloudflare\'s traffic. Others are an overloaded or offline origin, keepalives disabled on the origin, an origin IP address in Cloudflare DNS that no longer matches the server, and packet loss on the origin\'s network. There are platform variants as well: a Worker on a Custom Domain that fetches its own hostname gets a 522, and so does an Origin Rule that resolves to a reserved address such as `192.0.2.0`.',
    ],
    cache: 'No.',
    retry: 'A retry can succeed if the origin was briefly overloaded; a firewall block or a wrong IP address fails every time.',
    headers: [
      {
        name: 'CF-Ray',
        note: 'Use it to locate the request in Cloudflare analytics, then line up its timestamp with the origin\'s firewall drop counters.',
      },
    ],
    visitor: [
      'Wait a few minutes and reload. The site\'s server is not answering Cloudflare, which is outside your control.',
      'If the error lasts, report the Ray ID and the time to the site owner.',
    ],
    owner: [
      'Have the host allow all Cloudflare IP ranges in `.htaccess`, iptables and any network firewall. Firewalls that silently drop rather than reject are the classic 522 cause, and a ban on one Cloudflare address affects every visitor routed through that data centre.',
      'Verify the origin address: the A or AAAA record in Cloudflare DNS must match the IP your hosting provider currently assigns. After a migration the old address often lingers in the record; a [DNS lookup](/tools/dns-lookup/) with the record set to DNS only shows what it resolves to.',
      'Check origin health, including CPU, memory and connection limits. A server at its maximum number of connections stops accepting new ones, which looks exactly like a firewall drop from outside.',
      'Enable keepalives on the origin web server, as Cloudflare recommends, so connections are reused rather than opened for every request.',
      'For Cloudflare Pages, confirm the custom domain is set up and its CNAME points at the Pages domain. For Workers on Custom Domains, do not fetch the Worker\'s own hostname; route to another hostname or enable the `global_fetch_strictly_public` compatibility flag.',
      'Look for TCP connection failures in Origin Analytics. If the problem continues, collect an MTR or traceroute from the origin to a Cloudflare IP that recently connected and send it to Cloudflare support with your host\'s findings.',
    ],
    example: `HTTP/2 522
date: Mon, 14 Dec 2026 12:47:31 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8f0b3c55a1d27e94-SIN

<!DOCTYPE html>
<title>blog.example.org | 522: Connection timed out</title>`,
    related: [524, 521, 504, 523],
    compare: [
      '522 vs 524: a 522 happens while Cloudflare is still connecting or waiting for the first bytes, while a [524](/http-status/524/) happens after the origin accepted the request and then took longer than 125 seconds to respond. A 522 points at networking and firewalls, a 524 at slow application code.',
      '522 vs 521: a [521](/http-status/521/) is a refused connection and arrives fast; a 522 is silence and takes at least 19 seconds. Outside Cloudflare, the generic equivalent of both is a [504](/http-status/504/) from whatever proxy sits in front.',
    ],
    tools: ['dns-lookup', 'what-is-my-ip', 'subnet-calculator'],
  },
  {
    code: 523,
    name: 'Origin Is Unreachable',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 523',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-523/',
    short: 'Cloudflare: there is no working network route to the origin server\'s address',
    answer:
      'A 523 means Cloudflare could not reach the site\'s origin server at all, because there is no working network route to the address in its DNS settings.',
    title: 'Cloudflare Error 523 Origin Is Unreachable: Fixes',
    description:
      'Cloudflare error 523 means no network route reaches the origin. How wrong DNS records, routing faults and AWS route tables cause it, and the steps to fix each one.',
    meaning: [
      'Cloudflare\'s documentation says 523 occurs when Cloudflare cannot contact the origin web server, typically because a network device between Cloudflare and the origin has no route to the origin\'s IP address. The packets do not reach a server that refuses them (521) or ignores them (522); they have nowhere to go.',
      'Cloudflare calls out a cloud-specific trap: an overly broad route in an AWS VPC route table, such as `172.0.0.0/8` pointed at a private destination, also captures `172.64.0.0/13`, a range Cloudflare uses, so replies to Cloudflare never leave the VPC. A wrong origin address in the A or AAAA record, such as one belonging to a decommissioned server or a private range, has the same effect.',
    ],
    cache: 'No.',
    retry: 'Not until routing or DNS is corrected; a retry follows the same broken path.',
    headers: [
      {
        name: 'CF-Ray',
        note: 'Its suffix names the Cloudflare data centre that failed to route to your origin, useful when the fault affects only some regions.',
      },
    ],
    visitor: [
      'This is a network fault between Cloudflare and the website. Wait and try later, or let the owner know.',
    ],
    owner: [
      'Check the A and AAAA records in Cloudflare DNS and make sure they hold the origin\'s current public address. The [subnet calculator](/tools/subnet-calculator/) shows at a glance whether an address sits in a private range such as 10.0.0.0/8 or 192.168.0.0/16, which Cloudflare can never reach.',
      'On AWS, review VPC route tables and make sure nothing sends `172.64.0.0/13` towards a private destination. If a broad route has to stay, add a more specific route for that range to the Internet Gateway.',
      'Troubleshoot routing between the origin and the internet, and ask the host to run an MTR or traceroute towards a Cloudflare address that normally connects, picked from the origin\'s logs.',
    ],
    example: `HTTP/2 523
date: Sat, 05 Dec 2026 05:23:00 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8eb47d21f09c3a58-FRA

<!DOCTYPE html>
<title>api.example.net | 523: Origin is unreachable</title>`,
    related: [522, 521, 530],
    compare: [
      '523 vs 522: in a [522](/http-status/522/) the packets reach the origin\'s network but nothing answers in time, while in a 523 there is no route at all. If Cloudflare cannot even resolve the origin\'s hostname, it shows [530](/http-status/530/) with error 1016 instead.',
      '523 vs 521: a [521](/http-status/521/) proves the origin is reachable, since something there actively refused the connection. A 523 never gets that far, which is why the fix lies in DNS records and routing tables rather than in the web server.',
    ],
    tools: ['subnet-calculator', 'dns-lookup', 'whois-lookup'],
  },
  {
    code: 524,
    name: 'A Timeout Occurred',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 524',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/',
    short: 'Cloudflare: the origin accepted the request but sent no response within 125 seconds',
    answer:
      'A 524 means Cloudflare connected to the site\'s origin server, but the server took too long to send a response, more than 125 seconds by default, so Cloudflare gave up.',
    title: 'Cloudflare Error 524 A Timeout Occurred: Fixes',
    description:
      'Cloudflare error 524 means the origin took over 125 seconds to respond. Why slow requests hit the limit, Enterprise timeout options, and fixes such as polling.',
    meaning: [
      'Cloudflare\'s documentation says 524 means Cloudflare connected to the origin, but the origin did not send a response within the default Proxy Read Timeout of 125 seconds. Unlike [522](/http-status/522/), the TCP connection and request were fine; the application was too slow to answer. A separate 30-second Proxy Write Timeout (6.5 seconds for Cloudflare Images) also produces a 524 when sending the request to the origin does not complete in time, and that one cannot be adjusted.',
      'Typical culprits are large database queries, report or export generation, video processing and other long-running work done inside a single request, plus origins that are overloaded or short of resources. Enterprise customers can raise the read timeout to as much as 6,000 seconds, with a Cache Rule using the Proxy Read Timeout setting or the `proxy_read_timeout` zone setting through the API. Other plans have to make requests finish faster.',
      'The application usually keeps running after the 524. The visitor sees an error while the origin completes the work, which is how duplicate orders and double-sent emails happen when people retry.',
    ],
    cache: 'No.',
    retry: 'A request that takes over two minutes will time out again. Make the work faster or asynchronous first, and be wary of retrying writes that may already have completed.',
    headers: [
      {
        name: 'CF-Ray',
        note: 'Match it against Origin Analytics or the origin\'s access logs to find the slow endpoint and how long it actually ran.',
      },
    ],
    visitor: [
      'If the page was doing something like a payment or an export, do not resubmit straight away; the server may still be finishing it. Check for a confirmation first.',
      'For ordinary pages, reload later; the site\'s server is under strain.',
    ],
    owner: [
      'Log response times at the origin and look for requests approaching 125 seconds. Cloudflare suggests watching P95 response times in Origin Analytics to catch slow endpoints before they reach the limit.',
      'Move long work out of the request: start a background job, return [202 Accepted](/http-status/202/) with a status URL, and let the client poll, the pattern Cloudflare recommends for large HTTP processes.',
      'Serve unavoidably long requests, such as big exports, from a DNS-only (grey-clouded) subdomain that bypasses the proxy.',
      'On Enterprise, raise the timeout with a Cache Rule (the content must be eligible for caching for the rule to apply, though it need not actually be cached) or with `proxy_read_timeout`. Cloudflare notes it may answer about a second after the configured value, so set one second more than you need, such as 126.',
      'Keep your own timeouts consistent: an nginx `proxy_read_timeout` or PHP `max_execution_time` above 125 seconds is wasted behind Cloudflare\'s default.',
    ],
    example: `HTTP/2 524
date: Wed, 09 Dec 2026 10:30:58 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8ec92e7f5d0b4413-IAD

<!DOCTYPE html>
<title>reports.example.com | 524: A timeout occurred</title>`,
    related: [522, 504, 408],
    compare: [
      '524 vs 504: both are gateway timeouts, but 524 is Cloudflare\'s own with a 125-second default, while a [504](/http-status/504/) comes from any proxy, often your own nginx or load balancer with a 60-second limit. With nginx at the origin, a request that takes 90 seconds ends in a 504 from nginx that Cloudflare passes through, not a 524.',
      '524 vs 522: a [522](/http-status/522/) is a failure to connect or to receive the first data, which points at networking; a 524 is an application that accepted the request and never finished.',
    ],
    tools: ['dns-lookup', 'unix-timestamp-converter', 'what-is-my-ip'],
  },
  {
    code: 525,
    name: 'SSL Handshake Failed',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 525',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-525/',
    short: 'Cloudflare: the TLS handshake between Cloudflare and the origin failed',
    answer:
      'A 525 means Cloudflare could not complete a secure TLS handshake with the site\'s origin server, so it could not request the page over HTTPS.',
    title: 'Cloudflare Error 525 SSL Handshake Failed: Fixes',
    description:
      'Cloudflare error 525 means the TLS handshake with the origin failed. SNI, cipher and protocol mismatches in Full and Full (strict) modes, and how to fix each cause.',
    meaning: [
      'Cloudflare\'s documentation says 525 occurs when the TLS handshake between Cloudflare and the origin web server fails, in the Full, Full (strict) and Strict (SSL-Only Origin Pull) modes where Cloudflare connects to the origin over HTTPS. Even in Flexible mode, requests on other HTTPS ports such as 8443 go to the origin over HTTPS and can return 525.',
      'The listed causes: the origin stops the handshake before sending a certificate; it does not accept the hostname Cloudflare sends through SNI; Cloudflare and the origin share no TLS version, cipher suite or key exchange group; or post-quantum or FIPS requirements for origin connections leave a TLS 1.3 handshake with no common group. Before TLS 1.3, FIPS also requires ECDHE, so static RSA key exchange does not qualify.',
      'A certificate that is presented but fails validation is a different error: in the strict modes that produces [526](/http-status/526/), not 525.',
    ],
    cache: 'No.',
    retry: 'Not until the origin\'s TLS configuration is fixed; every handshake fails the same way.',
    headers: [
      {
        name: 'CF-Ray',
        note: 'Note it with the exact time, then search the origin\'s TLS or error logs for a handshake failure in that same second.',
      },
    ],
    visitor: [
      'This is an encryption fault between Cloudflare and the website\'s server, not in your browser or device. Try again later.',
    ],
    owner: [
      'Compare the time of the 525 with TLS errors in the origin\'s logs. In Origin Analytics, an `originResponseStatus` of 0 can indicate failed TLS negotiation.',
      'Make sure the origin presents a certificate for the hostname Cloudflare requests through SNI. If it has none, install a free Cloudflare Origin CA certificate for that hostname.',
      'Align protocols: confirm the origin supports TLS 1.2 or 1.3 with modern ECDHE cipher suites. `openssl s_client -connect 203.0.113.10:443 -servername www.example.com` shows what the origin negotiates for a given SNI name.',
      'If you set post-quantum or FIPS requirements, either configure the origin to meet them or clear the incompatible requirement under SSL/TLS > Overview > Configure > Origin connection & post-quantum encryption.',
      'For intermittent 525s, enable TLS logging in Apache or raise the nginx error log level to `info`, where handshake failures are recorded.',
    ],
    example: `HTTP/2 525
date: Tue, 01 Dec 2026 16:45:09 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8e8f19b7c64d0a32-AMS

<!DOCTYPE html>
<title>www.example.com | 525: SSL handshake failed</title>`,
    related: [526, 521, 495],
    compare: [
      '525 vs 526: in a 525 the handshake never completes, so Cloudflare does not get as far as judging the certificate; in a [526](/http-status/526/) the handshake works but the certificate fails validation under Full (strict). A refused connection is a [521](/http-status/521/) instead.',
    ],
    tools: ['dns-lookup', 'hash-generator', 'what-is-my-ip'],
  },
  {
    code: 526,
    name: 'Invalid SSL Certificate',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 526',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-526/',
    short: 'Cloudflare: the origin\'s certificate failed validation under Full (strict) mode',
    answer:
      'A 526 means Cloudflare could not validate the SSL certificate on the site\'s origin server, and the site\'s settings require a valid one.',
    title: 'Cloudflare Error 526 Invalid SSL Certificate: Fixes',
    description:
      'Cloudflare error 526 means the origin\'s certificate failed validation in Full (strict) mode. Expired, self-signed and mismatched certificates, and how to fix them.',
    meaning: [
      'Cloudflare\'s documentation says 526 occurs when two things are true: Cloudflare cannot validate the SSL certificate on the origin web server, and the zone\'s SSL/TLS mode is Full (strict). In Full mode Cloudflare encrypts the connection without checking the certificate, so the same origin would load; strict mode exists precisely to refuse an origin whose identity cannot be verified.',
      'Cloudflare lists what must hold: the certificate is not expired or revoked, it is signed by a certificate authority rather than self-signed, the requested domain appears in its Common Name or Subject Alternative Name, the origin serves the full chain including intermediate certificates, and the origin accepts connections on port 443. A Let\'s Encrypt certificate that silently failed to renew, or an origin sending only the leaf certificate without its intermediate, are typical real-world causes.',
      'The same code appears in Cloudflare Zero Trust Gateway for untrusted or insecure origin connections, and Workers subrequests to non-proxied hostnames outside your zone always validate as if Full (strict) were set.',
    ],
    cache: 'No.',
    retry: 'Retrying does not help until a valid certificate is installed or the mode is changed.',
    headers: [],
    visitor: [
      'The website\'s server has a certificate problem that only the owner can fix; your own connection to Cloudflare is still encrypted. Try again later.',
    ],
    owner: [
      'Inspect the origin certificate directly: `openssl s_client -connect 198.51.100.24:443 -servername portal.example.com -showcerts` shows the expiry date, the names covered and whether intermediates are sent. You can also pause Cloudflare briefly and run the hostname through an external SSL checker.',
      'Install a Cloudflare Origin CA certificate on the origin. It is free, can be valid for up to 15 years and is trusted by Cloudflare in Full (strict) mode, although browsers do not trust it directly.',
      'If you must keep a self-signed certificate, add it to Cloudflare\'s Custom Origin Trust Store.',
      'Fix renewals: make sure certbot or your ACME client runs, reloads the web server afterwards, and installs a chain that includes the intermediate.',
      'As a stopgap, switching SSL/TLS to Full removes the validation check at the cost of no longer proving the origin\'s identity. Switch back once the certificate is fixed.',
      'For Workers fetching external non-proxied hostnames, make sure that origin\'s certificate is valid, or add it to the Custom Origin Trust Store and enable the `cots_on_external_fetch` compatibility flag.',
    ],
    example: `HTTP/2 526
date: Sun, 29 Nov 2026 08:26:26 GMT
content-type: text/html; charset=UTF-8
server: cloudflare
cf-ray: 8e7a4f03d2b9c6e1-NRT

<!DOCTYPE html>
<title>portal.example.com | 526: Invalid SSL certificate</title>`,
    related: [525, 495, 502],
    compare: [
      '526 vs 525: a [525](/http-status/525/) means no TLS session was ever established; a 526 means one was, but the certificate failed the checks Full (strict) requires. The nginx code [495](/http-status/495/) is the same idea facing the opposite way: a client certificate the server could not verify.',
    ],
    tools: ['hash-generator', 'unix-timestamp-converter', 'dns-lookup'],
  },
  {
    code: 530,
    name: 'Origin DNS or Tunnel Error',
    kind: 'unofficial',
    vendor: 'Cloudflare',
    source: 'Cloudflare docs: Error 530',
    sourceUrl: 'https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-530/',
    short: 'Cloudflare: the origin hostname could not be resolved; shown with error 1016 or 1033',
    answer:
      'A 530 means Cloudflare could not find the site\'s origin server, usually because the origin\'s hostname does not resolve (error 1016) or its Cloudflare Tunnel is down (error 1033).',
    title: 'Cloudflare Error 530: 1016 and 1033 Origin Errors',
    description:
      'Cloudflare error 530 comes with a 1xxx code such as 1016 Origin DNS error or 1033 Argo Tunnel error. What each means for your origin and how to fix it fast.',
    meaning: [
      'Cloudflare\'s documentation says HTTP 530 indicates that Cloudflare is unable to resolve the origin hostname, and that the response body carries a 1xxx error code with the details. Its list of 1xxx errors shows two returned with status 530: 1016, Origin DNS error, and 1033, Argo Tunnel error.',
      'Error 1016 happens when a record in Cloudflare DNS points at a hostname that Cloudflare itself cannot resolve, typically a CNAME to an origin such as `origin.example-host.net` whose target was deleted, mistyped, or belonged to a hosting account that has since closed. Error 1033 happens when the hostname is routed through a Cloudflare Tunnel (the `cloudflared` connector, formerly Argo Tunnel) and no healthy connector is running, so Cloudflare has nowhere to send the request.',
    ],
    cache: 'No.',
    retry: 'Not until DNS or the tunnel is fixed; Cloudflare keeps failing to locate the origin.',
    headers: [
      {
        name: 'Content-Type',
        note: 'Browsers get an HTML page and API clients a short plain-text body such as `error code: 1016`. Either way, read the body as well as the status before troubleshooting.',
      },
    ],
    visitor: [
      'The site\'s setup on Cloudflare is broken, and nothing on your side causes it. Note the 1xxx number on the page if you contact the owner.',
    ],
    owner: [
      'Read the 1xxx code in the body first; it decides what to check next.',
      'For 1016, look at the DNS records for the failing hostname in the Cloudflare dashboard and resolve each CNAME target from outside, for example with a [DNS lookup](/tools/dns-lookup/). A target that returns NXDOMAIN is the problem: point the record at a valid hostname or an IP address.',
      'For 1033, check that `cloudflared` is running on the origin (`systemctl status cloudflared`, or `cloudflared tunnel list` to see active connections) and that the tunnel the DNS record points to is the one that connector serves. Restarting a stopped connector, or reinstalling it with a fresh token, clears most cases.',
      'After changing hosting providers, update CNAMEs that still point at the old provider\'s hostname. Once the old account is deleted, that name stops resolving and every request becomes a 530.',
    ],
    example: `HTTP/2 530
date: Thu, 10 Dec 2026 03:03:03 GMT
content-type: text/plain; charset=UTF-8
server: cloudflare
cf-ray: 8ecf8a0b3e71d5c9-MEL

error code: 1016`,
    related: [523, 521, 502],
    compare: [
      '530 vs 523: both mean Cloudflare could not get to the origin, but at different stages. In a 530 Cloudflare could not work out where the origin is, with no DNS answer or no live tunnel; in a [523](/http-status/523/) it knew the address and found no route there. When the address is reachable but refuses connections, the error is [521](/http-status/521/).',
    ],
    tools: ['dns-lookup', 'whois-lookup', 'what-is-my-ip'],
  },
];

export const HTTP_STATUSES: HttpStatus[] = [...ENTRIES].sort((a, b) => a.code - b.code);

export const STATUS_BY_CODE = new Map(HTTP_STATUSES.map((s) => [s.code, s]));
