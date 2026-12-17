import { $, onInput } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

type YamlLib = typeof import('js-yaml');

// ================================================================ shell words
//
// A small POSIX-shell word splitter: single and double quotes, backslash
// escapes, line continuations (\ for bash, ` for PowerShell, ^ for cmd),
// comments and command separators. Dollar signs are rewritten for Compose:
// a $ the shell would have expanded ($VAR, ${VAR}) stays as it is, because
// Compose interpolates the same syntax, while a literal $ (inside single
// quotes or escaped) becomes $$, Compose's escape for a real dollar sign.

export interface Word {
  text: string;
  subst: boolean; // contains $(...) or `...` command substitution
}
export interface Cmd {
  words: Word[];
  line: number;
}

export function splitCommands(src: string): { cmds: Cmd[]; errors: string[] } {
  const cmds: Cmd[] = [];
  const errors: string[] = [];
  let words: Word[] = [];
  let cur = '';
  let inWord = false;
  let subst = false;
  let line = 1;
  let cmdLine = 1;
  const n = src.length;

  const endWord = (): void => {
    if (inWord) words.push({ text: cur, subst });
    cur = '';
    inWord = false;
    subst = false;
  };
  const endCmd = (): void => {
    endWord();
    if (words.length) cmds.push({ words, line: cmdLine });
    words = [];
  };
  // Capture $( ... ) with nesting, returning the index after the closing ).
  const captureParen = (start: number): number => {
    let depth = 0;
    let k = start;
    let q = '';
    for (; k < n; k++) {
      const c = src[k]!;
      if (q) {
        if (c === q) q = '';
        else if (c === '\\' && q === '"') k++;
        continue;
      }
      if (c === "'" || c === '"') q = c;
      else if (c === '(') depth++;
      else if (c === ')') {
        depth--;
        if (depth === 0) return k + 1;
      }
    }
    return n;
  };

  let i = 0;
  while (i < n) {
    const c = src[i]!;
    const next = src[i + 1] ?? '';
    // Line continuations: bash \, PowerShell `, cmd ^ at the end of a line.
    if ((c === '\\' || c === '`' || c === '^') && (next === '\n' || (next === '\r' && src[i + 2] === '\n'))) {
      i += next === '\r' ? 3 : 2;
      line++;
      continue;
    }
    if (c === '\n') {
      line++;
      endCmd();
      cmdLine = line;
      i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      endWord();
      i++;
      continue;
    }
    if (!inWord && c === '#') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === ';' || c === '|' || c === '&') {
      endCmd();
      cmdLine = line;
      i += (c === '&' && next === '&') || (c === '|' && next === '|') ? 2 : 1;
      continue;
    }
    inWord = true;
    if (c === "'") {
      const close = src.indexOf("'", i + 1);
      if (close === -1) {
        errors.push(`Line ${line}: a single quote is never closed.`);
        cur += src.slice(i + 1).replace(/\$/g, '$$$$');
        i = n;
        continue;
      }
      const body = src.slice(i + 1, close);
      for (const ch of body) if (ch === '\n') line++;
      cur += body.replace(/\$/g, '$$$$');
      i = close + 1;
      continue;
    }
    if (c === '"') {
      let k = i + 1;
      let closed = false;
      while (k < n) {
        const d = src[k]!;
        if (d === '"') {
          closed = true;
          k++;
          break;
        }
        if (d === '\\' && k + 1 < n && '"\\$`\n'.includes(src[k + 1]!)) {
          const e = src[k + 1]!;
          if (e === '\n') line++;
          else cur += e === '$' ? '$$' : e;
          k += 2;
          continue;
        }
        if (d === '$' && src[k + 1] === '(') {
          const end = captureParen(k + 1);
          cur += src.slice(k, end);
          subst = true;
          k = end;
          continue;
        }
        if (d === '`') {
          const end = src.indexOf('`', k + 1);
          const stop = end === -1 ? n : end + 1;
          cur += src.slice(k, stop);
          subst = true;
          k = stop;
          continue;
        }
        if (d === '\n') line++;
        cur += d;
        k++;
      }
      if (!closed) errors.push(`Line ${line}: a double quote is never closed.`);
      i = k;
      continue;
    }
    if (c === '\\') {
      // A backslash only escapes shell-special characters. Before a letter
      // or digit it is kept, so Windows paths like C:\data survive.
      if (/[A-Za-z0-9._:/-]/.test(next) || i + 1 >= n) {
        cur += '\\';
        i++;
        continue;
      }
      cur += next === '$' ? '$$' : next;
      i += 2;
      continue;
    }
    if (c === '$' && next === '(') {
      const end = captureParen(i + 1);
      cur += src.slice(i, end);
      subst = true;
      i = end;
      continue;
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1);
      const stop = end === -1 ? n : end + 1;
      cur += src.slice(i, stop);
      subst = true;
      i = stop;
      continue;
    }
    cur += c;
    i++;
  }
  endCmd();
  return { cmds, errors };
}

