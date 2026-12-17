/**
 * Programmatic /port/<number>/ reference pages and the /port/ index.
 *
 * Every entry is hand-written: what listens on the port, what IANA actually
 * registered there (checked against the IANA service-name registry CSV),
 * and port-specific security advice. The "check what is using it" commands
 * and firewall rules are generated from `transports` and `fw` by the page,
 * so they are exact for each port without being typed 74 times.
 */

export const PORTS_UPDATED = '2026-12-17';

export type PortGroup = 'web' | 'mail' | 'remote' | 'data' | 'files' | 'infra' | 'vpn' | 'dev' | 'iot';
export type Transport = 'TCP' | 'UDP';

/**
 * Firewall stance, which drives the generated rules:
 * open: allow from anywhere (public services);
 * trusted: allow from an admin or partner range only;
 * lan: allow from the local subnet only;
 * internal: allow from application servers only;
 * block: deny explicitly;
 * none: nothing to open inbound (client or outbound-only ports).
 */
export type FirewallMode = 'open' | 'trusted' | 'lan' | 'internal' | 'block' | 'none';

export interface PortSection {
  h: string;
  p: string[];
  /** Optional command shown after the paragraphs. */
  code?: string;
}

export interface PortInfo {
  port: number;
  /** Shown in the H1: "Port 22 (SSH)". */
  short: string;
  /** Fuller service name for tables. */
  service: string;
  /** Transports used in practice (not every one IANA lists). */
  transports: Transport[];
  group: PortGroup;
  /** IANA service name(s) registered on this number; '' when unassigned. */
  iana: string;
  /** Registration versus real-world use. */
  registry: string;
  /** The one-sentence answer that opens the page. */
  answer: string;
  /** Shorter meta-description head when the answer is too long for 165 characters. */
  desc?: string;
  /** What normally listens on the port. */
  listens: string[];
  fw: FirewallMode;
  /** One-sentence verdict on internet exposure. */
  verdict: string;
  /** Attacks, hardening and safer alternatives. */
  security: string[];
  /** Further sections (the major ports). */
  extra?: PortSection[];
  /** Process names to expect in lsof, ss or PowerShell output. */
  proc: string;
  /** Mostly seen as a source port on outgoing connections. */
  outbound?: boolean;
  /** Extra advice appended to the firewall section. */
  firewallNote?: string;
  /** Replaces the generated rules where the generic shape would be wrong. */
  fwCustom?: { ufw: string; firewalld: string; windows: string };
  related: number[];
}

export const PORT_GROUPS: { key: PortGroup; name: string; blurb: string }[] = [
  { key: 'web', name: 'Web and proxies', blurb: 'HTTP, HTTPS and the alternate ports that application servers and proxies use.' },
  { key: 'mail', name: 'Email', blurb: 'Server-to-server relay on 25, submission from mail apps on 465 and 587, and mailbox access with IMAP and POP3.' },
  { key: 'remote', name: 'Remote access and control', blurb: 'Logging in to and controlling machines remotely: shells, desktops and the Docker API.' },
  { key: 'data', name: 'Databases, caches and queues', blurb: 'Data stores and brokers that should sit on private networks, never on the open internet.' },
  { key: 'files', name: 'File sharing and printing', blurb: 'Windows sharing, NFS, FTP and its variants, rsync and network printing.' },
  { key: 'infra', name: 'Network infrastructure', blurb: 'Name resolution, addressing, time, directories, monitoring, routing, voice and Kubernetes control planes.' },
  { key: 'vpn', name: 'VPN and tunnelling', blurb: 'IPsec, OpenVPN, WireGuard and the legacy PPTP.' },
  { key: 'dev', name: 'Development and app servers', blurb: 'Conventional ports for local dev servers, admin consoles and the git protocol.' },
  { key: 'iot', name: 'Games and IoT', blurb: 'MQTT for devices and sensors, and the Minecraft server port.' },
];