// ================================================================== flags

type Handler = (v: string, s: Svc) => void;
interface Flag {
  value: boolean;
  fn?: Handler;
  note?: string; // why it is ignored
  unsupported?: boolean;
}

interface Svc {
  name?: string;
  image?: string;
  command?: string[];
  o: Record<string, unknown>;
  networks: { name: string; aliases: string[]; ipv4?: string; ipv6?: string }[];
  aliases: string[];
  ip?: string;
  ip6?: string;
  namedVolumes: Map<string, { driver?: string; driver_opts?: Record<string, string> }>;
  warn: (m: string) => void;
  notes: string[];
}

const list = (key: string): Handler => (v, s) => {
  ((s.o[key] as string[] | undefined) ?? (s.o[key] = [] as string[]) as string[]).push(v);
};
const scalar = (key: string): Handler => (v, s) => {
  s.o[key] = v;
};
const int = (key: string): Handler => (v, s) => {
  s.o[key] = /^-?\d+$/.test(v) ? Number(v) : v;
};
const flag = (key: string): Handler => (_v, s) => {
  s.o[key] = true;
};
const map = (key: string, empty: string | null): Handler => (v, s) => {
  const m = ((s.o[key] as Record<string, string | null> | undefined) ?? (s.o[key] = {})) as Record<string, string | null>;
  const eq = v.indexOf('=');
  if (eq === -1) m[v] = empty;
  else m[v.slice(0, eq)] = v.slice(eq + 1);
};
const sub = (key: string, inner: string, conv?: (v: string) => unknown): Handler => (v, s) => {
  const m = ((s.o[key] as Record<string, unknown> | undefined) ?? (s.o[key] = {})) as Record<string, unknown>;
  m[inner] = conv ? conv(v) : v;
};

/** Host-path prefixes that mean "the directory docker run was started in". */
const CWD = /^(\$\(pwd\)|`pwd`|\$\{PWD\}|\$PWD)(?=\/|:|$)/;

function hostPath(v: string, s: Svc): string {
  if (CWD.test(v)) {
    const note = 'The current directory ($(pwd) or $PWD) became ".", so keep compose.yaml in the directory you ran docker run from.';
    if (!s.notes.includes(note)) s.notes.push(note);
    return v.replace(CWD, '.');
  }
  return v;
}

const VOLUME_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

function volume(v: string, s: Svc): void {
  const val = hostPath(v, s);
  const drive = /^[A-Za-z]:[\\/]/.test(val);
  const colon = drive ? val.indexOf(':', 2) : val.indexOf(':');
  if (colon > 0) {
    const src = val.slice(0, colon);
    if (VOLUME_NAME.test(src) && !s.namedVolumes.has(src)) s.namedVolumes.set(src, {});
  }
  list('volumes')(val, s);
}

function mount(v: string, s: Svc): void {
  const m: Record<string, unknown> = {};
  let type = 'volume';
  let source: string | undefined;
  let target: string | undefined;
  const volumeOpts: Record<string, string> = {};
  let driver: string | undefined;
  for (const part of v.split(',')) {
    const eq = part.indexOf('=');
    const k = (eq === -1 ? part : part.slice(0, eq)).trim().toLowerCase();
    const val = eq === -1 ? '' : part.slice(eq + 1).trim();
    const truthy = eq === -1 || /^(1|true)$/i.test(val);
    switch (k) {
      case 'type':
        type = val;
        break;
      case 'source':
      case 'src':
        source = hostPath(val, s);
        break;
      case 'target':
      case 'destination':
      case 'dst':
        target = val;
        break;
      case 'readonly':
      case 'ro':
        if (truthy) m.read_only = true;
        break;
      case 'bind-propagation':
        m.bind = { ...((m.bind as object) ?? {}), propagation: val };
        break;
      case 'bind-create-host-path':
        m.bind = { ...((m.bind as object) ?? {}), create_host_path: truthy };
        break;
      case 'volume-nocopy':
        if (truthy) m.volume = { ...((m.volume as object) ?? {}), nocopy: true };
        break;
      case 'volume-subpath':
        m.volume = { ...((m.volume as object) ?? {}), subpath: val };
        break;
      case 'volume-opt': {
        const e2 = val.indexOf('=');
        if (e2 > 0) volumeOpts[val.slice(0, e2)] = val.slice(e2 + 1);
        break;
      }
      case 'volume-driver':
        driver = val;
        break;
      case 'tmpfs-size':
        m.tmpfs = { ...((m.tmpfs as object) ?? {}), size: /^\d+$/.test(val) ? Number(val) : val };
        break;
      case 'tmpfs-mode':
        if (/^[0-7]+$/.test(val)) {
          m.tmpfs = { ...((m.tmpfs as object) ?? {}), mode: parseInt(val, 8) };
          s.warn(`tmpfs-mode ${val} is octal; Compose reads mode as a plain number, so it is written as ${parseInt(val, 8)}.`);
        }
        break;
      case 'consistency':
        m.consistency = val;
        break;
      default:
        if (k) s.warn(`--mount option "${k}" has no Compose equivalent and was skipped.`);
    }
  }
  const out: Record<string, unknown> = { type };
  if (source !== undefined) out.source = source;
  if (target !== undefined) out.target = target;
  Object.assign(out, m);
  if (type === 'volume' && source && VOLUME_NAME.test(source)) {
    const def = s.namedVolumes.get(source) ?? {};
    if (driver) def.driver = driver;
    if (Object.keys(volumeOpts).length) def.driver_opts = { ...(def.driver_opts ?? {}), ...volumeOpts };
    s.namedVolumes.set(source, def);
  }
  (((s.o.volumes as unknown[] | undefined) ?? (s.o.volumes = [])) as unknown[]).push(out);
}

function publish(v: string, s: Svc): void {
  if (/^[a-z]+=/.test(v)) {
    const p: Record<string, unknown> = {};
    for (const part of v.split(',')) {
      const [k, val = ''] = part.split('=');
      if (k === 'target' || k === 'published') p[k] = k === 'target' && /^\d+$/.test(val) ? Number(val) : val;
      else if (k === 'protocol' || k === 'mode' || k === 'host_ip') p[k] = val;
    }
    (((s.o.ports as unknown[] | undefined) ?? (s.o.ports = [])) as unknown[]).push(p);
    return;
  }
  list('ports')(v, s);
}

function env(v: string, s: Svc): void {
  const m = ((s.o.environment as Record<string, string | null> | undefined) ?? (s.o.environment = {})) as Record<
    string,
    string | null
  >;
  const eq = v.indexOf('=');
  if (eq === -1) m[v] = null;
  else m[v.slice(0, eq)] = v.slice(eq + 1);
}

function network(v: string, s: Svc): void {
  if (/^(host|none|bridge|default)$/.test(v) || v.startsWith('container:')) {
    s.o.network_mode = v === 'default' ? 'bridge' : v;
    return;
  }
  // --network name=foo,alias=bar,ip=... (advanced syntax)
  if (/^name=/.test(v)) {
    const net = { name: '', aliases: [] as string[], ipv4: undefined as string | undefined };
    for (const part of v.split(',')) {
      const [k, val = ''] = part.split('=');
      if (k === 'name') net.name = val;
      else if (k === 'alias') net.aliases.push(val);
      else if (k === 'ip') net.ipv4 = val;
    }
    if (net.name) s.networks.push(net);
    return;
  }
  s.networks.push({ name: v, aliases: [] });
}

function restart(v: string, s: Svc): void {
  if (!/^(no|always|unless-stopped|on-failure(:\d+)?)$/.test(v)) s.warn(`--restart ${v} is not a policy Docker accepts.`);
  s.o.restart = v;
}