export const PORTS: PortInfo[] = [
  // ------------------------------------------------------------------ web
  {
    port: 80,
    short: 'HTTP',
    service: 'Hypertext Transfer Protocol',
    transports: ['TCP'],
    group: 'web',
    iana: 'http',
    answer: `Port 80 is the default port for unencrypted HTTP, the protocol browsers use for web pages whose address starts with http://.`,
    listens: [
      `Any web server answers on port 80 by default: nginx, Apache httpd, Caddy, Microsoft IIS, LiteSpeed, and load balancers such as HAProxy or a cloud load balancer. On a modern site the only job left for port 80 is usually to send a 301 or 308 redirect to the HTTPS version of the same URL on port 443.`,
      `Port 80 also serves ACME HTTP-01 challenges. When Let's Encrypt validates a certificate request it fetches http://your-domain/.well-known/acme-challenge/ plus a token, over port 80, so closing the port breaks renewals that rely on that method. DNS-01 and TLS-ALPN-01 challenges do not need it.`,
    ],
    registry: `IANA registers port 80 as http (with the duplicate names www and www-http) for TCP, UDP and SCTP. In practice HTTP/1.1 runs over TCP only; the UDP entry has never carried web traffic, and HTTP/3 uses UDP port 443 instead.`,
    fw: 'open',
    verdict: `Yes, if the machine is a public web server, but use port 80 only to redirect visitors to HTTPS on port 443.`,
    security: [
      `Anything sent over port 80 travels in plain text: a Wi-Fi operator, ISP or anyone else on the path can read and modify pages, cookies and form posts. That is why browsers label http:// pages "Not secure", and why HSTS exists. A Strict-Transport-Security header served over HTTPS tells the browser to skip port 80 for that domain on future visits, and the HSTS preload list builds the rule into browsers before the first visit.`,
      `Port 80 is among the most scanned ports on the internet. Expect constant requests for /wp-login.php, /.env, /phpmyadmin/ and old exploit paths even on a brand-new server; they are noise unless the path actually exists. Keep the server patched, do not leave status pages such as nginx stub_status or Apache server-status reachable, and have the port 80 virtual host redirect rather than serve the application itself.`,
    ],
    extra: [
      {
        h: 'Port 80 vs port 443',
        p: [
          `Port 80 carries HTTP in clear text; port 443 carries the same HTTP wrapped in TLS, which encrypts it and proves the server's identity with a certificate. Since Chrome 90 (2021), an address typed without http:// or https:// is tried over HTTPS first, and the browser falls back to port 80 only if that fails. A typical nginx setup keeps the two apart: a small server block on 80 that returns 301 https://$host$request_uri, and the real site on 443.`,
        ],
      },
      {
        h: 'Running a server on port 80',
        p: [
          `On Linux, ports below 1024 are privileged, so a process needs root or the CAP_NET_BIND_SERVICE capability to bind port 80 (macOS dropped that restriction in 10.14 Mojave). That is why development servers default to 3000, 5000, 8000 or 8080, and why a reverse proxy on 80 or 443 usually forwards to an application on one of those higher ports. If nginx fails to start with "Address already in use", another program already holds port 80, often Apache or a Docker container published with -p 80:80. The commands below show which.`,
        ],
      },
    ],
    proc: `nginx, httpd or apache2, caddy, haproxy, or System (PID 4) on Windows when IIS or HTTP.sys holds the port`,
    related: [443, 8080, 8443, 8000, 3128],
  },
  {
    port: 443,
    short: 'HTTPS',
    service: 'HTTP over TLS',
    transports: ['TCP', 'UDP'],
    group: 'web',
    iana: 'https',
    answer: `Port 443 is the default port for HTTPS, encrypted web traffic over TLS, and for HTTP/3, which runs over UDP port 443 using QUIC.`,
    listens: [
      `Every public website listens on TCP 443: nginx, Apache httpd, Caddy, IIS, HAProxy, Envoy, Traefik and the cloud load balancers in front of them, such as AWS Application Load Balancer, Cloudflare and Azure Front Door. Servers that support HTTP/3 also listen on UDP 443 and advertise it with a header such as alt-svc: h3=":443", so the browser can switch to QUIC on later requests.`,
      `Because nearly every network lets 443 out, other protocols borrow it: SSL VPNs (OpenVPN over TCP, Cisco AnyConnect, Fortinet), DNS over HTTPS, secure WebSockets (wss://), Remote Desktop Gateway and tunnelling tools all use it to get through restrictive firewalls.`,
    ],
    registry: `IANA registers 443 as https for TCP, UDP and SCTP. The UDP registration sat unused for decades until QUIC: HTTP/3 (RFC 9114, 2022) made UDP 443 real web traffic, and it now carries a large share of the traffic from Google, Meta and Cloudflare.`,
    fw: 'open',
    verdict: `Yes: 443 is the port a public web server is meant to expose, and the one browsers expect.`,
    security: [
      `Encryption on 443 protects data in transit, not the application behind it. Most web attacks, from SQL injection to credential stuffing and broken access control, arrive over perfectly valid HTTPS, so patching, rate limits and a web application firewall still matter.`,
      `On the TLS side, offer TLS 1.2 and 1.3 only (SSL 3.0, TLS 1.0 and TLS 1.1 are all deprecated), and use a certificate from an automated CA such as Let's Encrypt so it renews without anyone remembering. Add an HSTS header once HTTPS works everywhere on the domain. Opening UDP 443 for HTTP/3 exposes nothing new beyond the same web server, but some firewalls inspect QUIC poorly, which is why corporate networks often block UDP 443 to push browsers back onto TCP.`,
    ],
    extra: [
      {
        h: 'Why HTTPS uses port 443',
        p: [
          `Netscape registered 443 for HTTPS in the mid-1990s, keeping it apart from plain HTTP on 80 so a server could tell from the port alone which protocol to speak. The convention stuck: a URL that starts with https:// and names no port always means 443, while https://example.com:8443/ is needed to reach anything else.`,
        ],
      },
      {
        h: 'When port 443 is already in use',
        p: [
          `A web server that will not start because 443 is taken usually collides with another server on the same machine: a second nginx or Apache instance, a Docker container published with -p 443:443, or on Windows IIS, VMware Workstation's shared VM service, or an older Skype build that grabbed 80 and 443. The listener commands below name the process; stop it or move it to 8443.`,
        ],
      },
    ],
    proc: `nginx, httpd, caddy, envoy, haproxy, or System (PID 4) on Windows for IIS`,
    related: [80, 8443, 853, 8080, 1194],
  },
  {
    port: 8080,
    short: 'HTTP alternate',
    service: 'Alternate HTTP and proxies',
    transports: ['TCP'],
    group: 'web',
    iana: 'http-alt',
    answer: `Port 8080 is the most common alternative HTTP port, used by application servers, development servers, proxies and admin consoles that cannot or should not take port 80.`,
    desc: `Port 8080 is the most common alternative HTTP port, used by Tomcat, Jenkins, Spring Boot, dev servers and proxies.`,
    listens: [
      `Apache Tomcat's default HTTP connector listens on 8080, and so do Jenkins, WildFly (formerly JBoss), Spring Boot applications (server.port defaults to 8080) and many Jetty setups. Container images for web apps often expose 8080 because a non-root process can bind it, and home routers and IP cameras sometimes put their admin page there.`,
      `The number is a mnemonic, 80 twice, chosen because it sits above 1024 and so needs no root privileges to bind.`,
    ],
    registry: `IANA registers 8080 as http-alt, "HTTP Alternate (see port 80)", for TCP and UDP. Unlike most numbers above 1024, the registration and the real-world use match: it is HTTP, just on another port.`,
    fw: 'internal',
    verdict: `Usually not. Put Tomcat, Jenkins or a Spring Boot app behind a reverse proxy on 443 and keep 8080 reachable only from that proxy.`,
    security: [
      `Services on 8080 are often the unhardened ones: a Jenkins controller with a script console, a Tomcat Manager app at /manager/html, a router or camera admin page. Attackers know this, which is why 8080 sits near the top of every mass-scan list beside 80 and 443. Weak Tomcat Manager credentials such as tomcat/tomcat have led to remote code execution for years, because the manager can deploy WAR files.`,
      `Traffic on 8080 is plain HTTP unless someone configured TLS on it, so logins sent to an 8080 admin page cross the network in clear text. Terminate TLS on a reverse proxy (nginx, Caddy or Traefik) on 443, bind the application to 127.0.0.1:8080 or a private interface, and both problems go away.`,
    ],
    extra: [
      {
        h: 'Port 8080 for proxies',
        p: [
          `Before 3128 became the Squid default, 8080 was the usual port for forward proxies, and many corporate proxies still listen there. Interception tools keep the tradition: Burp Suite, OWASP ZAP and mitmproxy all start a local proxy on 127.0.0.1:8080 by default, so a browser pointed at that address hands them every request to inspect.`,
        ],
      },
      {
        h: 'When 8080 is already in use',
        p: [
          `Because so many tools default to 8080, collisions are common: Jenkins and Tomcat on one machine, or a Docker container published with -p 8080:8080 next to a local Spring Boot app. Find the owner with the commands below, then move one of them: server.port=8081 in Spring Boot's application.properties, --httpPort=8081 for Jenkins, or the Connector port in Tomcat's server.xml.`,
        ],
      },
    ],
    proc: `java (Tomcat, Jenkins, Spring Boot), docker-proxy on Linux, or com.docker.backend on macOS with Docker Desktop`,
    related: [80, 8443, 3128, 8000, 3000, 9090],
  },
  {
    port: 8443,
    short: 'HTTPS alternate',
    service: 'Alternate HTTPS',
    transports: ['TCP'],
    group: 'web',
    iana: 'pcsync-https',
    answer: `Port 8443 is the usual alternative HTTPS port, used by Tomcat, admin consoles and other services that need TLS but cannot take port 443.`,
    listens: [
      `Apache Tomcat's sample HTTPS connector uses 8443, and the redirectPort attribute in its default server.xml points there. The UniFi Network application serves its controller UI on 8443, the Kubernetes Dashboard container listens on it, Plesk runs its control panel on it, and many VPN appliances and NAS boxes use it for HTTPS administration.`,
    ],
    registry: `IANA's registration for 8443 is pcsync-https, for a long-gone PC synchronisation product. Nobody looks for PCsync there; the number survives because it reads as 443 with an 8 in front, just as 8080 echoes 80.`,
    fw: 'trusted',
    verdict: `Only if the service on it is meant to be public; admin consoles on 8443 belong behind a VPN or an IP allowlist.`,
    security: [
      `TLS on 8443 encrypts the session but says nothing about who may log in. The products that use the port are mostly management interfaces (controllers, hosting panels, firewalls and appliances), which are exactly what attackers scan for, because one weak password can hand over a whole network. Several appliance families have shipped pre-authentication bugs in their 8443 web interfaces, so patching matters as much as the password.`,
      `Many 8443 services start with a self-signed certificate. Replace it, or put the service behind a reverse proxy on 443 with a real certificate, so users are not trained to click through certificate warnings.`,
    ],
    proc: `java (Tomcat or UniFi), or the appliance's own web server`,
    related: [443, 8080, 80, 6443],
  },
  {
    port: 3128,
    short: 'Squid proxy',
    service: 'Squid and HTTP forward proxies',
    transports: ['TCP'],
    group: 'web',
    iana: 'ndl-aas',
    answer: `Port 3128 is the default port of the Squid caching proxy, and the conventional port for HTTP forward proxies in general.`,
    listens: [
      `Squid's http_port directive defaults to 3128, and most Linux distributions ship squid.conf with that line. Clients reach the proxy through a browser or system proxy setting, environment variables such as https_proxy=http://proxy.example.com:3128, or a PAC file. For HTTPS sites the client sends a CONNECT request and Squid relays the encrypted stream without reading it, unless SSL bumping is configured.`,
    ],
    registry: `IANA assigns 3128 to ndl-aas, an "Active API Server Port" that has nothing to do with Squid. The proxy use is de facto, but universal enough that scanners treat any open 3128 as a probable proxy.`,
    fw: 'lan',
    verdict: `No. A forward proxy should accept clients from your own network only; an open one on the internet becomes a free relay for anyone.`,
    security: [
      `An open proxy lets strangers send traffic that appears to come from your address: spam, credential stuffing, ad fraud and scraping. Proxy hunters scan 3128 and 8080 constantly and publish lists of open proxies within hours. Squid's default configuration allows only the private and link-local ranges in its localnet ACL and denies everything else, so an open Squid is nearly always one where someone added http_access allow all.`,
      `Restrict clients with acl and http_access rules, keep the default Safe_ports and SSL_ports ACLs so CONNECT only reaches port 443, and require authentication if users connect from outside the office.`,
    ],
    proc: `squid`,
    related: [8080, 1080, 80, 443],
  },
  {
    port: 1080,
    short: 'SOCKS proxy',
    service: 'SOCKS proxy',
    transports: ['TCP'],
    group: 'web',
    iana: 'socks',
    answer: `Port 1080 is the registered port for SOCKS proxies, which relay arbitrary TCP connections (and, with SOCKS5, UDP) on behalf of a client.`,
    listens: [
      `Dante and 3proxy are common standalone SOCKS servers, but the most frequent listener on 1080 is an SSH tunnel: ssh -D 1080 user@server opens a local SOCKS5 proxy, and pointing a browser at localhost:1080 sends its traffic out through the server. Shadowsocks clients also expose a local SOCKS5 port, commonly 1080, while Tor uses the same protocol on 9050.`,
    ],
    registry: `IANA registers 1080 as socks for TCP and UDP, matching real use. SOCKS5 is defined in RFC 1928 (1996), with username and password authentication in RFC 1929.`,
    fw: 'block',
    verdict: `No. Bind SOCKS proxies to 127.0.0.1 or a private interface; an open SOCKS proxy relays any kind of traffic for anyone.`,
    security: [
      `SOCKS is worse than an open HTTP proxy because it relays any TCP protocol: SMTP for spam, SSH brute forcing, game cheats, all appearing to come from your IP. SOCKS5 username and password authentication sends the credentials unencrypted, so treat it as access control, not protection.`,
      `ssh -D binds to localhost by default. Adding -g, or a bind address such as -D 0.0.0.0:1080, opens the proxy to every machine that can reach yours, which is rarely what anyone intends.`,
    ],
    proc: `ssh, sockd (Dante), 3proxy, or a Shadowsocks client`,
    related: [3128, 22, 8080, 1194],
  },
  // ----------------------------------------------------------------- mail
  {
    port: 25,
    short: 'SMTP',
    service: 'Simple Mail Transfer Protocol',
    transports: ['TCP'],
    group: 'mail',
    iana: 'smtp',
    answer: `Port 25 is the SMTP port that mail servers use to deliver email to each other across the internet.`,
    listens: [
      `Every server that receives email for a domain listens on 25: Postfix, Exim, Sendmail, Microsoft Exchange, and the inbound gateways of Google Workspace and Microsoft 365. When someone sends a message to you@example.com, their server looks up the MX record for example.com in DNS and opens a TCP connection to port 25 on the host it names.`,
      `Port 25 is for relay between servers. Mail apps on phones and laptops submit outgoing mail on port 587 or 465 with a username and password, and read mail over IMAP (993) or POP3 (995).`,
    ],
    registry: `IANA registers 25 as smtp, and SMTP has used it since RFC 821 in 1982. The registration and the real-world use have never diverged.`,
    fw: 'open',
    verdict: `Yes on a server that receives mail for your domains (an MX host). Everywhere else, keep it closed inbound.`,
    security: [
      `The classic mistake on port 25 is an open relay: a server that accepts mail from anyone to anyone. Spammers find one within hours, and its IP address lands on blocklists such as Spamhaus. Postfix and Exim refuse to relay by default (Postfix relays only for mynetworks and authenticated clients), so open relays usually come from a loosened configuration.`,
      `SMTP on 25 starts in plain text. Servers upgrade with STARTTLS, but it is opportunistic: an attacker on the path can strip the STARTTLS offer and force clear text. MTA-STS (RFC 8461) and DANE close that gap by publishing a policy that tells sending servers to insist on TLS. SPF, DKIM and DMARC records do a separate job, letting receivers reject mail that forges your domain.`,
    ],
    extra: [
      {
        h: 'Why port 25 is blocked on home and cloud connections',
        p: [
          `Most residential ISPs block outbound connections to port 25 from customer lines, and the big clouds restrict it too: AWS lifts its limit on request, Azure allows it only on certain subscription types, and Google Cloud blocks outbound 25 entirely. Infected home PCs used to send spam straight to receiving servers over 25, and blocking it at the network edge cut that off. Mail apps are unaffected because they submit on 587 or 465 to their provider, which relays on 25.`,
        ],
      },
      {
        h: 'Ports 25, 465 and 587 compared',
        p: [
          `Port 25 carries relay between servers, upgraded with STARTTLS when both sides support it. Port 587 is submission from a mail client: STARTTLS, then a login, then the message. Port 465 is submission too, but the TLS handshake comes first, before any SMTP is spoken. RFC 8314 (2018) recommends that implicit-TLS form for submission, reversing an older deprecation of 465.`,
        ],
      },
    ],
    proc: `master (Postfix), exim, sendmail, or MSExchangeFrontendTransport on Exchange`,
    related: [587, 465, 993, 995, 143, 110, 53],
  },
  {
    port: 465,
    short: 'SMTPS',
    service: 'SMTP submission over implicit TLS',
    transports: ['TCP'],
    group: 'mail',
    iana: 'submissions, urd',
    answer: `Port 465 is used by mail apps to submit outgoing email over implicit TLS, where the connection is encrypted from the very first byte.`,
    listens: [
      `Mail providers accept authenticated submissions on 465, including Gmail's smtp.gmail.com and Fastmail, and transactional services such as Amazon SES offer it as their TLS-wrapper port. On your own server, Postfix enables it with the submissions service in master.cf, and Exim with tls_on_connect_ports.`,
    ],
    registry: `The history is tangled. IANA assigned 465 to SMTP over SSL in the late 1990s, then withdrew it in favour of STARTTLS on 587 and gave the number to urd (URL Rendezvous Directory). Clients kept using 465 anyway, and RFC 8314 (2018) registered it again as submissions. Both names still appear on TCP 465 in the registry.`,
    fw: 'open',
    verdict: `Yes on a mail server that offers submission to its own users; nowhere else.`,
    security: [
      `Because TLS starts before any SMTP is exchanged, 465 avoids the STARTTLS downgrade that affects 587 and 25: there is no plaintext offer for an attacker to strip. The remaining risk is credential guessing. Submission ports attract password spraying against mailbox logins, so enforce strong or app-specific passwords, ban repeated failures (fail2ban has a Postfix SASL filter), and never allow unauthenticated relay on 465.`,
    ],
    proc: `master (Postfix) or exim`,
    related: [587, 25, 993, 995],
  },
  {
    port: 587,
    short: 'Mail submission',
    service: 'SMTP message submission',
    transports: ['TCP'],
    group: 'mail',
    iana: 'submission',
    answer: `Port 587 is the standard port for mail apps to submit outgoing email to their provider, upgrading to TLS with STARTTLS and logging in before sending.`,
    listens: [
      `Postfix enables it through the submission service in master.cf and Exim with a daemon_smtp_ports line, and the major providers all accept it: smtp.gmail.com, smtp.office365.com and smtp.mail.me.com (iCloud) take submissions on 587. Applications that send mail through Amazon SES, SendGrid or Mailgun usually connect on 587 as well.`,
    ],
    registry: `RFC 2476 (1998) split message submission from relay and IANA registered 587 as submission. Its rules differ from port 25: the server can require authentication, fix missing headers and reject mail from unknown senders before it reaches the relay system.`,
    fw: 'open',
    verdict: `Yes on a mail server that accepts mail from its own users, with authentication required.`,
    security: [
      `STARTTLS on 587 is only as strong as the client's insistence on it. A client set to "use TLS if available" can be downgraded to plaintext by an attacker who strips the STARTTLS capability, exposing the password. Set clients to require TLS, or use 465, where encryption starts immediately.`,
      `As with 465, the main attack is password spraying. Require authentication before relaying (in Postfix's master.cf, -o smtpd_relay_restrictions=permit_sasl_authenticated,reject on the submission service), throttle failed logins, and prefer OAuth or app passwords where the provider supports them.`,
    ],
    proc: `master (Postfix) or exim`,
    related: [465, 25, 993, 143],
  },
  {
    port: 110,
    short: 'POP3',
    service: 'Post Office Protocol version 3',
    transports: ['TCP'],
    group: 'mail',
    iana: 'pop3',
    answer: `Port 110 is the default port for POP3, an older protocol mail apps use to download messages from a mailbox, usually deleting them from the server afterwards.`,
    listens: [
      `Dovecot is the usual POP3 server on Linux; Exchange offers POP3 as an optional service, and many ISP mailboxes still support it for older apps. POP3 suits a single device that keeps its own copy of the mail. For several devices that must stay in sync, IMAP replaced it.`,
    ],
    registry: `IANA registers 110 as pop3. The protocol (RFC 1939, 1996) has barely changed since; STLS, its STARTTLS command, arrived with RFC 2595.`,
    fw: 'block',
    verdict: `No. Offer POP3 only over TLS on port 995, and close 110 unless legacy apps still need it with STLS enforced.`,
    security: [
      `Plain POP3 sends the USER and PASS commands in clear text, so anyone who can see the traffic collects the mailbox password. Dovecot refuses plaintext logins on unencrypted connections by default (disable_plaintext_auth in Dovecot 2.3, auth_allow_cleartext in 2.4), which pushes clients onto STLS or port 995. POP3 logins are a common target for password spraying, so the safest setup is to close 110 and offer 995 only.`,
    ],
    proc: `dovecot`,
    related: [995, 143, 993, 25],
  },
  {
    port: 143,
    short: 'IMAP',
    service: 'Internet Message Access Protocol',
    transports: ['TCP'],
    group: 'mail',
    iana: 'imap',
    answer: `Port 143 is the default port for IMAP, the protocol mail apps use to read and organise messages that stay on the server; on this port the session starts unencrypted and upgrades with STARTTLS.`,
    desc: `Port 143 is the default port for IMAP, which mail apps use to read mail kept on the server, starting unencrypted and upgrading with STARTTLS.`,
    listens: [
      `Dovecot and Cyrus are the common IMAP servers on Linux, and Exchange and most hosting providers offer IMAP alongside their own protocols. IMAP keeps folders, read flags and messages on the server, so a phone, a laptop and webmail all see the same mailbox.`,
    ],
    registry: `IANA registers 143/tcp as imap and leaves 143/udp reserved. Port 993 is the same protocol wrapped in TLS from the start.`,
    fw: 'block',
    verdict: `No, in most cases. Offer IMAP on 993 with implicit TLS and close 143; RFC 8314 recommends implicit TLS over STARTTLS for mailbox access.`,
    security: [
      `IMAP on 143 begins in clear text, and a client that does not insist on STARTTLS will send its LOGIN command, password included, unencrypted if an attacker strips the upgrade offer. In 2021 the NO STARTTLS study found more than 40 STARTTLS flaws across mail clients and servers, another reason to prefer 993. IMAP logins are also a favourite target for password spraying, because many servers accept a bare password over IMAP even when the web login requires a second factor.`,
    ],
    proc: `dovecot or imapd (Cyrus)`,
    related: [993, 110, 995, 587],
  },
  {
    port: 993,
    short: 'IMAPS',
    service: 'IMAP over TLS',
    transports: ['TCP'],
    group: 'mail',
    iana: 'imaps',
    answer: `Port 993 is the port for IMAP over implicit TLS, the encrypted connection mail apps use to read mailboxes on Gmail, iCloud, Outlook.com and most other providers.`,
    listens: [
      `Dovecot, Cyrus and Exchange all serve IMAPS on 993, and the big providers publish it as their IMAP setting: imap.gmail.com, imap.mail.me.com and outlook.office365.com, each on port 993. The TLS handshake finishes before the server sends its IMAP greeting, so nothing about the session is visible on the wire.`,
    ],
    registry: `IANA registers 993/tcp as imaps; the UDP entry is reserved. RFC 8314 (2018) made implicit TLS on 993 the recommended way to reach a mailbox.`,
    fw: 'open',
    verdict: `Yes on a mail server whose users read mail from outside the network.`,
    security: [
      `Encryption protects the session, so the risk on 993 is the login itself. Attackers run large password-spraying campaigns against IMAP because it has often accepted a plain password where the provider's web login demands a second factor; Microsoft switched off password-only IMAP for Exchange Online in 2022 for that reason. Use app-specific passwords or OAuth (XOAUTH2), disable legacy authentication where you can, and throttle failed logins.`,
    ],
    proc: `dovecot`,
    related: [143, 995, 465, 587],
  },
  {
    port: 995,
    short: 'POP3S',
    service: 'POP3 over TLS',
    transports: ['TCP'],
    group: 'mail',
    iana: 'pop3s',
    answer: `Port 995 is the port for POP3 over implicit TLS, used by mail apps that download messages to one device over an encrypted connection.`,
    listens: [
      `Dovecot provides it on Linux mail servers, and providers that still support POP3 publish it here, pop.gmail.com and outlook.office365.com among them. It is the same POP3 as port 110, but the TLS handshake happens first.`,
    ],
    registry: `IANA registers 995 as pop3s; the UDP entry still carries the old description "pop3 protocol over TLS/SSL (was spop3)".`,
    fw: 'open',
    verdict: `Yes, if users need POP3 from outside the network; otherwise close it along with 110.`,
    security: [
      `The connection is encrypted, so the exposure is the password. POP3 has no built-in second factor and is a common target for password spraying. Prefer app passwords or OAuth where offered, rate-limit failed logins, and switch POP3 off entirely if nobody uses it: in many organisations the only clients left on 995 are scanners and one forgotten phone.`,
    ],
    proc: `dovecot`,
    related: [110, 993, 143, 465],
  },
  // --------------------------------------------------------------- remote
  {
    port: 22,
    short: 'SSH',
    service: 'Secure Shell',
    transports: ['TCP'],
    group: 'remote',
    iana: 'ssh',
    answer: `Port 22 is the default port for SSH (Secure Shell), the encrypted protocol used to log in to remote servers, run commands, and copy files with scp and sftp.`,
    listens: [
      `OpenSSH's sshd is the SSH server on almost every Linux and BSD system, and on macOS when Remote Login is turned on in System Settings > General > Sharing. Windows 10 and 11 include an optional OpenSSH Server feature (service name sshd). Switches, routers and firewalls run their own SSH daemons for command-line management, and Git hosts accept git@github.com style connections on 22 for push and pull.`,
      `The same port carries more than shells: SFTP and scp transfers, rsync over SSH, port forwarding with -L and -R, and SOCKS proxies with -D all ride inside the SSH connection on 22.`,
    ],
    registry: `Tatu Ylönen, who wrote the first SSH in 1995, asked IANA for a number between FTP (21) and Telnet (23) and received 22. The registry lists ssh on TCP, UDP and SCTP, but SSH only ever runs over TCP.`,
    fw: 'trusted',
    verdict: `Only when you need it, and ideally only from known addresses or over a VPN. If it must be open to the world, disable password logins and use keys.`,
    security: [
      `Any server with port 22 open to the internet sees login attempts within minutes, from bots trying root, admin, ubuntu and pi with common passwords. The defence that works is to turn off password logins (PasswordAuthentication no and KbdInteractiveAuthentication no in /etc/ssh/sshd_config), use Ed25519 keys, and set PermitRootLogin to no or prohibit-password. fail2ban or sshguard then trims the log noise by banning repeat offenders.`,
      `Patch OpenSSH. The regreSSHion bug (CVE-2024-6387) allowed unauthenticated remote code execution as root on glibc-based Linux in OpenSSH 8.5p1 to 9.7p1, and the 2024 xz-utils backdoor targeted sshd through a compression library. For administration from a few places, allowing 22 only from your office or VPN range shrinks the attack surface to almost nothing, and WireGuard, Tailscale or a cloud bastion such as AWS Systems Manager Session Manager remove the need to expose it at all.`,
    ],
    extra: [
      {
        h: 'Should you move SSH off port 22?',
        p: [
          `Changing Port 22 to something like 2222 in sshd_config cuts automated login attempts dramatically, which keeps logs readable. It is not security: a full port scan finds SSH on any port in seconds, and its banner announces it. Treat it as noise reduction on top of key-only logins. On SELinux systems (RHEL, Fedora, Rocky) label the new port first with semanage port -a -t ssh_port_t -p tcp 2222, or sshd fails to bind; on Ubuntu 22.10 and later sshd is socket-activated, so run systemctl daemon-reload and restart ssh.socket after the change.`,
        ],
      },
      {
        h: 'Connecting to SSH on port 22',
        p: [
          `The client assumes 22 unless told otherwise: ssh user@203.0.113.10 connects to port 22, ssh -p 2222 user@203.0.113.10 picks another, and a Host block in ~/.ssh/config with a Port line saves typing it. "Connection refused" means nothing is listening (sshd stopped, or bound elsewhere); a timeout means a firewall or security group is dropping the packets. Those symptoms point to different fixes, which is why the checks below look at the server and the network path separately.`,
        ],
      },
    ],
    proc: `sshd on Linux, launchd on macOS (Remote Login), sshd.exe on Windows`,
    related: [23, 3389, 5900, 873, 9418, 1080],
  },
  {
    port: 23,
    short: 'Telnet',
    service: 'Telnet',
    transports: ['TCP'],
    group: 'remote',
    iana: 'telnet',
    answer: `Port 23 is the port for Telnet, an unencrypted remote login protocol from the early internet that SSH replaced.`,
    listens: [
      `Modern servers rarely run a Telnet daemon (telnetd or inetutils-telnetd on Linux), but port 23 is still open on old network switches, serial console servers, industrial controllers, and a long tail of cheap routers, cameras and DVRs whose firmware ships with Telnet on. The telnet client remains a handy way to test whether any TCP port answers, as in telnet mail.example.com 25.`,
    ],
    registry: `IANA registers 23 as telnet on TCP and UDP; the protocol itself (RFC 854, 1983) uses TCP only.`,
    fw: 'block',
    verdict: `No. Turn Telnet off and use SSH; if a device cannot do SSH, reach it only over a management VLAN or VPN.`,
    security: [
      `Telnet sends everything, username and password included, in plain text. Worse, the devices that still expose it tend to have default or hard-coded credentials, which is how the Mirai botnet grew in 2016: it scanned ports 23 and 2323 and logged in to cameras and DVRs with a list of about 60 factory username and password pairs, then used them for record-breaking DDoS attacks. Port 23 remains one of the most scanned ports on the internet for that reason.`,
    ],
    proc: `telnetd, inetd or xinetd`,
    related: [22, 3389, 5900, 161],
  },
  {
    port: 3389,
    short: 'RDP',
    service: 'Remote Desktop Protocol',
    transports: ['TCP', 'UDP'],
    group: 'remote',
    iana: 'ms-wbt-server',
    answer: `Port 3389 is used by Microsoft's Remote Desktop Protocol (RDP) to control a Windows desktop or server over the network, on TCP 3389 with UDP 3389 for smoother graphics.`,
    desc: `Port 3389 is used by Microsoft's Remote Desktop Protocol (RDP) to control Windows machines remotely, over TCP and UDP.`,
    listens: [
      `The Remote Desktop Services service (TermService, hosted in svchost.exe) listens on 3389 whenever Remote Desktop is enabled in Windows Settings or on Windows Server. xrdp provides an RDP-compatible server on Linux. Clients include mstsc.exe on Windows, Windows App (formerly Microsoft Remote Desktop) on macOS, iOS and Android, and Remmina or FreeRDP on Linux.`,
      `Since RDP 8.0 the client also tries UDP 3389 and, when it gets through, uses it for the display stream because it copes better with packet loss; TCP 3389 stays as the control channel and the fallback.`,
    ],
    registry: `IANA's name for 3389 is ms-wbt-server, after Windows-Based Terminal, the original Terminal Server product. Microsoft registered it, so the registry and practice agree.`,
    fw: 'trusted',
    verdict: `No. Never expose 3389 directly to the internet; put it behind a VPN, a Remote Desktop Gateway on 443, or a zero-trust access service.`,
    security: [
      `Exposed RDP is one of the most common ways ransomware crews get in. They scan for 3389, then guess or spray passwords, or log in with credentials bought from access brokers. BlueKeep (CVE-2019-0708) showed the protocol itself can be wormable: it gave unauthenticated remote code execution on Windows 7, Server 2008 R2 and older systems before they were patched.`,
      `If RDP must be reachable, require Network Level Authentication (NLA), which makes users authenticate before a session is created, enforce an account lockout policy, and add multi-factor authentication. Better still, keep 3389 closed at the edge and reach machines through a VPN or Remote Desktop Gateway, which wraps RDP in HTTPS on port 443 and can enforce MFA.`,
    ],
    extra: [
      {
        h: 'Changing the RDP port',
        p: [
          `The listening port is stored in the registry value PortNumber under HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp. Change it, allow the new port in Windows Defender Firewall, restart the Remote Desktop Services service, and clients then connect with host:port, for example 203.0.113.20:3390. Like moving SSH off 22, this trims automated scanning but does not stop a targeted attacker, so it is no substitute for NLA, MFA and a closed edge firewall. The PowerShell below reads the current value.`,
        ],
        code: `Get-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp' -Name PortNumber`,
      },
      {
        h: 'Checking that RDP is listening',
        p: [
          `On the Windows machine itself, the PowerShell listener check below should show 0.0.0.0:3389 owned by svchost. From another computer, Test-NetConnection with -Port 3389 tells you whether the network lets it through. A failure there with a healthy listener usually means the Windows Defender Firewall rule group "Remote Desktop" is disabled for the active network profile, or a cloud security group is missing an inbound rule.`,
        ],
      },
    ],
    proc: `svchost.exe (TermService) on Windows, xrdp on Linux`,
    related: [22, 5900, 445, 135, 443],
  },
  {
    port: 5900,
    short: 'VNC',
    service: 'VNC (Remote Framebuffer)',
    transports: ['TCP'],
    group: 'remote',
    iana: 'rfb',
    answer: `Port 5900 is the default port for VNC, the remote screen-sharing system built on the Remote Framebuffer (RFB) protocol, with display :0 on 5900, :1 on 5901 and so on.`,
    desc: `Port 5900 is the default port for VNC remote screen sharing (the RFB protocol), used by macOS Screen Sharing, RealVNC and TigerVNC.`,
    listens: [
      `macOS Screen Sharing (System Settings > General > Sharing) listens on 5900, as do RealVNC, TightVNC, TigerVNC and x11vnc, and the VNC server built into Raspberry Pi OS. Virtualisation hosts use the range too: QEMU, libvirt and Proxmox VM consoles start at 5900 and count up, one port per running VM.`,
    ],
    registry: `IANA registers 5900 as rfb, the Remote Framebuffer protocol behind VNC (RFC 6143). The 5900-plus-display-number convention is VNC's own and not part of the registration.`,
    fw: 'trusted',
    verdict: `No. Reach VNC through an SSH tunnel or VPN; never publish 5900 to the internet.`,
    security: [
      `Classic VNC authentication is weak: the password is truncated to eight characters and checked with a DES challenge, and many servers send the screen and keystrokes unencrypted. Internet-wide scans regularly find thousands of VNC servers with no password at all, some attached to industrial control panels.`,
      `Tunnel it instead: ssh -L 5901:localhost:5900 user@host forwards a local port to the remote VNC server inside SSH, and you point the viewer at localhost:5901. Screen Sharing between two Macs uses stronger authentication, but the same advice applies: keep 5900 behind a VPN.`,
    ],
    proc: `launchd on macOS (Screen Sharing), Xvnc or x11vnc on Linux, vncserver.exe on Windows`,
    related: [3389, 22, 23, 443],
  },
  {
    port: 2375,
    short: 'Docker API',
    service: 'Docker Engine API (plain HTTP)',
    transports: ['TCP'],
    group: 'remote',
    iana: 'docker',
    answer: `Port 2375 is the unencrypted port for the Docker Engine API, used when the Docker daemon is configured to accept remote commands over TCP without TLS.`,
    listens: [
      `Docker normally listens only on a Unix socket, /var/run/docker.sock. It opens 2375 only when someone starts dockerd with -H tcp://0.0.0.0:2375 or adds a tcp entry to "hosts" in daemon.json, usually to drive a remote host from a CI system or an old management tool. Docker Desktop on Windows has a setting, off by default, that exposes the daemon on tcp://localhost:2375 without TLS.`,
    ],
    registry: `IANA registered 2375 as docker ("Docker REST API (plain text)") and 2376 as docker-s for the TLS version, both at Docker's request, so the registry matches practice.`,
    fw: 'block',
    verdict: `Never. Anyone who can reach 2375 effectively has root on the host.`,
    security: [
      `The Docker API has no authentication of its own. A client that can reach 2375 can start a privileged container with the host's root filesystem mounted (docker run -v /:/host --privileged) and take over the machine. Cryptomining groups such as TeamTNT and the Kinsing malware have scanned for open 2375 ports for years and compromise new ones within hours.`,
      `For remote management, use SSH instead: DOCKER_HOST=ssh://user@host docker ps runs the CLI over an SSH connection with no Docker port open. If TCP is unavoidable, use 2376 with mutual TLS client certificates.`,
    ],
    proc: `dockerd`,
    related: [2376, 6443, 10250, 22],
  },
  {
    port: 2376,
    short: 'Docker API over TLS',
    service: 'Docker Engine API over TLS',
    transports: ['TCP'],
    group: 'remote',
    iana: 'docker-s',
    answer: `Port 2376 is the TLS-protected port for the Docker Engine API, where the daemon and its clients authenticate each other with certificates.`,
    listens: [
      `dockerd listens on 2376 when started with --tlsverify, --tlscacert, --tlscert and --tlskey plus -H tcp://0.0.0.0:2376. Docker Machine configured hosts this way, and some CI runners and older orchestration tools still connect to remote daemons on 2376. Docker Swarm uses a different port, 2377, for cluster management.`,
    ],
    registry: `IANA lists 2376 as docker-s, "Docker REST API (ssl)", registered alongside 2375.`,
    fw: 'trusted',
    verdict: `Only from known management hosts, and only with --tlsverify so that clients must present a certificate signed by your CA.`,
    security: [
      `All of the protection on 2376 comes from client certificate verification. Run dockerd with --tls but without --tlsverify and the traffic is encrypted, yet anyone can connect, which is as dangerous as 2375. Treat the client key like a root password, because whoever holds it controls the host. Where you can, prefer Docker contexts over SSH, which reuse existing SSH keys and leave no Docker port open.`,
    ],
    proc: `dockerd`,
    related: [2375, 6443, 10250, 443],
  },
  // ----------------------------------------------------------------- data
  {
    port: 3306,
    short: 'MySQL',
    service: 'MySQL and MariaDB',
    transports: ['TCP'],
    group: 'data',
    iana: 'mysql',
    answer: `Port 3306 is the default port for MySQL and MariaDB database servers, where applications connect to run SQL queries.`,
    listens: [
      `mysqld (mariadbd on recent MariaDB releases) listens on 3306, and so do MySQL-compatible services: Amazon RDS and Aurora MySQL, Google Cloud SQL, Azure Database for MySQL and PlanetScale. Proxies sit in front on their own ports, such as ProxySQL on 6033 and MySQL Router on 6446.`,
      `MySQL 8 also opens 33060 for the X Protocol used by MySQL Shell and the document store, so a server often shows two listeners.`,
    ],
    registry: `IANA registers 3306 as mysql, matching real use.`,
    fw: 'internal',
    verdict: `No. Keep 3306 reachable only from your application servers, or over an SSH tunnel or private network.`,
    security: [
      `Internet-facing MySQL servers are found and attacked constantly. Scanners try root with empty and common passwords, and ransom gangs have repeatedly wiped exposed databases and left a note demanding Bitcoin. In 2022 the Shadowserver Foundation counted about 3.6 million MySQL servers answering on 3306 across the internet.`,
      `Bind the server to a private address with bind-address in my.cnf (Debian and Ubuntu packages already set 127.0.0.1), give each application its own user limited to its own host, such as 'app'@'10.0.1.%', and its own database, and require TLS for remote connections with require_secure_transport = ON. For ad-hoc administration from a laptop, use an SSH tunnel instead of opening the port.`,
    ],
    extra: [
      {
        h: 'Reaching MySQL through an SSH tunnel',
        p: [
          `To reach a database that only listens on localhost, forward a local port over SSH and point the client at it. After running the command below, mysql -h 127.0.0.1 -P 3307 -u app -p (or any GUI client set to 127.0.0.1:3307) talks to the server's own 3306 inside the SSH session, and nothing new is exposed. The -N flag stops SSH from opening a remote shell, so the command simply holds the tunnel open until you press Ctrl-C.`,
        ],
        code: `ssh -N -L 3307:127.0.0.1:3306 user@db.example.com`,
      },
      {
        h: "Error 2003: can't connect on 3306",
        p: [
          `"Can't connect to MySQL server on 'host:3306' (111)" means connection refused: nothing listens on that address, often because bind-address is 127.0.0.1 or the service is down. Code 110, or a long hang, means a timeout, so a firewall, security group or wrong hostname is dropping packets. The listener check below separates the two in seconds.`,
        ],
      },
    ],
    proc: `mysqld or mariadbd`,
    firewallNote: `If MySQL runs in Docker, a published port such as -p 3306:3306 is opened by Docker's own iptables rules, which take effect before ufw's. Publish to 127.0.0.1:3306:3306 instead, or keep the database on an internal Docker network.`,
    related: [5432, 1433, 1521, 6379, 27017, 22],
  },
  {
    port: 5432,
    short: 'PostgreSQL',
    service: 'PostgreSQL',
    transports: ['TCP'],
    group: 'data',
    iana: 'postgresql',
    answer: `Port 5432 is the default port for PostgreSQL, the open-source relational database, where psql and application drivers connect.`,
    listens: [
      `The postgres server process listens on 5432, and each extra cluster on the same machine takes the next number, which is why a Debian or Ubuntu host with two PostgreSQL versions shows 5432 and 5433. Postgres-compatible services keep the default: Amazon RDS and Aurora PostgreSQL, Google Cloud SQL and AlloyDB, Azure Database for PostgreSQL, Supabase and Neon. Connection poolers such as PgBouncer default to 6432 and sit between the application and 5432.`,
      `PostgreSQL also listens on a Unix socket whose filename carries the port number, /var/run/postgresql/.s.PGSQL.5432 on Debian, even when TCP is switched off.`,
    ],
    registry: `IANA registers 5432 as postgresql. Nothing else competes for the number.`,
    fw: 'internal',
    verdict: `No. Expose PostgreSQL only to application hosts on a private network, or reach it through an SSH tunnel or bastion.`,
    security: [
      `Two files decide who gets in. listen_addresses in postgresql.conf chooses the interfaces Postgres binds to (the default, localhost, accepts no remote connections at all), and pg_hba.conf decides which users from which addresses may authenticate, and how. A line such as host all all 0.0.0.0/0 trust lets anyone in without a password, and it turns up in tutorials more often than it should.`,
      `Exposed Postgres instances are hit by cryptomining campaigns that brute-force the postgres superuser and then run shell commands through COPY ... FROM PROGRAM, which superusers may use. Use scram-sha-256 authentication (the default for new passwords since PostgreSQL 14), keep application roles out of superuser, set ssl = on with hostssl lines for remote clients, and keep 5432 behind a firewall that admits only your app servers.`,
    ],
    extra: [
      {
        h: 'Common 5432 connection errors',
        p: [
          `"connection to server at 10.0.1.5, port 5432 failed: Connection refused" means nothing listens there, usually because listen_addresses is still localhost. A timeout points to a firewall or security group. "no pg_hba.conf entry for host" means the connection reached Postgres but no rule matches your address, user and database; add one and run SELECT pg_reload_conf(); to apply it without a restart.`,
        ],
      },
      {
        h: 'Running PostgreSQL on another port',
        p: [
          `Set port = 5433 in postgresql.conf and restart. Clients then pass -p 5433 to psql or put the port in the connection string, as in postgresql://app@db.example.com:5433/appdb. Docker users often remap the host side instead (-p 5433:5432) so a container can run next to a local install.`,
        ],
      },
    ],
    proc: `postgres`,
    firewallNote: `A Postgres container published with -p 5432:5432 bypasses ufw, because Docker inserts its own iptables rules ahead of ufw's. Bind the published port to 127.0.0.1 or a private address.`,
    related: [3306, 1433, 6379, 27017, 22],
  },
  {
    port: 1433,
    short: 'SQL Server',
    service: 'Microsoft SQL Server',
    transports: ['TCP'],
    group: 'data',
    iana: 'ms-sql-s',
    answer: `Port 1433 is the default TCP port for Microsoft SQL Server's database engine, where applications and SQL Server Management Studio connect.`,
    listens: [
      `sqlservr.exe listens on 1433 for the default instance on Windows, and the Linux and container builds of SQL Server use the same port. Named instances such as SERVER\\SQLEXPRESS use dynamic ports by default; clients find them by asking the SQL Server Browser service on UDP 1434, which replies with the instance's current port. Azure SQL Database also takes connections on 1433.`,
    ],
    registry: `IANA registers 1433 as ms-sql-s (SQL Server) and 1434 as ms-sql-m, the monitor service now called SQL Server Browser.`,
    fw: 'internal',
    verdict: `No. Limit 1433 to application servers and admin workstations on private networks.`,
    security: [
      `Internet-facing SQL Server instances face nonstop brute force against the sa account, and once in, attackers use xp_cmdshell to run operating system commands; several ransomware and cryptomining operations start exactly this way. Disable or rename sa, prefer Windows authentication, leave xp_cmdshell disabled (the default since SQL Server 2005), and set Force Encryption so logins and data travel over TLS. Keep UDP 1434 closed to the outside as well: the 2003 SQL Slammer worm spread with a single UDP packet to that port.`,
    ],
    proc: `sqlservr`,
    related: [3306, 5432, 1521, 135, 445],
  },
  {
    port: 1521,
    short: 'Oracle DB',
    service: 'Oracle Database listener (TNS)',
    transports: ['TCP'],
    group: 'data',
    iana: 'ncube-lm',
    answer: `Port 1521 is the default port of the Oracle Database listener, which accepts client connections and hands them to database instances using Oracle's TNS protocol.`,
    listens: [
      `The Oracle Net Listener (the tnslsnr process, managed with lsnrctl) listens on 1521 by default, as configured in listener.ora. Clients connect with an Easy Connect string such as db.example.com:1521/ORCLPDB1 or a tnsnames.ora entry. Oracle Autonomous Database in the cloud uses 1522 for its mutual-TLS connections.`,
    ],
    registry: `IANA assigns 1521 to ncube-lm, the nCube License Manager, and flags "Unauthorized Use Known on port 1521". Oracle's own registrations are 2483 (ttc) and 2484 (ttc-ssl), but the listener's default never moved, so 1521 remains the de facto Oracle port.`,
    fw: 'internal',
    verdict: `No. Keep 1521 on private networks and admit only application servers.`,
    security: [
      `Old listener versions could be administered remotely without a password, and the TNS Poison attack (CVE-2012-1675) let attackers register a rogue service with an exposed listener to intercept sessions. Current releases restrict listener administration to the local OS user, and Oracle's fix for TNS Poison is the VALID_NODE_CHECKING_REGISTRATION setting in listener.ora, which allows registration only from local or listed hosts. Add Oracle Native Network Encryption or TLS (TCPS, often on 2484) so credentials and data are not sent in clear text.`,
    ],
    proc: `tnslsnr`,
    related: [1433, 3306, 5432, 27017],
  },
  {
    port: 6379,
    short: 'Redis',
    service: 'Redis',
    transports: ['TCP'],
    group: 'data',
    iana: 'redis',
    answer: `Port 6379 is the default port for Redis, the in-memory key-value store used for caching, sessions, queues and pub/sub.`,
    listens: [
      `redis-server listens on 6379, and so do Redis-compatible servers: Valkey (the Linux Foundation fork created in 2024), KeyDB and Dragonfly, plus managed services such as Amazon ElastiCache, Azure Cache for Redis and Google Memorystore. Redis Sentinel uses 26379, and Redis Cluster nodes add 10000 to the data port for their cluster bus (16379).`,
      `The number spells MERZ on a phone keypad, after the Italian showgirl Alessia Merz, a joke picked by Redis creator Salvatore Sanfilippo.`,
    ],
    registry: `IANA registers 6379/tcp as redis ("An advanced key-value cache and store"); the UDP entry is reserved.`,
    fw: 'internal',
    verdict: `Never expose 6379 to the internet. Redis was designed for trusted networks and assumes any client that can connect is allowed to.`,
    security: [
      `An open Redis server is a known path to remote code execution. Attackers connect, use CONFIG SET dir and dbfilename to point the database file at /root/.ssh/authorized_keys or a cron directory, save a payload and log in; others load malicious modules with MODULE LOAD. Malware families such as P2PInfect, Redigo and HeadCrab have compromised thousands of exposed servers this way.`,
      `Since Redis 3.2, protected mode refuses remote clients when no password is set and the server is bound to all interfaces, which stops the casual case. Go further: bind to 127.0.0.1 or a private address, set a password or ACL users (Redis 6 and later), deny CONFIG and MODULE to application users, enable TLS (tls-port) for traffic that leaves the host, and firewall 6379 to the application servers only.`,
    ],
    extra: [
      {
        h: 'Checking whether a Redis server is exposed',
        p: [
          `From outside the network, redis-cli -h 203.0.113.5 -p 6379 PING should fail to connect. If it returns PONG, or an error that mentions protected mode or NOAUTH, the port is reachable and only configuration stands between strangers and your data. On the server, the listener check below shows the bind address: 127.0.0.1:6379 is local only, while *:6379 or 0.0.0.0:6379 means every interface.`,
        ],
      },
      {
        h: 'Running Redis on another port',
        p: [
          `Set port 6380 in redis.conf, or start the server with --port 6380, to run a second instance beside the first. Clients then pass -p 6380 to redis-cli or put the port in the connection URL, as in redis://:password@cache.example.com:6380/0. Moving the port is housekeeping, not protection: Redis answers its own protocol on any port, and scanners probe far more than 6379.`,
        ],
      },
    ],
    proc: `redis-server (or valkey-server)`,
    firewallNote: `A Redis container started with -p 6379:6379 is published through Docker's own iptables rules, which ufw does not override. Use -p 127.0.0.1:6379:6379, or leave the port unpublished and connect over a Docker network.`,
    related: [11211, 27017, 3306, 5432, 9200],
  },
  {
    port: 27017,
    short: 'MongoDB',
    service: 'MongoDB',
    transports: ['TCP'],
    group: 'data',
    iana: 'mongodb',
    answer: `Port 27017 is the default port for MongoDB, the document database, where drivers and the mongosh shell connect to a mongod or mongos process.`,
    listens: [
      `A standalone mongod or replica-set member listens on 27017. In a sharded cluster the mongos routers take 27017, while shard members default to 27018 and config servers to 27019 when started with --shardsvr and --configsvr. MongoDB Atlas clusters use 27017 too, usually reached through mongodb+srv:// connection strings that look up hosts in DNS SRV records. Amazon DocumentDB also listens on 27017, while Azure Cosmos DB for MongoDB uses 10255.`,
    ],
    registry: `IANA registers 27017/tcp as mongodb, one of the few registered services this high in the port range.`,
    fw: 'internal',
    verdict: `No. MongoDB should be reachable only from application servers on a private network, or through a VPN or tunnel.`,
    security: [
      `Before version 3.6 (2017), MongoDB packages bound to every interface with access control switched off, and from 2017 onwards ransom campaigns wiped tens of thousands of exposed databases, leaving a note demanding Bitcoin for data that had usually been deleted rather than copied. Since 3.6, mongod binds to localhost by default, but configs copied from old guides, and containers published on public hosts, still expose it.`,
      `Turn on access control (security.authorization: enabled in mongod.conf) and give users only the roles they need, set net.bindIp to localhost and private addresses, require TLS (net.tls.mode: requireTLS) for anything off the host, and stay on a supported, patched release.`,
    ],
    extra: [
      {
        h: 'Docker and port 27017',
        p: [
          `A common way MongoDB ends up public is a container started with -p 27017:27017 on a cloud VM. Docker writes its own iptables rules for published ports and they apply before ufw's, so a ufw deny rule does not protect the container. Publish to the loopback address instead (-p 127.0.0.1:27017:27017), or keep the database on an internal Docker network that only the application container joins.`,
        ],
      },
      {
        h: 'Connection strings and port 27017',
        p: [
          `A plain URI names the port or defaults to it: mongodb://app@db1.example.com:27017,db2.example.com:27017/appdb?replicaSet=rs0. The mongodb+srv:// form never includes a port, because the SRV record supplies host and port for each member. If mongosh reports connect ECONNREFUSED 10.0.1.7:27017, nothing listens at that address, so check net.bindIp before anything else.`,
        ],
      },
    ],
    proc: `mongod or mongos`,
    related: [6379, 3306, 5432, 9200, 11211],
  },
  {
    port: 9200,
    short: 'Elasticsearch',
    service: 'Elasticsearch and OpenSearch REST API',
    transports: ['TCP'],
    group: 'data',
    iana: 'wap-wsp',
    answer: `Port 9200 is the default HTTP port for Elasticsearch and OpenSearch, where clients send REST requests to index and search data.`,
    listens: [
      `The Elasticsearch or OpenSearch Java process listens on 9200 for its REST API and on 9300 for transport traffic between nodes in the cluster. Kibana and OpenSearch Dashboards connect to 9200 and serve their own web interface on 5601, and log shippers such as Logstash, Beats and Fluent Bit write to it.`,
    ],
    registry: `IANA assigns 9200 to wap-wsp, the WAP connectionless session service from the early mobile web, and 9300 to vrace (Virtual Racing Service). Elasticsearch's use of both is de facto.`,
    fw: 'internal',
    verdict: `No. Keep 9200 private and require authentication; open Elasticsearch clusters are behind many of the largest data leaks on record.`,
    security: [
      `Free Elasticsearch had no authentication until the security features became part of the free tier in versions 6.8 and 7.1 (2019), and for years researchers found clusters exposing hundreds of millions of personal records to anyone with a browser. Since 8.0, security is on by default, with TLS and a generated password for the elastic superuser, but clusters upgraded from older versions or run with xpack.security.enabled: false are still exposed.`,
      `Bind network.host to a private address, put 9200 behind a firewall or an authenticating reverse proxy, never expose 9300, and give applications API keys with narrow privileges. Exposed clusters are also wiped by bots that delete every index and leave a ransom note in its place.`,
    ],
    proc: `java (Elasticsearch or OpenSearch)`,
    related: [27017, 6379, 9092, 11211, 443],
  },
  {
    port: 11211,
    short: 'Memcached',
    service: 'Memcached',
    transports: ['TCP', 'UDP'],
    group: 'data',
    iana: 'memcache',
    answer: `Port 11211 is the default port for Memcached, a simple in-memory cache that web applications use to store query results and sessions.`,
    listens: [
      `memcached listens on 11211; distribution packages usually bind it to 127.0.0.1 with -l 127.0.0.1 in /etc/memcached.conf or /etc/sysconfig/memcached. Amazon ElastiCache for Memcached and Google Cloud Memorystore for Memcached use the same port, and PHP, Python and Java client libraries assume it.`,
    ],
    registry: `IANA registers 11211 as memcache for TCP and UDP.`,
    fw: 'internal',
    verdict: `Never. Memcached's default text protocol has no authentication, and its UDP mode made it a record-setting DDoS amplifier.`,
    security: [
      `In February 2018 attackers used open Memcached servers to reflect UDP traffic at GitHub, peaking at 1.35 Tbps, then the largest DDoS ever recorded. A tiny spoofed request to UDP 11211 can draw a reply tens of thousands of times larger; Cloudflare measured amplification of up to about 51,000. Memcached 1.5.6 responded by disabling UDP by default.`,
      `Run older versions with -U 0 to switch UDP off, bind to localhost or a private interface, and firewall TCP 11211 to the application servers. Newer releases support SASL authentication with the binary protocol, but network isolation remains the main control.`,
    ],
    proc: `memcached`,
    related: [6379, 27017, 9200, 123],
  },
  {
    port: 5672,
    short: 'AMQP',
    service: 'AMQP (RabbitMQ)',
    transports: ['TCP'],
    group: 'data',
    iana: 'amqp',
    answer: `Port 5672 is the default port for AMQP, the message-queue protocol spoken by RabbitMQ and other brokers, which applications use to publish and consume messages.`,
    listens: [
      `RabbitMQ's Erlang runtime (beam.smp) listens on 5672 for AMQP 0-9-1 clients and on 5671 for AMQP over TLS. The management plugin adds a web UI and HTTP API on 15672, and clustered nodes use 4369 (epmd) and 25672 for traffic between nodes. Apache ActiveMQ Artemis, Apache Qpid and Azure Service Bus speak AMQP 1.0 on 5672 or 5671.`,
    ],
    registry: `IANA registers 5672 as amqp and 5671 as amqps, so the broker defaults match the registry.`,
    fw: 'internal',
    verdict: `No. Keep the broker private to the services that use it, and never expose the 15672 management UI publicly.`,
    security: [
      `RabbitMQ ships with a guest user (password guest) that, since version 3.3, may only log in from localhost. Deployments that re-enable remote guest access, or create administrators with weak passwords, are the usual way brokers get compromised. Delete or disable guest, create per-application users limited to their own virtual host, require TLS on 5671 for traffic that leaves the host, and firewall 5672, 15672, 4369 and 25672 to the hosts that need them. The Erlang cookie a cluster shares works like a root password for every node.`,
    ],
    proc: `beam.smp (RabbitMQ)`,
    related: [9092, 1883, 8883, 6379],
  },
  {
    port: 9092,
    short: 'Kafka',
    service: 'Apache Kafka broker',
    transports: ['TCP'],
    group: 'data',
    iana: 'XmlIpcRegSvc',
    answer: `Port 9092 is the default port for Apache Kafka brokers, where producers write events and consumers read them.`,
    listens: [
      `Each Kafka broker (a java process) listens on 9092 for clients, set through listeners and advertised.listeners in server.properties. In KRaft mode, which replaced ZooKeeper and is the only mode in Kafka 4.0, controllers commonly use 9093; older clusters also ran ZooKeeper on 2181. Redpanda and Amazon MSK keep 9092 for plaintext clients, and MSK uses 9094 for TLS.`,
    ],
    registry: `IANA assigns 9092 to XmlIpcRegSvc (Xml-Ipc Server Reg); Kafka's use is de facto.`,
    fw: 'internal',
    verdict: `No. Kafka belongs on a private network; expose it to other networks only through TLS listeners with SASL authentication.`,
    security: [
      `A default PLAINTEXT listener has no authentication or encryption: anyone who reaches 9092 can list topics, read every message and write their own. Configure SASL_SSL listeners (SCRAM or mutual TLS), enable an authorizer with ACLs, and leave allow.everyone.if.no.acl.found at false.`,
      `A frequent misconfiguration involves advertised.listeners. Brokers tell clients which host and port to reconnect to, so an internal hostname advertised to external clients breaks their connections, and a public address advertised by mistake can quietly put a cluster on the internet.`,
    ],
    proc: `java (Kafka)`,
    related: [5672, 1883, 9200, 27017],
  },
  // ---------------------------------------------------------------- files
  {
    port: 20,
    short: 'FTP data',
    service: 'FTP data (active mode)',
    transports: ['TCP'],
    group: 'files',
    iana: 'ftp-data',
    answer: `Port 20 is the FTP data port: in active-mode FTP the server opens a connection from its port 20 back to the client to send files and directory listings.`,
    listens: [
      `Nothing really listens on port 20. In active mode the client announces, through a PORT command on the control connection (port 21), which address and port it is waiting on, and the server connects out from port 20. In passive mode, which almost every client now uses by default, the server instead opens a random high port and the client connects to that, so port 20 is not used at all.`,
    ],
    registry: `IANA registers 20 as ftp-data alongside ftp on 21, both from the original FTP specification (RFC 959, 1985).`,
    fw: 'none',
    verdict: `There is nothing to open inbound. Active FTP needs the server to connect out from port 20, one reason passive mode replaced it.`,
    security: [
      `Active mode works badly with NAT and client firewalls, because the server is opening a connection inward to the client. FTP-aware firewall helpers (nf_conntrack_ftp on Linux) read the PORT command to allow it, and that same inspection has been abused to trick firewalls into opening arbitrary ports. Data on port 20 is unencrypted like the rest of plain FTP, so the better course is to drop FTP for SFTP over SSH (port 22) or FTPS.`,
    ],
    proc: `vsftpd, proftpd or pure-ftpd, during active-mode transfers only`,
    outbound: true,
    related: [21, 990, 989, 22, 69],
  },
  {
    port: 21,
    short: 'FTP',
    service: 'File Transfer Protocol (control)',
    transports: ['TCP'],
    group: 'files',
    iana: 'ftp',
    answer: `Port 21 is the FTP control port, where an FTP client logs in and sends commands; the files themselves move over separate data connections.`,
    listens: [
      `vsftpd, ProFTPD and Pure-FTPd are the common FTP servers on Linux, FileZilla Server and IIS FTP on Windows, and many NAS boxes, printers and web hosts still offer FTP on 21. The same daemons often support explicit FTPS, where the client sends AUTH TLS on port 21 to encrypt the control connection.`,
    ],
    registry: `IANA registers 21 as ftp ("File Transfer Protocol [Control]"). It has meant FTP since RFC 959.`,
    fw: 'trusted',
    verdict: `Avoid it. If you must offer FTP, require explicit TLS and open 21 plus a fixed passive range to known addresses; better still, use SFTP on port 22.`,
    security: [
      `Plain FTP sends the USER and PASS commands and every file in clear text, so credentials can be sniffed on any shared network. Anonymous FTP left writable becomes a drop box for malware and pirated files, and FTP logins attract the same brute-force traffic as SSH. Browsers removed FTP support entirely in 2021 (Firefox 90 and Chrome 95), and most users can move to SFTP, which runs over SSH on port 22 with a single, fully encrypted connection.`,
    ],
    proc: `vsftpd, proftpd or pure-ftpd`,
    firewallNote: `Passive mode also needs a data port range. In vsftpd, set pasv_min_port=40000 and pasv_max_port=40100, then open the same range (sudo ufw allow 40000:40100/tcp); otherwise logins succeed but directory listings hang.`,
    related: [20, 22, 990, 989, 69],
  },
  {
    port: 69,
    short: 'TFTP',
    service: 'Trivial File Transfer Protocol',
    transports: ['UDP'],
    group: 'files',
    iana: 'tftp',
    answer: `Port 69 is the UDP port for TFTP, a minimal file transfer protocol with no login, used to network-boot computers and to load firmware and configuration onto network equipment.`,
    desc: `Port 69 is the UDP port for TFTP, a login-free file transfer protocol used for PXE network boot and loading configs onto network devices.`,
    listens: [
      `tftpd-hpa and the TFTP server built into dnsmasq are the usual listeners on Linux. PXE network boot relies on it: the DHCP server tells a booting machine where its boot loader lives, and the machine fetches it over TFTP. IP phones download their configuration this way, and switches and routers back up and restore configs to a TFTP server.`,
    ],
    registry: `IANA registers 69 as tftp on TCP and UDP; the protocol (RFC 1350) uses UDP only, moving each transfer to a random port after the first request.`,
    fw: 'lan',
    verdict: `No. TFTP has no authentication or encryption and should be reachable only on the provisioning network that needs it.`,
    security: [
      `Any client that can reach a TFTP server can download any file it serves, and upload files if writes are enabled. Router and phone configs fetched over TFTP often contain passwords or SIP credentials, so an exposed server leaks them. Keep the TFTP root read-only (tftpd-hpa's --secure flag confines clients to it), restrict it to the provisioning VLAN, and use HTTPS boot or SCP for transfers that cross untrusted networks.`,
    ],
    proc: `in.tftpd or dnsmasq`,
    firewallNote: `Each transfer continues on a random high port after the first packet to 69. On Linux, the nf_conntrack_tftp helper lets those replies through a stateful firewall.`,
    related: [67, 68, 21, 161],
  },
  {
    port: 111,
    short: 'rpcbind',
    service: 'ONC RPC portmapper (rpcbind)',
    transports: ['TCP', 'UDP'],
    group: 'files',
    iana: 'sunrpc',
    answer: `Port 111 is the port for rpcbind (the portmapper), which tells clients where Sun RPC services such as NFS and NIS are listening.`,
    listens: [
      `rpcbind listens on 111 on many Linux systems, often pulled in as a dependency of nfs-utils. When an RPC service starts (mountd, statd and the NFSv3 lock manager, for example) it registers its program number and port with rpcbind, and a client asks port 111 where to find it. NFSv4 talks straight to port 2049 and does not need rpcbind, so NFSv4-only setups can switch it off.`,
    ],
    registry: `IANA registers 111 as sunrpc, after the Sun Microsystems RPC system it was built for (RFC 1833).`,
    fw: 'block',
    verdict: `No. Port 111 should never face the internet, and can usually be disabled if you use only NFSv4.`,
    security: [
      `rpcinfo -p host lists every RPC service and port a machine offers, which is a gift to anyone mapping a network. The portmapper has also been used for DDoS reflection, because a small UDP query to 111 returns a reply 7 to 28 times larger. Disable rpcbind where nothing needs it (systemctl disable --now rpcbind.service rpcbind.socket) and block 111 at the edge everywhere else.`,
    ],
    proc: `rpcbind (or systemd, when socket-activated)`,
    related: [2049, 135, 445, 873],
  },
  {
    port: 135,
    short: 'MS RPC',
    service: 'Microsoft RPC endpoint mapper',
    transports: ['TCP'],
    group: 'files',
    iana: 'epmap',
    answer: `Port 135 is the Microsoft RPC endpoint mapper, which Windows clients contact to find the dynamic port of an RPC or DCOM service such as WMI, Active Directory replication or remote management.`,
    desc: `Port 135 is the Microsoft RPC endpoint mapper, which Windows uses to locate DCOM and RPC services such as WMI and AD replication.`,
    listens: [
      `On every Windows machine the RPC Endpoint Mapper (RpcEptMapper, hosted in svchost.exe) listens on TCP 135. A client asks it where a particular interface lives, gets back a port from the dynamic range 49152 to 65535, and connects there. WMI, DCOM, remote Event Log and Task Scheduler management, Active Directory replication and Exchange all begin this way.`,
    ],
    registry: `IANA registers 135 as epmap ("DCE endpoint resolution"), from the DCE/RPC standard that Microsoft RPC implements.`,
    fw: 'block',
    verdict: `No. Block 135 at the internet edge; inside the network, allow it only between hosts that need remote management or domain traffic.`,
    security: [
      `The Blaster worm spread through port 135 in August 2003, exploiting a buffer overflow in the DCOM RPC interface (MS03-026) on unpatched Windows XP and 2000 machines. Remote code execution bugs in RPC still appear, and the endpoint mapper also helps attackers enumerate services. Lateral-movement tools such as Impacket's wmiexec and dcomexec use 135 plus the dynamic range, so limiting both to admin workstations inside the network is a meaningful defence.`,
    ],
    proc: `svchost.exe (RpcEptMapper and RpcSs)`,
    related: [445, 139, 137, 3389, 88],
  },
  {
    port: 137,
    short: 'NetBIOS Name Service',
    service: 'NetBIOS Name Service',
    transports: ['UDP'],
    group: 'files',
    iana: 'netbios-ns',
    answer: `Port 137 is the NetBIOS Name Service, an old Windows mechanism for finding computers on a local network by name, using UDP broadcasts.`,
    listens: [
      `Windows listens on UDP 137 while NetBIOS over TCP/IP is enabled, which it is by default on most network adapters, and Samba's nmbd provides the same service on Linux and NAS devices. Its siblings are UDP 138 (the datagram service behind the old network browse lists) and TCP 139 (the session service for SMB over NetBIOS). Modern Windows resolves local names with DNS, LLMNR and mDNS first, so NetBIOS lookups are a fallback.`,
    ],
    registry: `IANA registers 137 as netbios-ns on TCP and UDP (RFC 1001 and 1002, 1987), although real traffic is UDP.`,
    fw: 'block',
    verdict: `No. Block 137 to 139 at the edge, and consider disabling NetBIOS over TCP/IP entirely on modern networks.`,
    security: [
      `NetBIOS name queries are broadcast and unauthenticated, so any machine on the segment can answer them. Tools such as Responder answer every failed lookup with their own address, tricking Windows into sending NTLM authentication that can be cracked or relayed. Turning off NetBIOS over TCP/IP (per adapter on the WINS tab of the advanced TCP/IP settings, or through DHCP) and LLMNR (by Group Policy) closes that path. On the internet, port 137 also leaks machine and workgroup names to anyone who asks.`,
    ],
    proc: `System (PID 4) on Windows, nmbd on Linux`,
    related: [139, 445, 135, 5353],
  },
  {
    port: 139,
    short: 'NetBIOS Session',
    service: 'NetBIOS Session Service (SMB over NetBIOS)',
    transports: ['TCP'],
    group: 'files',
    iana: 'netbios-ssn',
    answer: `Port 139 is the NetBIOS Session Service, which carried Windows file and printer sharing (SMB) before Windows 2000 moved SMB directly onto port 445.`,
    listens: [
      `Windows still listens on TCP 139 while NetBIOS over TCP/IP is enabled, and Samba's smbd listens on both 445 and 139 by default (smb ports = 445 139). Current clients try 445 first and fall back to 139 only for old devices, such as early NAS boxes and printers that speak SMB1 over NetBIOS.`,
    ],
    registry: `IANA registers 139 as netbios-ssn. SMB over NetBIOS on 139 and direct SMB on 445 carry the same file-sharing protocol, framed differently.`,
    fw: 'block',
    verdict: `No. Port 139 should be closed at the internet edge, and can usually be switched off inside the network too.`,
    security: [
      `Exposure on 139 is the same as on 445: SMB authentication, file shares and the vulnerabilities that come with them. Devices that only work over 139 usually also need SMB1, the protocol version EternalBlue exploited, which is a good reason to retire them. Null sessions on 139 let older Windows versions list users and shares without a password, which is why enumeration tools such as enum4linux still probe it first.`,
    ],
    proc: `System (PID 4) on Windows, smbd on Linux`,
    related: [445, 137, 135, 2049],
  },
  {
    port: 445,
    short: 'SMB',
    service: 'Server Message Block (SMB)',
    transports: ['TCP'],
    group: 'files',
    iana: 'microsoft-ds',
    answer: `Port 445 is used by SMB (Server Message Block), the Windows file and printer sharing protocol, which also carries Active Directory traffic and Samba shares.`,
    listens: [
      `Every Windows machine with file and printer sharing listens on TCP 445 through the kernel's SMB server driver, which is why the owning process shows as System, PID 4. Samba's smbd provides SMB on Linux, macOS has its own SMB server for File Sharing, and NAS appliances from Synology to TrueNAS serve their shares on 445. Domain controllers depend on it for Group Policy (the SYSVOL and NETLOGON shares) and for RPC over named pipes.`,
      `Clients use it as well: mapping \\\\server\\share in File Explorer, connecting to smb://server/share in the macOS Finder, or mount -t cifs on Linux all open a connection to 445.`,
    ],
    registry: `IANA's name for 445 is microsoft-ds (Microsoft Directory Services). Windows 2000 introduced SMB directly over TCP on 445, without the NetBIOS layer that port 139 needs.`,
    fw: 'lan',
    verdict: `Never from the internet. SMB belongs on local and internal networks, and many ISPs block 445 for exactly that reason.`,
    security: [
      `Port 445 carried the two most destructive worms of the last decade. EternalBlue, an NSA exploit leaked in 2017, abused a flaw in SMBv1 (MS17-010) and powered WannaCry, which hit more than 200,000 computers in 150 countries that May, and NotPetya a month later. SMBGhost (CVE-2020-0796) showed that SMBv3 compression could be wormable too.`,
      `Beyond worms, reachable SMB leaks NTLM hashes: a document or link pointing at \\\\attacker-ip\\share makes Windows try to authenticate to it. Block 445 inbound and outbound at the internet edge, remove SMBv1 (Windows 10 version 1709 and later no longer install it), require SMB signing (on by default for all connections since Windows 11 24H2) and use SMB encryption for sensitive shares. For remote access, put SMB behind a VPN or use SMB over QUIC, which Windows Server 2025 offers on UDP 443.`,
    ],
    extra: [
      {
        h: 'Port 445 vs port 139',
        p: [
          `Both carry SMB. Port 139 wraps it in the NetBIOS session layer, a legacy of LAN Manager; port 445 runs SMB straight over TCP. Windows tries 445 first and uses 139 only if NetBIOS is enabled and 445 fails. On a modern network 445 is the one that matters, and 137 to 139 can usually be switched off.`,
        ],
      },
      {
        h: 'Testing SMB connectivity',
        p: [
          `When a share will not mount, Test-NetConnection fileserver -Port 445 on Windows, or nc -vz fileserver 445 elsewhere, shows whether the port is reachable at all. Tests against servers on the internet often fail from home because so many ISPs block 445, which is also why mounting an Azure Files share over SMB from home frequently needs a VPN.`,
        ],
      },
    ],
    proc: `System (PID 4) on Windows, smbd on Linux and NAS devices`,
    firewallNote: `Allow 445 only from the local subnets that use the shares; at the internet edge, block it in both directions so a malicious link cannot make Windows send credentials outward.`,
    related: [139, 137, 135, 2049, 3389, 88],
  },
  {
    port: 515,
    short: 'LPD',
    service: 'Line Printer Daemon',
    transports: ['TCP'],
    group: 'files',
    iana: 'printer',
    answer: `Port 515 is the port for LPD (Line Printer Daemon), the original Unix network printing protocol, which many office printers still accept.`,
    listens: [
      `Network printers and print servers often accept LPD jobs on 515 alongside IPP (631) and raw printing on 9100. CUPS can receive LPD jobs through its cups-lpd helper, and Windows offers an optional LPD Print Service. On the sending side, CUPS queues with an lpd:// URI and the Windows LPR Port Monitor deliver to it.`,
    ],
    registry: `IANA registers 515 as printer ("spooler"), from RFC 1179 (1990).`,
    fw: 'lan',
    verdict: `No. Printing ports belong on the local network only.`,
    security: [
      `LPD has no authentication or encryption: anyone who can reach 515 can send jobs, and printer firmware has a long record of bugs reachable through print protocols. In late 2018 a prankster pushed messages to roughly 50,000 internet-exposed printers through ports 515, 631 and 9100, a harmless demonstration of what a less playful attacker could send. Keep printers on an internal VLAN and route jobs through a print server.`,
    ],
    proc: `the printer's firmware, or cups-lpd`,
    related: [631, 445, 161, 5353],
  },
  {
    port: 631,
    short: 'IPP',
    service: 'Internet Printing Protocol (CUPS)',
    transports: ['TCP', 'UDP'],
    group: 'files',
    iana: 'ipp, ipps',
    answer: `Port 631 is the port for IPP, the Internet Printing Protocol, which CUPS on macOS and Linux and most network printers use to accept print jobs and report status.`,
    listens: [
      `cupsd listens on TCP 631 on macOS and most Linux desktops, normally on localhost only, and serves its web admin interface at http://localhost:631. Network printers accept IPP and IPP Everywhere jobs on 631, and AirPrint and Mopria find them through mDNS (port 5353) before printing over IPP. IPPS, the TLS version, uses the same number. On Linux, cups-browsed historically listened on UDP 631 for printer announcements.`,
    ],
    registry: `IANA registers 631 as ipp on TCP and UDP, and ipps (IPP over HTTPS) on TCP 631 too. UDP 631 was only ever used by CUPS's own printer-browsing protocol.`,
    fw: 'lan',
    verdict: `No. Keep 631 on the local network; CUPS does not need to be reachable from the internet.`,
    security: [
      `In September 2024 researchers disclosed a chain of CUPS bugs (CVE-2024-47176 and related) in which cups-browsed accepted printer announcements on UDP 631 from any address. One packet could add a malicious printer whose attributes ran commands when someone printed to it. Distributions patched it and many now disable cups-browsed; if you do not need automatic discovery of legacy CUPS printers, stop cups-browsed and block UDP 631 entirely.`,
    ],
    proc: `cupsd (TCP) and cups-browsed (UDP)`,
    related: [515, 5353, 445, 161],
  },
  {
    port: 873,
    short: 'rsync',
    service: 'rsync daemon',
    transports: ['TCP'],
    group: 'files',
    iana: 'rsync',
    answer: `Port 873 is the port for the rsync daemon, which serves files for efficient incremental copying, mostly for software mirrors and backups.`,
    listens: [
      `rsync --daemon (often a systemd service reading /etc/rsyncd.conf) listens on 873 and exposes named modules, as in rsync rsync://mirror.example.com/ubuntu/. Linux distribution mirrors are the biggest users. Most everyday rsync runs never touch 873: rsync user@host:/path uses SSH on port 22 and starts a temporary rsync process at the far end.`,
    ],
    registry: `IANA registers 873 as rsync for TCP and UDP; the daemon protocol uses TCP only.`,
    fw: 'trusted',
    verdict: `Only for deliberately public mirrors. Private backup targets should use rsync over SSH instead.`,
    security: [
      `The daemon protocol is unencrypted, and modules without auth users and a secrets file are readable by anyone. Scans regularly find open rsync servers exposing backups, configuration directories and whole home folders. In January 2025 Google researchers disclosed six rsync vulnerabilities, including a heap overflow (CVE-2024-12084) that let an anonymous client with read access run code on the server; version 3.4.0 fixed them. Set read only = yes, use hosts allow, and keep the daemon patched.`,
    ],
    proc: `rsync`,
    related: [22, 2049, 21, 445],
  },
  {
    port: 989,
    short: 'FTPS data',
    service: 'FTP data over implicit TLS',
    transports: ['TCP'],
    group: 'files',
    iana: 'ftps-data',
    answer: `Port 989 is the data port for implicit FTPS, the TLS-wrapped counterpart of FTP's port 20, used only for active-mode transfers on servers that run FTPS on port 990.`,
    listens: [
      `In practice almost nothing uses 989. Implicit FTPS servers such as FileZilla Server, IIS FTP and ProFTPD with mod_tls run their control channel on 990, and clients nearly always choose passive mode, where data flows over a negotiated high port instead of 989.`,
    ],
    registry: `IANA registers 989 as ftps-data and 990 as ftps, from the late 1990s, when each TLS-wrapped protocol got its own port numbers.`,
    fw: 'none',
    verdict: `There is normally nothing to open: active-mode FTPS is rare, and passive mode uses its own port range.`,
    security: [
      `Data on 989 is protected by the same TLS settings as the control connection on 990, so the weak points are certificate validation and the FTP server itself. Firewalls cannot read encrypted FTP commands to open data ports automatically, which makes FTPS awkward through NAT. SFTP over port 22 avoids the problem with a single connection.`,
    ],
    proc: `the FTPS server process`,
    outbound: true,
    related: [990, 21, 20, 22],
  },
  {
    port: 990,
    short: 'FTPS',
    service: 'FTP over implicit TLS',
    transports: ['TCP'],
    group: 'files',
    iana: 'ftps',
    answer: `Port 990 is the control port for implicit FTPS, where the client starts a TLS handshake immediately, before any FTP commands are sent.`,
    listens: [
      `FileZilla Server, IIS FTP, ProFTPD and vsftpd (with implicit_ssl=YES) can serve implicit FTPS on 990, and some managed file transfer products default to it. Explicit FTPS, where clients connect to port 21 and send AUTH TLS, is more common, and RFC 4217 standardises only that explicit form.`,
    ],
    registry: `IANA registers 990 as ftps ("ftp protocol, control, over TLS/SSL"). The IETF never standardised implicit FTPS, but the registration and the convention remain.`,
    fw: 'trusted',
    verdict: `Only if partners require FTPS; restrict it to their addresses and open a fixed passive range alongside it.`,
    security: [
      `Implicit TLS on 990 protects passwords and files in transit, which makes it far safer than plain FTP on 21, but it keeps FTP's operational baggage: a second data connection, passive port ranges and NAT trouble. Use modern TLS settings, require strong passwords or client certificates, and keep the server patched. Where both sides can choose, SFTP on port 22 does the same job over one port.`,
    ],
    proc: `the FTPS server process`,
    firewallNote: `Open the passive data range as well, matching the server's setting (for example 50000 to 50100), because a firewall cannot read the encrypted PASV replies to open data ports on the fly.`,
    related: [989, 21, 20, 22],
  },
  {
    port: 2049,
    short: 'NFS',
    service: 'Network File System',
    transports: ['TCP', 'UDP'],
    group: 'files',
    iana: 'nfs',
    answer: `Port 2049 is the port for NFS (Network File System), which lets Linux and Unix machines mount directories shared by a file server.`,
    listens: [
      `The kernel NFS server (nfsd threads, started by nfs-server.service) listens on 2049. NFSv4 needs only TCP 2049, while NFSv3 also relies on rpcbind on 111 plus mountd, statd and the lock manager on their own ports. NAS appliances, Amazon EFS, Google Filestore and NFS shares on Azure Files all serve NFS on 2049.`,
    ],
    registry: `IANA registers 2049 as nfs, and also lists an unrelated shilp entry on the same number with a conflict note. NFS is the only use anyone meets in practice.`,
    fw: 'lan',
    verdict: `No. NFS belongs on trusted internal networks; an export reachable from the internet invites data theft.`,
    security: [
      `Classic NFS (AUTH_SYS) trusts the user and group IDs the client claims, so any machine allowed by /etc/exports can read files as any user except root, which root_squash maps to nobody. That makes the export list the real access control: name specific hosts or subnets, never export to *, and use read-only exports where you can. For authentication and encryption, use NFSv4 with Kerberos (sec=krb5p) or a VPN between sites. Internet scans regularly find NFS servers exporting home directories to everyone.`,
    ],
    proc: `nfsd (kernel threads, so ss shows the socket with no process name)`,
    related: [111, 445, 873, 139],
  },
  // ---------------------------------------------------------------- infra
  {
    port: 53,
    short: 'DNS',
    service: 'Domain Name System',
    transports: ['UDP', 'TCP'],
    group: 'infra',
    iana: 'domain',
    answer: `Port 53 is the port for DNS, the system that turns names like example.com into IP addresses; lookups normally use UDP 53 and fall back to TCP 53 for large answers and zone transfers.`,
    desc: `Port 53 is the DNS port: lookups use UDP 53 and fall back to TCP 53 for large answers and zone transfers.`,
    listens: [
      `Two kinds of server listen on 53. Recursive resolvers answer lookups for clients: the router on a home network, systemd-resolved's stub on 127.0.0.53 on Ubuntu, dnsmasq, Unbound, Pi-hole and AdGuard Home, Windows DNS Server on domain controllers, and public resolvers such as 1.1.1.1, 8.8.8.8 and 9.9.9.9. Authoritative servers answer for the zones they host: BIND, PowerDNS, Knot and NSD, and services such as Cloudflare DNS and Amazon Route 53, whose name nods to the port.`,
      `Every device is also a DNS client, sending queries from a random high port to port 53 on its configured resolver.`,
    ],
    registry: `IANA registers 53 as domain ("Domain Name Server") on TCP and UDP. DNS has used it since RFC 1035 (1987), and RFC 7766 (2016) made TCP support mandatory for every DNS server, not just a fallback.`,
    fw: 'lan',
    verdict: `Only on authoritative servers for public zones. A recursive resolver must answer your own networks and nobody else.`,
    security: [
      `An open resolver, one that answers recursive queries from anyone on the internet, is a ready-made DDoS weapon. Attackers send small queries with the victim's address forged as the source, and the resolver fires much larger answers at the victim; the 2013 attack on Spamhaus peaked at around 300 Gbps this way. Restrict recursion to your own networks (allow-recursion in BIND, access-control in Unbound) and enable response rate limiting on authoritative servers.`,
      `Plain DNS on 53 is unencrypted, so anyone on the path sees which names you look up and can tamper with the answers. DNSSEC lets resolvers verify answers, and DNS over TLS on port 853 or DNS over HTTPS on 443 hides queries from the local network. Limit zone transfers (AXFR over TCP 53) to your secondary servers, or anyone can download the full list of hostnames in a zone.`,
    ],
    extra: [
      {
        h: 'Why DNS uses both UDP and TCP on port 53',
        p: [
          `UDP keeps ordinary lookups fast: one small packet out, one back, no handshake. Classic DNS capped UDP answers at 512 bytes; EDNS(0) lets clients advertise a bigger buffer, and DNS Flag Day 2020 settled on 1232 bytes to avoid IP fragmentation. When an answer is still too large, the server sets the truncation (TC) bit and the client retries over TCP 53. Zone transfers, large DNSSEC responses and long TXT records depend on TCP, so a firewall that allows only UDP 53 causes intermittent failures that are hard to trace.`,
        ],
      },
      {
        h: 'Port 53 already in use',
        p: [
          `On Ubuntu and other systemd distributions, systemd-resolved runs a stub resolver on 127.0.0.53:53, so installing Pi-hole, dnsmasq or BIND fails with "address already in use". Setting DNSStubListener=no in /etc/systemd/resolved.conf and restarting systemd-resolved frees the port. On Windows the DNS Server role and Internet Connection Sharing are the usual holders. On macOS, mDNSResponder resolves names without binding port 53, so a listener there is usually dnsmasq or a VPN client.`,
        ],
      },
    ],
    proc: `systemd-resolved, dnsmasq, named (BIND), unbound, pihole-FTL, or dns.exe on Windows Server`,
    firewallNote: `For an authoritative server that hosts public zones, allow 53 from anywhere on both UDP and TCP instead of from the local subnet.`,
    related: [853, 5353, 67, 123, 443],
  },
  {
    port: 67,
    short: 'DHCP server',
    service: 'DHCP and BOOTP server',
    transports: ['UDP'],
    group: 'infra',
    iana: 'bootps',
    answer: `Port 67 is the UDP port DHCP servers listen on to hand out IP addresses, gateways and DNS settings to devices joining a network.`,
    listens: [
      `On a home network the DHCP server is the router itself; in offices it is Windows Server DHCP, ISC Kea (successor to the retired ISC DHCP server), dnsmasq or the firewall appliance. A device joining the network broadcasts a DHCPDISCOVER from port 68 to 255.255.255.255 port 67, and the server's offer comes back to port 68. Relay agents on routers (ip helper-address on Cisco) forward those broadcasts to a central server on another subnet.`,
    ],
    registry: `IANA registers 67 as bootps (Bootstrap Protocol Server) and 68 as bootpc. DHCP (RFC 2131) kept BOOTP's ports so it could share relay agents with it.`,
    fw: 'lan',
    verdict: `No. DHCP only makes sense on the local network segment and should never cross the internet edge.`,
    security: [
      `DHCP has no authentication, so any device can answer. A rogue DHCP server, whether a home router plugged into an office port or an attacker's laptop, can hand out its own address as the gateway or DNS server and quietly intercept traffic. Managed switches stop this with DHCP snooping, which accepts offers only from trusted ports. DHCP starvation attacks exhaust the address pool with fake requests; port security and per-port limits blunt them.`,
    ],
    proc: `dnsmasq, kea-dhcp4, dhcpd, or svchost.exe (DHCPServer) on Windows Server`,
    firewallNote: `Clients that have no address yet send from 0.0.0.0, so a rule that filters DHCP by source subnet would drop them. Allow UDP 67 on the LAN-facing interface instead, as these rules do.`,
    fwCustom: {
      ufw: `sudo ufw allow in on eth1 to any port 67 proto udp`,
      firewalld: `sudo firewall-cmd --permanent --zone=internal --add-service=dhcp\nsudo firewall-cmd --reload`,
      windows: `New-NetFirewallRule -DisplayName "DHCP server" -Direction Inbound -Protocol UDP -LocalPort 67 -InterfaceAlias "Ethernet 2" -Action Allow`,
    },
    related: [68, 69, 53, 123],
  },
  {
    port: 68,
    short: 'DHCP client',
    service: 'DHCP and BOOTP client',
    transports: ['UDP'],
    group: 'infra',
    iana: 'bootpc',
    answer: `Port 68 is the UDP port DHCP clients use to receive address offers and lease renewals from a DHCP server on port 67.`,
    listens: [
      `Every device that gets its address automatically has a DHCP client bound to UDP 68: dhclient, systemd-networkd or NetworkManager's internal client on Linux, the IPConfiguration agent inside configd on macOS, and the DHCP Client service (in svchost.exe) on Windows. The client broadcasts from 68 to port 67 and listens on 68 for the reply.`,
    ],
    registry: `IANA registers 68 as bootpc (Bootstrap Protocol Client). DHCP inherited it from BOOTP, which is why both ends of the exchange use fixed, privileged ports.`,
    fw: 'none',
    verdict: `There is nothing to open. Host firewalls already let DHCP replies in (ufw's default rules and Windows' Core Networking rules include them), and port 68 should never be reachable from beyond the local segment.`,
    security: [
      `The risk on the client side is trusting a rogue server: a client accepts the first offer it receives, including the gateway and DNS settings inside it. DHCP snooping on the switch is the network-level fix. Client bugs matter too: CVE-2018-1111 let a malicious DHCP server run commands as root on Red Hat systems through NetworkManager's dhclient integration script, simply by sending crafted options to port 68.`,
    ],
    proc: `dhclient, systemd-networkd, NetworkManager, configd on macOS, or svchost.exe (Dhcp) on Windows`,
    related: [67, 53, 5353, 123],
  },
  {
    port: 88,
    short: 'Kerberos',
    service: 'Kerberos authentication',
    transports: ['TCP', 'UDP'],
    group: 'infra',
    iana: 'kerberos',
    answer: `Port 88 is the Kerberos port, where clients ask a Key Distribution Center (KDC) for the tickets that prove their identity, most often to Active Directory domain controllers.`,
    desc: `Port 88 is the Kerberos port, where clients get authentication tickets from a Key Distribution Center such as an Active Directory DC.`,
    listens: [
      `Every Active Directory domain controller runs the KDC inside lsass.exe on TCP and UDP 88. On Linux and Unix, MIT Kerberos (krb5kdc) and Heimdal provide KDCs, and FreeIPA and Samba AD bundle one. Clients send an AS-REQ at logon to get a ticket-granting ticket, then a TGS-REQ for each service they use. Password changes go to kpasswd on port 464.`,
    ],
    registry: `IANA registers 88 as kerberos for TCP and UDP. Kerberos 5 (RFC 4120) sends small messages over UDP and moves to TCP when a reply is too large for one datagram, which is common in big AD domains with many group memberships.`,
    fw: 'internal',
    verdict: `No. Kerberos should be reachable only from domain members and internal networks; remote users should come in over a VPN.`,
    security: [
      `Kerberos protects passwords well on the wire, so Active Directory attacks go after its tickets instead. AS-REP roasting requests tickets for accounts without pre-authentication and cracks them offline; Kerberoasting requests service tickets for accounts with SPNs and cracks the service account's password; golden and silver tickets forge tickets with stolen keys. Long random passwords or group-managed service accounts, AES-only encryption types instead of RC4, and monitoring for unusual ticket requests are the standard defences. Exposing 88 to the internet adds password guessing against every domain account.`,
    ],
    proc: `lsass.exe on domain controllers, krb5kdc on Linux`,
    related: [389, 636, 445, 135, 53],
  },
  {
    port: 123,
    short: 'NTP',
    service: 'Network Time Protocol',
    transports: ['UDP'],
    group: 'infra',
    iana: 'ntp',
    answer: `Port 123 is the UDP port for NTP, the Network Time Protocol that keeps computer clocks synchronised to within milliseconds.`,
    listens: [
      `Time servers run chronyd (the default on RHEL and Fedora), ntpd or NTPsec, and the Windows Time service (w32time) lets domain controllers serve time to the domain. Desktop clients such as systemd-timesyncd and macOS's timed send queries from a random port to port 123 on servers like time.apple.com, time.windows.com or pool.ntp.org, and do not listen themselves.`,
    ],
    registry: `IANA registers 123 as ntp on TCP and UDP; NTP uses UDP only. Network Time Security (NTS, RFC 8915) adds a TLS key exchange on TCP 4460 before switching to authenticated NTP on UDP 123.`,
    fw: 'lan',
    verdict: `Clients need only outbound UDP 123. Serve time to the internet only if you join the NTP Pool or do so deliberately, with monlist gone and rate limiting on.`,
    security: [
      `Old ntpd versions answered a monlist query with the last 600 clients they had seen, a reply around 200 times larger than the request. Attackers forged the victim's address and turned thousands of NTP servers into amplifiers; in February 2014 one attack on Cloudflare customers reached about 400 Gbps. ntpd 4.2.7p26 and later removed monlist, and chrony never had it.`,
      `Time is also a security dependency: TLS certificate checks, Kerberos tickets (five minutes of skew by default) and TOTP codes all fail when clocks drift, so use several sources, or NTS, which chrony supports from version 4.0.`,
    ],
    proc: `chronyd, ntpd, or svchost.exe (W32Time) on Windows`,
    related: [53, 67, 161, 88],
  },
  {
    port: 161,
    short: 'SNMP',
    service: 'Simple Network Management Protocol',
    transports: ['UDP'],
    group: 'infra',
    iana: 'snmp',
    answer: `Port 161 is the UDP port SNMP agents listen on so monitoring systems can read (and sometimes change) settings and counters on routers, switches, printers and servers.`,
    desc: `Port 161 is the UDP port SNMP agents listen on so monitoring systems can poll routers, switches, printers and servers.`,
    listens: [
      `Network equipment from Cisco, Juniper, HPE Aruba and others runs an SNMP agent on 161, as do printers, UPS units, NAS boxes and Linux servers with net-snmp's snmpd. Monitoring platforms such as LibreNMS, Zabbix, PRTG and SolarWinds poll it to graph interface traffic, CPU load and temperatures. Devices send unsolicited alerts the other way, as traps to port 162.`,
    ],
    registry: `IANA registers 161 as snmp and 162 as snmptrap on TCP and UDP; SNMP almost always runs over UDP.`,
    fw: 'trusted',
    verdict: `No. Allow 161 only from your monitoring servers, never from the internet.`,
    security: [
      `SNMPv1 and v2c guard access with a community string sent in clear text, and the factory defaults are often public for reading and private for writing. A write community lets an attacker change device configuration, and even read access leaks interface lists, ARP tables and sometimes whole configs. SNMP has also been used for DDoS reflection, because a small GetBulk request returns a much larger reply.`,
      `Use SNMPv3 with authPriv (SHA authentication and AES encryption), remove the public and private communities, restrict agent access lists to the monitoring hosts, and disable SNMP on devices nobody polls.`,
    ],
    proc: `snmpd`,
    related: [162, 514, 123, 22],
  },
  {
    port: 162,
    short: 'SNMP traps',
    service: 'SNMP trap receiver',
    transports: ['UDP'],
    group: 'infra',
    iana: 'snmptrap',
    answer: `Port 162 is the UDP port where monitoring systems receive SNMP traps and informs, the alerts devices send when something changes, such as a link going down.`,
    listens: [
      `Trap receivers listen on 162: net-snmp's snmptrapd and the collectors built into Zabbix, LibreNMS, PRTG, SolarWinds and other monitoring platforms. Devices are configured with the receiver's address (snmp-server host on Cisco IOS) and send traps without being polled. Informs are acknowledged traps, resent until the receiver confirms them.`,
    ],
    registry: `IANA registers 162 as snmptrap on TCP and UDP.`,
    fw: 'trusted',
    verdict: `No. Accept traps only from your own devices' management addresses.`,
    security: [
      `SNMPv1 and v2c traps carry only a community string, so anyone who can reach 162 can inject fake alerts or flood the receiver. Trap contents also end up in logs and web dashboards, which has led to injection bugs in monitoring software. Accept traps only from known device ranges, use SNMPv3 with authentication where devices support it, and keep the receiver off the internet.`,
    ],
    proc: `snmptrapd or the monitoring platform's collector`,
    related: [161, 514, 123],
  },
  {
    port: 179,
    short: 'BGP',
    service: 'Border Gateway Protocol',
    transports: ['TCP'],
    group: 'infra',
    iana: 'bgp',
    answer: `Port 179 is the TCP port for BGP, the Border Gateway Protocol that routers use to exchange internet routes between networks.`,
    listens: [
      `Routers that speak BGP, from Cisco, Juniper, Arista and Nokia hardware to software routers such as FRRouting, BIRD and OpenBGPD, listen on 179 and open sessions to configured neighbours. ISPs and cloud providers peer this way at internet exchanges, and BGP also runs inside data centres and Kubernetes networks: Calico, Cilium and MetalLB use it to advertise pod and service addresses to the physical network.`,
    ],
    registry: `IANA registers 179 as bgp on TCP, UDP and SCTP. BGP-4 (RFC 4271) runs over TCP only.`,
    fw: 'trusted',
    verdict: `Only to your configured BGP neighbours. Everyone else should be filtered before they reach the router's control plane.`,
    security: [
      `A BGP session is a long-lived TCP connection, so the classic attack resets it with spoofed TCP packets, dropping every route learned from that peer. TCP-AO (RFC 5925), or the older TCP MD5 signature option (RFC 2385), authenticates each segment, and GTSM (RFC 5082) makes routers ignore packets that did not come from a directly connected neighbour. The bigger risks live inside BGP itself: route leaks and hijacks, such as the 2008 Pakistan Telecom announcement that took YouTube offline worldwide, which RPKI route origin validation and prefix filtering address.`,
    ],
    proc: `bgpd (FRRouting or OpenBGPD), bird`,
    related: [22, 161, 123, 53],
  },
  {
    port: 389,
    short: 'LDAP',
    service: 'Lightweight Directory Access Protocol',
    transports: ['TCP', 'UDP'],
    group: 'infra',
    iana: 'ldap',
    answer: `Port 389 is the port for LDAP, the directory protocol applications use to look up users and groups and to check passwords against Active Directory, OpenLDAP and similar directories.`,
    desc: `Port 389 is the LDAP port, used to look up users and groups and check passwords against Active Directory and OpenLDAP directories.`,
    listens: [
      `Active Directory domain controllers listen on 389, over TCP for LDAP and over UDP for the CLDAP pings clients use to find a nearby DC, and on 3268 for the Global Catalog. OpenLDAP's slapd, 389 Directory Server (named after the port), FreeIPA and Samba AD serve LDAP on Linux. VPN concentrators, Wi-Fi controllers, Jenkins, GitLab and many web apps bind to LDAP to authenticate users.`,
    ],
    registry: `IANA registers 389 as ldap on TCP and UDP. LDAP over TLS has its own port, 636.`,
    fw: 'internal',
    verdict: `No. Directory servers belong on internal networks; outside applications should reach them over a VPN or through a federation service.`,
    security: [
      `A simple bind on 389 without StartTLS sends the password in clear text, and unsigned LDAP lets an attacker in the middle relay NTLM authentication to a domain controller. Microsoft's guidance is to require LDAP signing and channel binding on DCs, and Windows Server 2025 requires signing by default on new deployments. CLDAP on UDP 389 has been abused for DDoS reflection with amplification of roughly 50 to 70 times, so it must never be reachable from outside. Disable anonymous binds so the directory cannot be enumerated without credentials.`,
    ],
    proc: `lsass.exe on domain controllers, slapd, or ns-slapd (389 Directory Server)`,
    related: [636, 88, 445, 135, 53],
  },
  {
    port: 514,
    short: 'Syslog',
    service: 'Syslog over UDP',
    transports: ['UDP'],
    group: 'infra',
    iana: 'syslog (UDP), shell (TCP)',
    answer: `Port 514 is the traditional UDP port for syslog, where routers, firewalls and servers send log messages to a central log collector.`,
    listens: [
      `rsyslog and syslog-ng on Linux, and log platforms such as Graylog, Splunk, Elastic and Wazuh, accept syslog on UDP 514 once configured to; rsyslog needs module(load="imudp") and input(type="imudp" port="514"). Network devices are the main senders: logging host 10.0.0.20 on Cisco IOS points a router at a collector.`,
    ],
    registry: `The registration splits by protocol: UDP 514 is syslog, but TCP 514 is shell, the old BSD rsh service. Syslog over TCP therefore has its own registered ports, 601 for reliable delivery and 6514 for syslog over TLS (RFC 5425), although many setups simply run plain TCP on 514.`,
    fw: 'lan',
    verdict: `No. Accept syslog only from your own devices; an open collector lets anyone forge or flood your logs.`,
    security: [
      `UDP syslog has no authentication, no encryption and no delivery guarantee: anyone can spoof messages into your logs, and messages lost in transit vanish silently. For anything that matters to security monitoring, send logs over TCP with TLS on 6514 and restrict which hosts may connect. If TCP 514 is open on a machine, check what owns it: it may be an rsh daemon, a 1980s remote shell that trusts hostnames and should not be running.`,
    ],
    proc: `rsyslogd or syslog-ng`,
    related: [162, 161, 123, 22],
  },
  {
    port: 636,
    short: 'LDAPS',
    service: 'LDAP over TLS',
    transports: ['TCP'],
    group: 'infra',
    iana: 'ldaps',
    answer: `Port 636 is the port for LDAPS, LDAP wrapped in TLS from the start, used to query directories such as Active Directory without exposing passwords on the wire.`,
    listens: [
      `Active Directory domain controllers listen on 636 once they hold a suitable server certificate (from AD Certificate Services or a public CA), and on 3269 for the Global Catalog over TLS. OpenLDAP, 389 Directory Server and FreeIPA serve LDAPS when configured with a certificate. Typical clients are applications that check logins against a directory: VPNs, RADIUS servers for Wi-Fi, and SaaS sync agents.`,
    ],
    registry: `IANA registers 636 as ldaps ("ldap protocol over TLS/SSL (was sldap)"). The IETF standardised StartTLS on port 389 instead, but implicit TLS on 636 never went away and is what most products configure.`,
    fw: 'internal',
    verdict: `No, in most designs. Keep 636 internal and use a VPN or a cloud directory service for outside applications.`,
    security: [
      `LDAPS fixes the clear-text password problem of 389, provided clients validate the server certificate. Many LDAP client libraries and appliances have shipped with certificate checks off, which reopens the door to interception. Use a certificate whose name matches the hostname clients connect to, require TLS 1.2 or later, and watch certificate expiry, because a lapsed DC certificate silently breaks every application that binds over 636.`,
    ],
    proc: `lsass.exe on domain controllers, or slapd`,
    related: [389, 88, 443, 445],
  },
  {
    port: 853,
    short: 'DNS over TLS',
    service: 'DNS over TLS and DNS over QUIC',
    transports: ['TCP', 'UDP'],
    group: 'infra',
    iana: 'domain-s',
    answer: `Port 853 is the port for DNS over TLS (DoT), which encrypts DNS lookups between a device and its resolver, and for DNS over QUIC on UDP 853.`,
    listens: [
      `Public resolvers offer DoT on 853, including Cloudflare (one.one.one.one), Google (dns.google), Quad9 (dns.quad9.net) and AdGuard. Android's Private DNS setting uses DoT, Unbound, Knot Resolver and dnsdist can serve it, and systemd-resolved uses it as a client with DNSOverTLS=yes. DNS over QUIC (RFC 9250) runs on UDP 853 and is offered by AdGuard DNS among others.`,
    ],
    registry: `IANA registers 853 as domain-s: TCP for DNS over TLS (RFC 7858, 2016), and UDP for DNS over DTLS and DNS over QUIC.`,
    fw: 'lan',
    verdict: `Open it only on a resolver you run for your own devices or for the public; clients need only outbound TCP 853.`,
    security: [
      `DoT encrypts the queries but uses a dedicated port, so a network administrator can see that encrypted DNS is in use and block it, pushing devices back to plain port 53. DNS over HTTPS on 443 is harder to single out for that reason. A DoT resolver open to the internet carries the same abuse risks as any public resolver, so rate-limit it, and if it is meant only for your own devices, restrict it by address.`,
    ],
    proc: `unbound, kresd, dnsdist or AdGuardHome`,
    related: [53, 443, 5353, 123],
  },
  {
    port: 5353,
    short: 'mDNS',
    service: 'Multicast DNS (Bonjour, Avahi)',
    transports: ['UDP'],
    group: 'infra',
    iana: 'mdns',
    answer: `Port 5353 is the UDP port for multicast DNS (mDNS), which lets devices on a local network find each other by .local names and advertise services such as AirPlay, AirPrint and Chromecast without a DNS server.`,
    desc: `Port 5353 is the UDP port for multicast DNS (mDNS), which Bonjour, Avahi, AirPlay, AirPrint and Chromecast use for local discovery.`,
    listens: [
      `mDNSResponder on macOS and iOS, avahi-daemon on Linux and the DNS Client service on Windows 10 and 11 all listen on UDP 5353 and join the multicast groups 224.0.0.251 and ff02::fb. Printers, smart speakers, TVs, Home Assistant and Chromecast devices answer queries for service types such as _ipp._tcp, _airplay._tcp and _googlecast._tcp, and browsers like Chrome open 5353 for local discovery too.`,
    ],
    registry: `IANA registers 5353 as mdns. Multicast DNS (RFC 6762) and DNS-Based Service Discovery (RFC 6763) are the standards behind Apple's Bonjour.`,
    fw: 'lan',
    verdict: `No. mDNS is link-local by design and should never leave the local network.`,
    security: [
      `mDNS answers reveal device names, models and services to anyone on the same network, which is handy for discovery and equally handy for someone mapping a guest Wi-Fi network. Devices that answer mDNS queries arriving from the internet leak the same details publicly and can be used for small-scale DDoS reflection. On segmented networks, an mDNS reflector or gateway (Avahi's reflector, or the equivalent on Ubiquiti and Cisco gear) lets chosen services cross VLANs without opening 5353 more widely.`,
    ],
    proc: `mDNSResponder on macOS, avahi-daemon on Linux, svchost.exe (Dnscache) on Windows, plus browsers`,
    related: [53, 631, 137, 853],
  },
  {
    port: 5060,
    short: 'SIP',
    service: 'Session Initiation Protocol',
    transports: ['UDP', 'TCP'],
    group: 'infra',
    iana: 'sip',
    answer: `Port 5060 is the default port for SIP, the signalling protocol that sets up voice and video calls on VoIP phones and PBXs, over UDP or TCP without encryption.`,
    listens: [
      `Asterisk, FreePBX, FreeSWITCH, 3CX, Kamailio and OpenSIPS listen on 5060, as do carrier SIP trunks, hardware IP phones from Yealink, Poly and Cisco, and the adapters that connect analogue phones. SIP only negotiates the call; the audio and video travel as RTP over a separate range of UDP ports (10000 to 20000 in Asterisk's default rtp.conf).`,
    ],
    registry: `IANA registers 5060 as sip on TCP, UDP and SCTP, and 5061 as sips for SIP over TLS.`,
    fw: 'trusted',
    verdict: `Only to your SIP provider's addresses and your own phones. An open SIP port is scanned and attacked within minutes.`,
    security: [
      `SIP servers on the internet face constant registration scans (SIPVicious and similar tools) that guess extension passwords. A guessed extension lets attackers place calls to premium-rate and international numbers, known as toll fraud, which can run up tens of thousands of dollars over a weekend. Restrict 5060 to your trunk provider's IP ranges, use long random SIP passwords, ban repeated failures with fail2ban, and set outbound dialling restrictions and spending limits.`,
      `Signalling on 5060 is unencrypted, so call metadata and digest-authentication exchanges are readable on the path; SIP over TLS on 5061 with SRTP for the audio closes that gap. Many home routers include a SIP ALG that rewrites SIP packets and often breaks calls, and switching it off is a standard VoIP fix.`,
    ],
    proc: `asterisk, freeswitch or kamailio`,
    firewallNote: `Calls also need the RTP media range open to the same addresses, for example UDP 10000 to 20000 for Asterisk.`,
    related: [5061, 443, 1194, 53],
  },
  {
    port: 5061,
    short: 'SIP over TLS',
    service: 'SIP over TLS (SIPS)',
    transports: ['TCP'],
    group: 'infra',
    iana: 'sips',
    answer: `Port 5061 is the default port for SIP over TLS, the encrypted form of VoIP call signalling, usually paired with SRTP to encrypt the audio as well.`,
    listens: [
      `Microsoft Teams Direct Routing connects session border controllers to Microsoft's SIP proxies over TLS on 5061, and Asterisk (with a TLS transport in pjsip.conf), FreeSWITCH, Kamailio, 3CX and enterprise SBCs from AudioCodes and Ribbon all offer it. Desk phones and softphones connect to it when their provisioning profile selects TLS transport.`,
    ],
    registry: `IANA registers 5061 as sips ("SIP-TLS"). RFC 3261 defines sips: URIs, which require TLS on every hop.`,
    fw: 'trusted',
    verdict: `Only to your SIP provider, Teams or trunk addresses, and remote phones that need it; it is safer than 5060 but still a target for toll fraud.`,
    security: [
      `TLS on 5061 protects signalling and credentials from eavesdropping, but it does not stop password guessing or toll fraud, so the same controls as on 5060 apply: IP allowlists, strong credentials and dialling limits. Certificates cause most outages here: trunks and Teams Direct Routing reject SBC certificates from untrusted CAs or with mismatched names, and an expired certificate drops every call path at once.`,
    ],
    proc: `asterisk, freeswitch, kamailio or the SBC`,
    related: [5060, 443, 1194],
  },
  {
    port: 6443,
    short: 'Kubernetes API',
    service: 'Kubernetes API server',
    transports: ['TCP'],
    group: 'infra',
    iana: 'sun-sr-https',
    answer: `Port 6443 is the default port for the Kubernetes API server, the HTTPS endpoint that kubectl, controllers and nodes use to read and change cluster state.`,
    listens: [
      `kube-apiserver listens on 6443 on control-plane nodes in clusters built with kubeadm, k3s, RKE2 and most other distributions, and kubeconfig files point at https://control-plane-address:6443. Managed services such as EKS, GKE and AKS expose the API on 443 instead, behind a cloud load balancer. On control-plane nodes etcd uses 2379 and 2380 and the kubelet 10250.`,
    ],
    registry: `IANA assigns 6443 to sun-sr-https ("Service Registry Default HTTPS Domain"); Kubernetes' use is de facto.`,
    fw: 'trusted',
    verdict: `Only from networks that need it: node subnets, CI systems and admin VPNs. A public API endpoint should be locked to known addresses.`,
    security: [
      `The API server enforces authentication and RBAC, so an exposed 6443 is not automatically a breach, but it gives attackers a place to try stolen kubeconfig tokens, misconfigured anonymous access and unpatched API server bugs. Internet scans count hundreds of thousands of reachable API servers, and some grant real permissions to system:anonymous through careless role bindings.`,
      `Restrict the endpoint by source address (authorised networks on GKE, public access CIDRs on EKS, authorised IP ranges on AKS) or make it private and reach it over a VPN, and audit ClusterRoleBindings for anonymous or unauthenticated subjects.`,
    ],
    proc: `kube-apiserver`,
    related: [10250, 2376, 2375, 443, 179],
  },
  {
    port: 10250,
    short: 'Kubelet API',
    service: 'Kubernetes kubelet API',
    transports: ['TCP'],
    group: 'infra',
    iana: '',
    answer: `Port 10250 is the kubelet's HTTPS API on every Kubernetes node, which the API server uses to fetch logs, run kubectl exec and attach sessions, and collect metrics.`,
    listens: [
      `The kubelet on each node listens on 10250. When you run kubectl logs, kubectl exec or kubectl port-forward, the API server opens a connection to the target node's 10250, and metrics-server scrapes it for resource metrics. The old read-only port, 10255, is disabled by default in current releases.`,
    ],
    registry: `10250 sits in a range IANA lists as unassigned; Kubernetes chose it without registering it.`,
    fw: 'internal',
    verdict: `Never from the internet. Only the control plane, and monitoring that needs it, should reach 10250.`,
    security: [
      `A kubelet that accepts anonymous requests with authorisation mode AlwaysAllow lets anyone with network access run commands in every container on the node through its /run and /exec endpoints, and cryptojacking groups such as TeamTNT scanned for exactly that. kubeadm configures the kubelet with webhook authentication and authorisation, which delegates every check to the API server. Confirm authentication.anonymous.enabled is false and authorization.mode is Webhook in the kubelet config, and firewall 10250 to the control-plane addresses.`,
    ],
    proc: `kubelet`,
    related: [6443, 2375, 2376, 9090],
  },
  // ------------------------------------------------------------------ vpn
  {
    port: 500,
    short: 'IKE',
    service: 'IPsec IKE (ISAKMP)',
    transports: ['UDP'],
    group: 'vpn',
    iana: 'isakmp',
    answer: `Port 500 is the UDP port for IKE (Internet Key Exchange), which IPsec VPNs use to authenticate the two ends and agree on encryption keys before any tunnel traffic flows.`,
    desc: `Port 500 is the UDP port for IKE, the key exchange IPsec VPNs use to authenticate both ends and agree on encryption keys.`,
    listens: [
      `strongSwan and Libreswan listen on UDP 500 on Linux VPN gateways, Windows uses its IKEEXT service for built-in IKEv2 and Always On VPN, and every site-to-site VPN appliance (Cisco, Fortinet, Palo Alto, pfSense, OPNsense, and the VPN gateways of AWS, Azure and Google Cloud) speaks IKE on 500. macOS, iOS and Android include IKEv2 clients.`,
    ],
    registry: `IANA registers 500 as isakmp, after ISAKMP, the framework IKEv1 was built on. IKEv2 (RFC 7296) kept the port.`,
    fw: 'open',
    verdict: `Yes on an IPsec VPN gateway, together with UDP 4500; for site-to-site tunnels, only from the peer's address.`,
    security: [
      `IKE is safe with modern parameters and attackable without them. IKEv1 aggressive mode with pre-shared keys hands an attacker a hash of the key that can be cracked offline (ike-scan automates the first step), so use IKEv2 with certificates or long random keys, and strong proposals such as AES-GCM with SHA-256 and Diffie-Hellman group 19, 20 or 21. VPN appliances listening on 500 and 4500 are high-value targets, and several vendors have had pre-authentication flaws in their IKE code, so patch them quickly.`,
    ],
    proc: `charon (strongSwan), pluto (Libreswan), or svchost.exe (IKEEXT) on Windows`,
    related: [4500, 1194, 51820, 1723],
  },
  {
    port: 4500,
    short: 'IPsec NAT-T',
    service: 'IPsec NAT traversal',
    transports: ['UDP'],
    group: 'vpn',
    iana: 'ipsec-nat-t',
    answer: `Port 4500 is the UDP port for IPsec NAT traversal (NAT-T), which wraps IPsec traffic in UDP so VPN tunnels work through home routers and other NAT devices.`,
    listens: [
      `The same daemons that handle IKE on 500 (strongSwan, Libreswan, Windows IKEEXT and every IPsec appliance) also listen on 4500. During the IKE exchange both ends detect whether a NAT device sits between them; if one does, they move to 4500 and carry the encrypted ESP packets inside UDP rather than as raw IP protocol 50, which NAT routers cannot track.`,
    ],
    registry: `IANA registers 4500 as ipsec-nat-t; RFC 3947 and RFC 3948 (2005) define the negotiation and the UDP encapsulation.`,
    fw: 'open',
    verdict: `Yes on an IPsec VPN gateway, alongside UDP 500. Without 4500, clients behind NAT connect and then pass no traffic.`,
    security: [
      `Port 4500 carries traffic that is already encrypted, so its risks are those of the VPN gateway itself: the strength of authentication and the vendor's patch level. The more common problem is operational: firewalls that allow 500 but forget 4500, or forget ESP when no NAT is involved, produce tunnels that negotiate successfully and then carry nothing.`,
    ],
    proc: `charon, pluto, or svchost.exe (IKEEXT) on Windows`,
    firewallNote: `Allow UDP 500 and 4500 together, plus ESP (IP protocol 50) for peers that are not behind NAT. In ufw, ESP needs a line in /etc/ufw/before.rules such as -A ufw-before-input -p esp -j ACCEPT.`,
    related: [500, 1194, 51820, 1723],
  },
  {
    port: 1194,
    short: 'OpenVPN',
    service: 'OpenVPN',
    transports: ['UDP'],
    group: 'vpn',
    iana: 'openvpn',
    answer: `Port 1194 is the default port for OpenVPN, the open-source VPN, which runs over UDP 1194 unless configured for TCP or another port.`,
    listens: [
      `The openvpn server process listens on 1194 (port 1194 and proto udp in server.conf), as do OpenVPN Access Server, the OpenVPN servers in pfSense and OPNsense, and many commercial VPN providers' endpoints. Clients such as OpenVPN Connect, Tunnelblick and NetworkManager's OpenVPN plugin connect to it.`,
    ],
    registry: `IANA registers 1194 as openvpn on TCP and UDP, assigned to the project in 2004, so the default and the registry agree.`,
    fw: 'open',
    verdict: `Yes on an OpenVPN server; it is designed to face the internet.`,
    security: [
      `OpenVPN's attack surface is small when the server uses tls-crypt (or the older tls-auth) with a static key: packets without the right HMAC are dropped before the TLS handshake starts, which hides the server from scanners and blunts denial-of-service attempts. Use certificate-based client authentication, a modern data cipher such as AES-256-GCM or ChaCha20-Poly1305, and revoke the certificates of lost devices.`,
      `Some networks block UDP 1194 or everything except web traffic. The usual workaround is a second instance on TCP 443, at the cost of slower throughput when TCP retransmits inside TCP.`,
    ],
    proc: `openvpn`,
    related: [51820, 500, 4500, 1723, 443],
  },
  {
    port: 1723,
    short: 'PPTP',
    service: 'Point-to-Point Tunneling Protocol',
    transports: ['TCP'],
    group: 'vpn',
    iana: 'pptp',
    answer: `Port 1723 is the control port for PPTP, a 1990s VPN protocol whose encryption is broken and which modern operating systems have dropped.`,
    listens: [
      `Windows Server's Routing and Remote Access (RRAS), the Linux pptpd daemon and some older routers and NAS devices accept PPTP on TCP 1723. The tunnel data does not use 1723: it travels as GRE (IP protocol 47), which is why PPTP often fails through NAT routers without a pass-through helper. Apple removed PPTP from macOS 10.12 and iOS 10 in 2016.`,
    ],
    registry: `IANA registers 1723 as pptp; RFC 2637 (1999) documents the protocol.`,
    fw: 'block',
    verdict: `No. Replace PPTP with WireGuard, OpenVPN or IKEv2 and close 1723.`,
    security: [
      `PPTP authenticates with MS-CHAPv2, which researchers showed in 2012 reduces to a single DES key search, so the password hash can be recovered regardless of password strength, and anyone who captures the handshake can then decrypt the session. Microsoft advises against PPTP and Android 12 removed it. An exposed 1723 also invites password spraying against the Windows accounts behind RRAS.`,
    ],
    proc: `svchost.exe (RemoteAccess) on Windows, pptpd on Linux`,
    related: [500, 4500, 1194, 51820],
  },
  {
    port: 51820,
    short: 'WireGuard',
    service: 'WireGuard VPN',
    transports: ['UDP'],
    group: 'vpn',
    iana: '',
    answer: `Port 51820 is the conventional UDP port for WireGuard, the modern VPN built into the Linux kernel, used in the official examples and by most setup tools.`,
    listens: [
      `WireGuard itself has no fixed default: the port is whatever ListenPort says in the [Interface] section of wg0.conf, and 51820 is the number the documentation, wg-quick examples and tools such as wg-easy and PiVPN use. Because WireGuard runs in the kernel on Linux, ss and lsof show its UDP socket with no owning process. Tailscale builds on WireGuard but defaults to port 41641 and relays.`,
    ],
    registry: `51820 lies in the dynamic and private range (49152 to 65535), which IANA never assigns to services, so WireGuard's use is pure convention.`,
    fw: 'open',
    verdict: `Yes on a WireGuard server; it is designed to face the internet and stays silent to anyone without a valid key.`,
    security: [
      `WireGuard does not respond to packets that are not authenticated with a known peer's key, so a port scan cannot even tell that 51820 is open. Its cryptography is fixed (Curve25519, ChaCha20-Poly1305 and BLAKE2s), which leaves little to misconfigure. The real risks are key handling, because a stolen private key is a working identity until that peer is removed, and AllowedIPs: on the server, keep each peer's entry to its own tunnel address, since a wide entry such as 0.0.0.0/0 accepts traffic from that peer for any source address.`,
    ],
    proc: `none on Linux (kernel module); wireguard-go or the WireGuard app on other systems`,
    related: [1194, 500, 4500, 1723],
  },
  // ------------------------------------------------------------------ dev
  {
    port: 3000,
    short: 'Dev servers',
    service: 'Node, Rails and Grafana',
    transports: ['TCP'],
    group: 'dev',
    iana: 'hbci, remoteware-cl',
    answer: `Port 3000 is a de facto default for web development servers, including Next.js, Create React App, Express examples and Ruby on Rails, and it is where Grafana serves its dashboards.`,
    desc: `Port 3000 is a de facto default for web dev servers such as Next.js, Create React App and Rails, and the port Grafana uses.`,
    listens: [
      `Run npm run dev in a Next.js project, rails server in a Rails app or npm start in a Create React App project, and the site appears at http://localhost:3000. Express's generator and countless Node tutorials use it, and Grafana and Gitea both listen there by default. Newer tools picked other numbers: Vite uses 5173 and Astro 4321.`,
    ],
    registry: `IANA lists 3000 for HBCI, a German home-banking protocol, and for RemoteWare Client, with a note that the RemoteWare entry "records an unassigned but widespread use". Neither has anything to do with web development.`,
    fw: 'lan',
    verdict: `No. Development servers are not built for hostile traffic; keep them on localhost, and put Grafana behind a reverse proxy with TLS if others need it.`,
    security: [
      `Most dev servers bind to localhost, but flags such as next dev -H 0.0.0.0 or rails s -b 0.0.0.0, or Docker's -p 3000:3000, make them reachable from the whole network, or from the internet on a cloud VM. They serve source maps, verbose error pages and sometimes environment variables, so treat an exposed one as a leak. For Grafana, change the default admin/admin password at first login, keep anonymous access off unless intended, and stay patched: CVE-2021-43798 let unauthenticated users read files from the server through a plugin path traversal.`,
    ],
    proc: `node, ruby (Puma), grafana or grafana-server, gitea`,
    related: [5000, 8000, 8080, 9000, 9090],
  },
  {
    port: 5000,
    short: 'Flask, AirPlay',
    service: 'Flask, Docker Registry and AirPlay Receiver',
    transports: ['TCP'],
    group: 'dev',
    iana: 'commplex-main',
    answer: `Port 5000 is the default for Flask's development server and the Docker Registry, and on Macs since macOS Monterey it is used by the AirPlay Receiver, the usual cause of "port 5000 already in use" errors.`,
    desc: `Port 5000 is the default for Flask's dev server and the Docker Registry, and on macOS 12 and later the AirPlay Receiver uses it too.`,
    listens: [
      `flask run serves on http://127.0.0.1:5000, and the Docker Registry image (registry:2) listens on 5000, so docker run -p 5000:5000 registry:2 is the classic way to run a private registry. ASP.NET Core's Kestrel used 5000 for HTTP and 5001 for HTTPS before .NET 6 templates switched to random ports, and Synology DSM serves its web interface on 5000 and 5001. On macOS 12 and later, ControlCenter listens on 5000 and 7000 while AirPlay Receiver is on.`,
    ],
    registry: `IANA registers 5000 as commplex-main, an early registration with no description and no connection to Flask or Docker.`,
    fw: 'lan',
    verdict: `No for development servers. A Docker Registry on 5000 should sit behind TLS and authentication if anything beyond the host needs it.`,
    security: [
      `Flask's built-in server is for development only. With debug mode on, the Werkzeug debugger lets anyone who can trigger an error page run Python code on the machine; it is PIN-protected, but the PIN is derived from machine details an attacker can sometimes read. Never run flask run --debug --host=0.0.0.0 on a reachable network. A Docker Registry without authentication lets anyone pull your images, which may contain secrets, or push replacements.`,
    ],
    extra: [
      {
        h: 'Freeing port 5000 on a Mac',
        p: [
          `If flask run fails with "Address already in use" on macOS 12 or later, the listener check below will show ControlCenter as the owner. Switch off AirPlay Receiver in System Settings > General > AirDrop & Handoff, or run Flask on another port with flask run --port 5001.`,
        ],
      },
    ],
    proc: `python (Flask), registry, ControlCenter on macOS, or dotnet`,
    related: [3000, 8000, 8080, 9000],
  },
  {
    port: 8000,
    short: 'Dev servers',
    service: 'Django and Python dev servers',
    transports: ['TCP'],
    group: 'dev',
    iana: 'irdmi',
    answer: `Port 8000 is the default for Django's runserver, Python's built-in http.server and many other development web servers.`,
    listens: [
      `python manage.py runserver serves a Django project on http://127.0.0.1:8000, python3 -m http.server serves the current directory on 8000, and uvicorn (FastAPI) and gunicorn both default to it, as does Laravel's php artisan serve. Splunk's web interface also listens on 8000 by default, and some APIs and admin tools pick it as an alternative to 8080.`,
    ],
    registry: `IANA registers 8000 as irdmi (iRDMI), an old Intel remote management service. The web development use is de facto.`,
    fw: 'lan',
    verdict: `No. Development servers on 8000 should stay on localhost; production Python apps belong behind nginx or a load balancer on 443.`,
    security: [
      `python -m http.server binds to all interfaces by default and serves every file under the current directory, .git folders and .env files included, to anyone who can reach it; add --bind 127.0.0.1 when you only need local access. Django's runserver is not hardened for production, and DEBUG = True error pages leak settings, SQL queries and stack traces. In production, run gunicorn or uvicorn bound to localhost or a Unix socket behind a reverse proxy.`,
    ],
    proc: `python, uvicorn, gunicorn, php or splunkd`,
    related: [3000, 5000, 8080, 80, 9000],
  },
  {
    port: 9000,
    short: 'PHP-FPM, MinIO',
    service: 'PHP-FPM, MinIO, SonarQube and Portainer',
    transports: ['TCP'],
    group: 'dev',
    iana: 'cslistener',
    answer: `Port 9000 is shared by several unrelated servers: PHP-FPM's FastCGI listener, the MinIO object store API, SonarQube's web interface and the Portainer container UI.`,
    listens: [
      `PHP-FPM pools listen on 127.0.0.1:9000 (or a Unix socket) for FastCGI requests that nginx passes on with fastcgi_pass. MinIO serves its S3-compatible API on 9000 and its console on 9001, SonarQube's web server defaults to 9000, and Portainer exposes its UI on 9000 for HTTP and 9443 for HTTPS. ClickHouse also uses 9000 for its native protocol, so collisions are common.`,
    ],
    registry: `IANA registers 9000 as cslistener (CSlistener); none of its common users are related to it.`,
    fw: 'internal',
    verdict: `No. PHP-FPM must never be reachable from outside its host, and admin UIs such as Portainer and the MinIO console belong behind a VPN or an authenticating proxy.`,
    security: [
      `An exposed PHP-FPM port accepts FastCGI requests from anyone, and an attacker can set PHP_VALUE parameters such as auto_prepend_file to run arbitrary code, a well-known route to remote code execution. Keep it on 127.0.0.1:9000 or a Unix socket. MinIO deployments have leaked buckets through the default minioadmin credentials, and a fresh Portainer install grants full Docker control to whoever creates the first admin account, so finish setup immediately or keep it private.`,
    ],
    proc: `php-fpm, minio, java (SonarQube), portainer or clickhouse-server`,
    related: [8000, 3000, 9090, 80],
  },
  {
    port: 9090,
    short: 'Prometheus',
    service: 'Prometheus and Cockpit',
    transports: ['TCP'],
    group: 'dev',
    iana: 'websm',
    answer: `Port 9090 is the default port for the Prometheus monitoring server and its web UI, and for Cockpit, the browser-based admin console on RHEL, Fedora and other Linux systems.`,
    desc: `Port 9090 is the default port for the Prometheus monitoring server and for Cockpit, the web admin console on Linux.`,
    listens: [
      `prometheus serves its query UI and HTTP API on 9090, and its companions take nearby numbers: node_exporter on 9100, Alertmanager on 9093 and Pushgateway on 9091. Cockpit (cockpit.socket) listens on 9090 on Fedora, RHEL, CentOS Stream and Ubuntu when installed, offering a web console for services, logs, storage and a terminal.`,
    ],
    registry: `IANA registers 9090 as websm, IBM's Web-based System Manager. Prometheus and Cockpit both use it by convention.`,
    fw: 'trusted',
    verdict: `No. Prometheus has no authentication unless you configure it, and Cockpit gives a shell to anyone who logs in; keep both on internal or VPN networks.`,
    security: [
      `An open Prometheus server exposes every metric it collects, which often includes internal hostnames, IP addresses and software versions, and its targets page maps your infrastructure. Prometheus supports basic authentication and TLS through a web configuration file (--web.config.file), or you can put it behind a reverse proxy. Cockpit authenticates against system accounts, so password strength and sudo rights decide how bad an exposure would be; restrict it to an admin network.`,
    ],
    proc: `prometheus, or systemd and cockpit-ws for Cockpit`,
    related: [9000, 3000, 10250, 9200, 8080],
  },
  {
    port: 9418,
    short: 'Git',
    service: 'Git protocol (git://)',
    transports: ['TCP'],
    group: 'dev',
    iana: 'git',
    answer: `Port 9418 is the port for the native Git protocol (git:// URLs), an unauthenticated, read-only way to clone and fetch repositories.`,
    listens: [
      `git daemon listens on 9418 and serves repositories that contain a git-daemon-export-ok file, or everything under --base-path when run with --export-all. Few public hosts still offer it: GitHub turned off the unauthenticated git:// protocol in March 2022, so clones today use HTTPS on 443 or SSH on 22.`,
    ],
    registry: `IANA registers 9418 as git ("git pack transfer service"), matching its use.`,
    fw: 'trusted',
    verdict: `Only for deliberately public, read-only mirrors. Anything private should use SSH or HTTPS.`,
    security: [
      `The git protocol has no authentication and no encryption, so an attacker on the network path can tamper with fetched code unless you verify signed commits or tags; that is why GitHub dropped it. git daemon can also accept pushes when receive-pack is enabled, which should never happen on a reachable network. For public mirrors, HTTPS gives the same anonymous read access with integrity protection.`,
    ],
    proc: `git-daemon`,
    related: [22, 443, 873, 3000],
  },
  // ------------------------------------------------------------------ iot
  {
    port: 1883,
    short: 'MQTT',
    service: 'MQTT (unencrypted)',
    transports: ['TCP'],
    group: 'iot',
    iana: 'mqtt',
    answer: `Port 1883 is the default port for MQTT, the lightweight publish-subscribe protocol used by IoT devices, smart-home systems and sensors, over plain unencrypted TCP.`,
    listens: [
      `Brokers such as Eclipse Mosquitto, EMQX, HiveMQ and VerneMQ listen on 1883, and so does the Mosquitto add-on in Home Assistant. Devices running Tasmota, ESPHome, Zigbee2MQTT or Shelly firmware publish readings to topics on it, and subscribers such as Home Assistant or Node-RED react to them. MQTT over WebSockets adds a separate listener, commonly 9001 on Mosquitto and 8083 on EMQX.`,
    ],
    registry: `IANA registers 1883 as mqtt and 8883 as secure-mqtt; MQTT became an OASIS standard in 2014.`,
    fw: 'lan',
    verdict: `No. Keep 1883 on the local network; remote clients should use 8883 with TLS and authentication.`,
    security: [
      `MQTT on 1883 sends usernames, passwords and every message in clear text, and many brokers have been deployed with anonymous access. Internet searches regularly turn up tens of thousands of open brokers whose topics reveal door sensors, alarm states, GPS positions and industrial telemetry, and some accept commands that switch or unlock devices. Mosquitto 2.0 and later accept only local connections until you configure a listener, and refuse anonymous clients on it unless allow_anonymous is set, which fixed the most common mistake.`,
    ],
    proc: `mosquitto or emqx`,
    related: [8883, 5672, 5353, 9092],
  },
  {
    port: 8883,
    short: 'MQTT over TLS',
    service: 'MQTT over TLS',
    transports: ['TCP'],
    group: 'iot',
    iana: 'secure-mqtt',
    answer: `Port 8883 is the standard port for MQTT over TLS, the encrypted form of the IoT messaging protocol, used by cloud IoT services and remote smart-home connections.`,
    listens: [
      `AWS IoT Core, Azure IoT Hub and HiveMQ Cloud accept MQTT over TLS on 8883, and Mosquitto, EMQX and HiveMQ brokers serve it once given a certificate. Device SDKs for ESP32 and similar boards connect there, usually presenting a client certificate; AWS IoT Core authenticates devices on 8883 with X.509 certificates.`,
    ],
    registry: `IANA registers 8883 as secure-mqtt ("Secure MQTT").`,
    fw: 'open',
    verdict: `Yes, if devices or apps must reach your broker from outside, with TLS and per-device credentials enforced.`,
    security: [
      `TLS on 8883 protects data in transit, but authorisation still decides what a connected device can do. Give each device its own certificate or credentials, restrict topics with ACLs so one compromised sensor cannot publish commands to everything, and validate the server certificate on the device: firmware that skips that check can be intercepted despite TLS. Networks that block 8883 outbound sometimes leave MQTT over WebSockets on 443 as the only route, which AWS IoT and Azure IoT Hub also support.`,
    ],
    proc: `mosquitto or emqx`,
    related: [1883, 443, 5672, 9092],
  },
  {
    port: 25565,
    short: 'Minecraft',
    service: 'Minecraft Java Edition server',
    transports: ['TCP'],
    group: 'iot',
    iana: '',
    answer: `Port 25565 is the default port for Minecraft: Java Edition servers, where players connect to join multiplayer worlds.`,
    listens: [
      `The Java server (server.jar, or Paper, Spigot, Fabric and Forge servers built on it) listens on TCP 25565, set by server-port in server.properties. Proxies such as Velocity and BungeeCord take 25565 themselves and forward players to back-end servers on other ports. Bedrock Edition uses UDP 19132 instead, and the optional query protocol shares the game's port number over UDP when enable-query is on.`,
    ],
    registry: `25565 sits in a range IANA lists as unassigned. Minecraft's use is convention, and so well known that the game client assumes it when a server address has no port.`,
    fw: 'open',
    verdict: `Yes, if you host a server for other players: forward TCP 25565 on your router to the server machine and allow it in the host firewall.`,
    security: [
      `Public Minecraft servers are scanned constantly by bots and griefers looking for servers in offline mode (online-mode=false) or without a whitelist. Keep online-mode=true so Mojang verifies accounts, turn on the whitelist (white-list=true) for private servers, keep RCON (port 25575) closed to the internet with a strong rcon.password, and update promptly: Log4Shell (CVE-2021-44228) in December 2021 let a single chat message run code on unpatched servers and clients.`,
    ],
    proc: `java`,
    firewallNote: `On a home network, also add a port-forwarding rule on the router that sends TCP 25565 to the server's LAN address; the host firewall rule opens the machine, not the router.`,
    related: [51820, 22, 53, 443],
  },
];

export const PORT_BY_NUMBER = new Map(PORTS.map((p) => [p.port, p]));

// Build-time sanity: unique numbers, related ports that exist.
for (const p of PORTS) {
  if (PORTS.filter((q) => q.port === p.port).length !== 1) throw new Error(`ports: duplicate ${p.port}`);
  for (const r of p.related) {
    if (!PORT_BY_NUMBER.has(r)) throw new Error(`ports: ${p.port} relates to missing ${r}`);
    if (r === p.port) throw new Error(`ports: ${p.port} relates to itself`);
  }
}