function gpus(v: string, s: Svc): void {
  const dev: Record<string, unknown> = { driver: 'nvidia', capabilities: ['gpu'] };
  const val = v.replace(/^"|"$/g, '');
  if (val === 'all') dev.count = 'all';
  else if (/^\d+$/.test(val)) dev.count = Number(val);
  else if (/^device=/.test(val)) dev.device_ids = val.slice(7).split(',');
  else {
    s.warn(`--gpus ${v} could not be converted; edit deploy.resources.reservations.devices by hand.`);
    return;
  }
  s.o.deploy = { resources: { reservations: { devices: [dev] } } };
}

function ulimit(v: string, s: Svc): void {
  const m = ((s.o.ulimits as Record<string, unknown> | undefined) ?? (s.o.ulimits = {})) as Record<string, unknown>;
  const eq = v.indexOf('=');
  if (eq === -1) return s.warn(`--ulimit ${v} needs name=value.`);
  const [soft, hard] = v.slice(eq + 1).split(':');
  const num = (x: string): number | string => (/^-?\d+$/.test(x) ? Number(x) : x);
  m[v.slice(0, eq)] = hard === undefined ? num(soft!) : { soft: num(soft!), hard: num(hard) };
}

const health = (key: string, conv?: (v: string) => unknown): Handler => (v, s) => {
  const h = ((s.o.healthcheck as Record<string, unknown> | undefined) ?? (s.o.healthcheck = {})) as Record<string, unknown>;
  h[key] = conv ? conv(v) : v;
};

const F: Record<string, Flag> = {};
const def = (names: string, f: Flag): void => {
  for (const nm of names.split(' ')) F[nm] = f;
};

def('-p --publish', { value: true, fn: publish });
def('-v --volume', { value: true, fn: volume });
def('--mount', { value: true, fn: mount });
def('-e --env', { value: true, fn: env });
def('--env-file', { value: true, fn: (v, s) => list('env_file')(hostPath(v, s), s) });
def('--name', { value: true, fn: (v, s) => ((s.name = v), (s.o.container_name = v)) });
def('--restart', { value: true, fn: restart });
def('--network --net', { value: true, fn: network });
def('--network-alias --net-alias', { value: true, fn: (v, s) => void s.aliases.push(v) });
def('--ip', { value: true, fn: (v, s) => void (s.ip = v) });
def('--ip6', { value: true, fn: (v, s) => void (s.ip6 = v) });
def('-w --workdir', { value: true, fn: scalar('working_dir') });
def('-u --user', { value: true, fn: scalar('user') });
def('--entrypoint', { value: true, fn: (v, s) => void (s.o.entrypoint = v === '' ? [] : [v]) });
def('-h --hostname', { value: true, fn: scalar('hostname') });
def('--domainname', { value: true, fn: scalar('domainname') });
def('--cap-add', { value: true, fn: list('cap_add') });
def('--cap-drop', { value: true, fn: list('cap_drop') });
def('--device', { value: true, fn: list('devices') });
def('--device-cgroup-rule', { value: true, fn: list('device_cgroup_rules') });
def('-l --label', { value: true, fn: map('labels', '') });
def('--annotation', { value: true, fn: map('annotations', '') });
def('--health-cmd', { value: true, fn: health('test', (v) => ['CMD-SHELL', v]) });
def('--health-interval', { value: true, fn: health('interval') });
def('--health-timeout', { value: true, fn: health('timeout') });
def('--health-retries', { value: true, fn: health('retries', (v) => (/^\d+$/.test(v) ? Number(v) : v)) });
def('--health-start-period', { value: true, fn: health('start_period') });
def('--health-start-interval', { value: true, fn: health('start_interval') });
def('--no-healthcheck', { value: false, fn: (_v, s) => void (s.o.healthcheck = { disable: true }) });
def('--log-driver', { value: true, fn: sub('logging', 'driver') });
def('--log-opt', {
  value: true,
  fn: (v, s) => {
    const lg = ((s.o.logging as Record<string, unknown> | undefined) ?? (s.o.logging = {})) as Record<string, unknown>;
    const opts = ((lg.options as Record<string, string> | undefined) ?? (lg.options = {})) as Record<string, string>;
    const eq = v.indexOf('=');
    if (eq > 0) opts[v.slice(0, eq)] = v.slice(eq + 1);
  },
});
def('-m --memory', { value: true, fn: scalar('mem_limit') });
def('--memory-reservation', { value: true, fn: scalar('mem_reservation') });
def('--memory-swap', { value: true, fn: scalar('memswap_limit') });
def('--memory-swappiness', { value: true, fn: int('mem_swappiness') });
def('--cpus', { value: true, fn: (v, s) => void (s.o.cpus = /^\d+(\.\d+)?$/.test(v) ? Number(v) : v) });
def('-c --cpu-shares', { value: true, fn: int('cpu_shares') });
def('--cpuset-cpus', { value: true, fn: scalar('cpuset') });
def('--cpu-period', { value: true, fn: int('cpu_period') });
def('--cpu-quota', { value: true, fn: int('cpu_quota') });
def('--shm-size', { value: true, fn: scalar('shm_size') });
def('--pids-limit', { value: true, fn: int('pids_limit') });
def('--oom-kill-disable', { value: false, fn: flag('oom_kill_disable') });
def('--oom-score-adj', { value: true, fn: int('oom_score_adj') });
def('--blkio-weight', { value: true, fn: sub('blkio_config', 'weight', (v) => Number(v)) });
def('--ulimit', { value: true, fn: ulimit });
def('--add-host', { value: true, fn: list('extra_hosts') });
def('--dns', { value: true, fn: list('dns') });
def('--dns-search', { value: true, fn: list('dns_search') });
def('--dns-option --dns-opt', { value: true, fn: list('dns_opt') });
def('--expose', { value: true, fn: list('expose') });
def('--security-opt', { value: true, fn: list('security_opt') });
def('--sysctl', { value: true, fn: map('sysctls', '') });
def('--storage-opt', { value: true, fn: map('storage_opt', '') });
def('--platform', { value: true, fn: scalar('platform') });
def('--pull', { value: true, fn: scalar('pull_policy') });
def('--stop-signal', { value: true, fn: scalar('stop_signal') });
def('--stop-timeout', { value: true, fn: (v, s) => void (s.o.stop_grace_period = /^\d+$/.test(v) ? `${v}s` : v) });
def('--group-add', { value: true, fn: list('group_add') });
def('--ipc', { value: true, fn: scalar('ipc') });
def('--pid', { value: true, fn: scalar('pid') });
def('--uts', { value: true, fn: scalar('uts') });
def('--userns', { value: true, fn: scalar('userns_mode') });
def('--cgroupns', { value: true, fn: scalar('cgroup') });
def('--cgroup-parent', { value: true, fn: scalar('cgroup_parent') });
def('--runtime', { value: true, fn: scalar('runtime') });
def('--isolation', { value: true, fn: scalar('isolation') });
def('--mac-address', { value: true, fn: scalar('mac_address') });
def('--volume-driver', { value: true, fn: scalar('volume_driver') });
def('--link', { value: true, fn: list('links') });
def('--volumes-from', { value: true, fn: list('volumes_from') });
def('--tmpfs', { value: true, fn: list('tmpfs') });
def('--gpus', { value: true, fn: gpus });
def('-i --interactive', { value: false, fn: flag('stdin_open') });
def('-t --tty', { value: false, fn: flag('tty') });
def('--init', { value: false, fn: flag('init') });
def('--privileged', { value: false, fn: flag('privileged') });
def('--read-only', { value: false, fn: flag('read_only') });
def('-d --detach', { value: false, note: '-d (detach) is a run-time choice in Compose: start with docker compose up -d.' });
def('--rm', { value: false, note: '--rm has no Compose equivalent; docker compose down removes the containers.' });
def('-q --quiet', { value: false, note: '--quiet only affects pull output and was skipped.' });
def('--disable-content-trust', { value: false, note: '--disable-content-trust is a client setting and was skipped.' });
def('--sig-proxy', { value: false, note: '--sig-proxy only applies to attached docker run sessions and was skipped.' });
def('-a --attach', { value: true, note: '--attach only applies to docker run sessions and was skipped.' });
def('--detach-keys', { value: true, note: '--detach-keys is a client setting and was skipped.' });
def('-P --publish-all', { value: false, unsupported: true });
def('--label-file', { value: true, unsupported: true });
def('--cidfile', { value: true, unsupported: true });
def('--kernel-memory', { value: true, unsupported: true });
def('--link-local-ip', { value: true, unsupported: true });
def('--cpu-rt-period --cpu-rt-runtime --cpuset-mems --io-maxbandwidth --io-maxiops', { value: true, unsupported: true });
def('--blkio-weight-device --device-read-bps --device-write-bps --device-read-iops --device-write-iops', {
  value: true,
  unsupported: true,
});

// ================================================================== build

export interface Result {
  yaml: string;
  warnings: string[];
  services: number;
}

const ORDER = [
  'image',
  'container_name',
  'hostname',
  'domainname',
  'platform',
  'pull_policy',
  'restart',
  'entrypoint',
  'command',
  'working_dir',
  'user',
  'group_add',
  'init',
  'privileged',
  'read_only',
  'stdin_open',
  'tty',
  'ports',
  'expose',
  'environment',
  'env_file',
  'volumes',
  'volumes_from',
  'tmpfs',
  'network_mode',
  'networks',
  'extra_hosts',
  'dns',
  'dns_search',
  'dns_opt',
  'mac_address',
  'links',
  'labels',
  'annotations',
  'cap_add',
  'cap_drop',
  'security_opt',
  'devices',
  'device_cgroup_rules',
  'sysctls',
  'ulimits',
  'ipc',
  'pid',
  'uts',
  'userns_mode',
  'cgroup',
  'cgroup_parent',
  'runtime',
  'isolation',
  'volume_driver',
  'storage_opt',
  'mem_limit',
  'mem_reservation',
  'memswap_limit',
  'mem_swappiness',
  'cpus',
  'cpu_shares',
  'cpuset',
  'cpu_period',
  'cpu_quota',
  'shm_size',
  'pids_limit',
  'oom_kill_disable',
  'oom_score_adj',
  'blkio_config',
  'deploy',
  'healthcheck',
  'logging',
  'stop_signal',
  'stop_grace_period',
];

const DOCKER_BINS = /^(docker|podman|nerdctl)(\.exe)?$/i;

function serviceName(svc: Svc, taken: Set<string>): string {
  let base = svc.name ?? (svc.image ?? 'app').replace(/@.*$/, '').split('/').pop()!.replace(/:.*$/, '');
  base = base.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'app';
  let name = base;
  for (let k = 2; taken.has(name); k++) name = `${base}-${k}`;
  taken.add(name);
  return name;
}

export function toCompose(src: string, yaml: YamlLib): Result {
  const { cmds, errors } = splitCommands(src);
  const warnings = [...errors];
  const services: { name: string; body: Record<string, unknown> }[] = [];
  const topVolumes: Record<string, Record<string, unknown>> = {};
  const topNetworks: Record<string, Record<string, unknown>> = {};
  const taken = new Set<string>();
  const runs = cmds.filter((c) => c.words.length);
  let runIndex = 0;
  const parsedSvcs: { svc: Svc; line: number }[] = [];

  for (const cmd of runs) {
    const w = cmd.words.map((x) => x.text);
    let k = 0;
    while (k < w.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[k]!) || /^(sudo|\$|>|PS>|time|exec)$/.test(w[k]!))) k++;
    if (!DOCKER_BINS.test(w[k] ?? '')) {
      if (w.length) warnings.push(`Line ${cmd.line}: skipped "${w.slice(0, 3).join(' ')}", which is not a docker run command.`);
      continue;
    }
    k++;
    // Global client options such as --context or -H before the subcommand.
    while (k < w.length && w[k]!.startsWith('-')) {
      warnings.push(`Line ${cmd.line}: client option ${w[k]} has no place in Compose and was skipped.`);
      k += /^(--context|-c|-H|--host|--config|--log-level|-l)$/.test(w[k]!) ? 2 : 1;
    }
    if (w[k] === 'container') k++;
    if (w[k] !== 'run' && w[k] !== 'create') {
      warnings.push(`Line ${cmd.line}: skipped "${w.slice(0, k + 1).join(' ')}", which is not docker run.`);
      continue;
    }
    k++;
    runIndex++;
    const prefix = runs.length > 1 ? `Command ${runIndex}: ` : '';
    const svc: Svc = {
      o: {},
      networks: [],
      aliases: [],
      namedVolumes: new Map(),
      warn: (m) => warnings.push(prefix + m),
      notes: [],
    };

    // Flags, then the image, then the command.
    while (k < w.length) {
      const tok = w[k]!;
      if (tok === '--') {
        k++;
        break;
      }
      if (!tok.startsWith('-') || tok === '-') break;
      if (tok.startsWith('--')) {
        const eq = tok.indexOf('=');
        const name = eq === -1 ? tok : tok.slice(0, eq);
        const f = F[name];
        let value = '';
        if (f?.value || (!f && eq === -1 && k + 1 < w.length && !w[k + 1]!.startsWith('-'))) {
          if (eq !== -1) value = tok.slice(eq + 1);
          else {
            value = w[k + 1] ?? '';
            k++;
          }
        } else if (eq !== -1) value = tok.slice(eq + 1);
        k++;
        if (!f) {
          svc.warn(`${name} is not a docker run option this tool knows${value ? ` (its value "${value}" was skipped too)` : ''}. Check the output by hand.`);
          continue;
        }
        if (!f.value && eq !== -1 && /^(false|0)$/i.test(value)) continue; // --rm=false and friends
        apply(name, f, value, svc);
        continue;
      }
      // Short options, possibly bundled: -it, -dp 80:80, -p8080:80
      k++;
      for (let j = 1; j < tok.length; j++) {
        const name = `-${tok[j]}`;
        const f = F[name];
        if (!f) {
          svc.warn(`${name} is not a docker run option this tool knows and was skipped.`);
          continue;
        }
        if (f.value) {
          let value = tok.slice(j + 1);
          if (!value) {
            value = w[k] ?? '';
            k++;
          }
          apply(name, f, value, svc);
          break;
        }
        apply(name, f, '', svc);
      }
    }
    svc.image = w[k];
    if (!svc.image) {
      svc.warn('No image name was found after the options.');
      continue;
    }
    if (k + 1 < w.length) svc.command = w.slice(k + 1);
    parsedSvcs.push({ svc, line: cmd.line });
    // $(pwd) was already turned into "."; any other command substitution
    // would reach Compose as literal text.
    if (cmd.words.some((x) => x.subst)) {
      const flat = JSON.stringify([svc.o, svc.command ?? [], svc.image]);
      const found = new Set(flat.match(/(?<!\$)\$\([^)]*\)|`[^`]*`/g) ?? []);
      for (const t of found) {
        svc.warn(`${t} is shell command substitution, which Compose cannot run. Replace it with a value or a variable from .env.`);
      }
    }
  }

  function apply(name: string, f: Flag, value: string, svc: Svc): void {
    if (f.note) {
      if (!svc.notes.includes(f.note)) svc.notes.push(f.note);
      return;
    }
    if (f.unsupported) {
      svc.warn(`${name} has no Compose equivalent and was skipped.`);
      return;
    }
    f.fn?.(value, svc);
  }

  // Assemble services in a conventional key order.
  const containerToService = new Map<string, string>();
  const named = parsedSvcs.map(({ svc }) => {
    const nm = serviceName(svc, taken);
    if (svc.name) {
      if (containerToService.has(svc.name)) {
        svc.warn(`--name ${svc.name} is used by more than one command, but container names must be unique.`);
      } else containerToService.set(svc.name, nm);
    }
    return nm;
  });
  parsedSvcs.forEach(({ svc }, idx) => {
    const o = svc.o;
    o.image = svc.image;
    if (svc.command) o.command = svc.command;
    if (typeof o.network_mode === 'string' && o.network_mode.startsWith('container:')) {
      const target = containerToService.get(o.network_mode.slice(10));
      if (target) o.network_mode = `service:${target}`;
    }
    if (svc.networks.length) {
      if (o.network_mode) svc.warn('Both --network modes and named networks were given; Compose allows only one, so check networks.');
      const first = svc.networks[0]!;
      first.aliases.push(...svc.aliases);
      if (svc.ip) first.ipv4 = svc.ip;
      if (svc.ip6) first.ipv6 = svc.ip6;
      const simple = svc.networks.every((n) => !n.aliases.length && !n.ipv4 && !n.ipv6);
      if (simple) o.networks = svc.networks.map((n) => n.name);
      else {
        const m: Record<string, unknown> = {};
        for (const n of svc.networks) {
          const v: Record<string, unknown> = {};
          if (n.aliases.length) v.aliases = n.aliases;
          if (n.ipv4) v.ipv4_address = n.ipv4;
          if (n.ipv6) v.ipv6_address = n.ipv6;
          m[n.name] = Object.keys(v).length ? v : null;
        }
        o.networks = m;
      }
      for (const n of svc.networks) topNetworks[n.name] = { external: true };
    } else if (svc.aliases.length || svc.ip) {
      svc.warn('--network-alias and --ip only work on a user-defined network, and none was given.');
    }
    for (const [vol, d] of svc.namedVolumes) {
      topVolumes[vol] = { ...(topVolumes[vol] ?? {}), ...d };
    }
    const body: Record<string, unknown> = {};
    for (const key of ORDER) if (o[key] !== undefined) body[key] = o[key];
    for (const key of Object.keys(o)) if (!(key in body)) body[key] = o[key];
    services.push({ name: named[idx]!, body });
    for (const note of svc.notes) {
      if (!warnings.includes(note)) warnings.push(note);
    }
  });

  if (!services.length) {
    if (!warnings.length) warnings.push('Paste one or more docker run commands to convert.');
    return { yaml: '', warnings, services: 0 };
  }
  const doc: Record<string, unknown> = { services: Object.fromEntries(services.map((s) => [s.name, s.body])) };
  if (Object.keys(topVolumes).length) doc.volumes = topVolumes;
  if (Object.keys(topNetworks).length) {
    doc.networks = topNetworks;
    warnings.push(
      `Networks (${Object.keys(topNetworks).join(', ')}) are marked external because docker run needs them to exist already. Remove "external: true" to let Compose create them.`
    );
  }
  const text = yaml.dump(doc, {
    indent: 2,
    lineWidth: -1,
    noRefs: true,
    forceQuotes: true,
    quotingType: '"',
    styles: { '!!null': 'empty' },
  });
  // Every string is double-quoted on one line, so trailing spaces (after an
  // empty value such as a pass-through environment variable) are safe to trim.
  return { yaml: text.replace(/ +$/gm, ''), warnings, services: services.length };
}

export const SAMPLE = `docker run -d --name tide-db \\
  --restart unless-stopped \\
  -e POSTGRES_USER=tides -e POSTGRES_PASSWORD='harbour$42' \\
  -v tide-pgdata:/var/lib/postgresql/data \\
  --network tidenet \\
  --health-cmd "pg_isready -U tides" --health-interval 10s --health-retries 5 \\
  postgres:16-alpine

docker run -d --name tide-api -p 8080:3000 \\
  -v "$(pwd)/config:/app/config:ro" --env-file .env.api \\
  --network tidenet --memory 512m --cpus 1.5 \\
  --log-driver json-file --log-opt max-size=10m \\
  ghcr.io/example/tide-api:2.4 node server.js --port 3000`;

// ===================================================================== DOM

const rootEl = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="docker-run-to-compose"]');
if (rootEl) init(rootEl);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#dkr-input', root)!;
  const output = $<HTMLTextAreaElement>('#dkr-output', root)!;
  const warnEl = $('#dkr-warn', root)!;
  const summary = $('#dkr-summary', root)!;
  let yamlLib: YamlLib | null = null;
  let token = 0;

  async function run(): Promise<void> {
    const t = ++token;
    if (!input.value.trim()) {
      output.value = '';
      warnEl.replaceChildren();
      summary.textContent = 'Paste one or more docker run commands above.';
      return;
    }
    try {
      yamlLib ??= await import('js-yaml');
    } catch {
      if (t === token) summary.textContent = 'Could not load the YAML writer. Check your connection and reload the page.';
      return;
    }
    if (t !== token) return;
    const r = toCompose(input.value, yamlLib);
    output.value = r.yaml;
    warnEl.replaceChildren(
      ...r.warnings.slice(0, 12).map((w) => {
        const li = document.createElement('li');
        li.textContent = w;
        return li;
      })
    );
    summary.textContent = r.services
      ? `${r.services} service${r.services === 1 ? '' : 's'} in compose.yaml${r.warnings.length ? `, ${r.warnings.length} note${r.warnings.length === 1 ? '' : 's'} below` : ''}.`
      : 'No docker run command was found.';
  }

  onInput(input, () => void run(), 200);
  $('#dkr-sample', root)!.addEventListener('click', () => {
    input.value = SAMPLE;
    void run();
    input.focus();
  });
  $('#dkr-clear', root)!.addEventListener('click', () => {
    input.value = '';
    void run();
    input.focus();
  });
  $('#dkr-download', root)!.addEventListener('click', () => {
    if (!output.value) {
      showToast('Nothing to download yet; paste a docker run command first', 'error');
      return;
    }
    downloadText(output.value, 'compose.yaml', 'application/yaml');
  });
  void run();
}
