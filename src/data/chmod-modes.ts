/**
 * Programmatic /chmod/<mode>/ pages for the permission modes people search
 * ("chmod 755", "chmod 600 meaning"). Everything structural (the rwx string,
 * per-class rights, the symbolic command, file vs directory effects, umask)
 * is computed from the octal value in src/lib/chmod.ts; `note` and `uses` are
 * hand-written per mode so the pages are not thin duplicates.
 */
export interface ChmodMode {
  /** Octal as people type it: "755", "4755". */
  mode: string;
  /** Two or three sentences on what this mode is for and what to watch. */
  note: string;
  /** Concrete things that typically carry this mode. */
  uses: string[];
  /** A caution worth stating on this page, if any. */
  caution?: string;
}

export const CHMOD_MODES: ChmodMode[] = [
  {
    mode: '400',
    note: 'Read-only for the owner and nothing for anyone else. It is the tightest mode that still lets the owner use a file, which is why SSH insists on it (or 600) for private keys and AWS hands out .pem key files expecting it.',
    uses: ['SSH and TLS private keys', 'AWS EC2 .pem key pairs', 'Credentials you never edit in place'],
    caution: 'Even the owner cannot write, so editors save by replacing the file, and some tools fail outright. Use 600 if the owner needs to update it.',
  },
  {
    mode: '440',
    note: 'The owner and the group can read; nobody can write and others see nothing. /etc/sudoers ships with exactly this mode, and sudo refuses to use a sudoers file that other users could write.',
    uses: ['/etc/sudoers and files in /etc/sudoers.d', 'Shared secrets read by a service group', 'Read-only config deployed to a team'],
    caution: 'Edit sudoers with visudo rather than changing the mode, so a syntax error cannot lock you out of sudo.',
  },
  {
    mode: '444',
    note: 'Read-only for everyone, including the owner. It marks a file as reference material that should not change, though the owner can still chmod it back or delete it if the directory allows.',
    uses: ['Published reference data', 'Generated files you want to protect from accidental edits', 'Lock-style marker files'],
  },
  {
    mode: '500',
    note: 'The owner can read and execute but not write, and no one else has any access. On a directory it gives the owner a browseable but unmodifiable tree; on a script it is an owner-only command that cannot be edited without a chmod first.',
    uses: ['Private scripts that should not be modified', 'An owner-only read-only directory'],
  },
  {
    mode: '550',
    note: 'Owner and group can read and execute; nobody can write and others are shut out. It suits a deployed application directory that a service group must run but should never be able to change.',
    uses: ['Release directories run by a service group', 'Group-only tool directories'],
  },
  {
    mode: '555',
    note: 'Everyone can read and execute, and no one can write. It is a sensible mode for a published program or directory that should never be patched in place, since even the owner has to chmod it before making a change.',
    uses: ['Read-only program directories', 'Immutable published binaries'],
  },
  {
    mode: '600',
    note: 'The owner can read and write; the group and everyone else get nothing. It is the standard private-file mode: ssh refuses to use a private key that other users can read, so ~/.ssh/id_ed25519 needs 600 (or 400), and most tools that store tokens create their files this way.',
    uses: ['SSH private keys and ~/.ssh/config', '.env files and API tokens', 'Database and mail credentials', '~/.netrc and ~/.pgpass'],
  },
  {
    mode: '640',
    note: 'The owner reads and writes, the group can read, and others get nothing. It is the usual way to let a service account read a config file it does not own, for example a web server group reading an application secret.',
    uses: ['Config read by a service group (www-data, nginx)', 'Log files readable by an adm group', 'TLS keys shared with a ssl-cert group'],
  },
  {
    mode: '644',
    note: 'The owner reads and writes, and everyone else can only read. It is the default for ordinary files on most Linux and macOS systems, because a umask of 022 turns the 666 a program asks for into 644.',
    uses: ['Web pages, images and CSS served by a web server', 'Most files in a home directory', 'Configuration under /etc', 'Source code in a repository'],
  },
  {
    mode: '660',
    note: 'The owner and the group can read and write; others get nothing. It suits files a team edits together, or device and socket files that a group such as dialout or docker must use.',
    uses: ['Shared project files within a group', 'Serial devices and sockets for a group', 'Shared mailboxes'],
  },
  {
    mode: '664',
    note: 'Owner and group can read and write, and everyone else can read. It is the default for new files on systems that give each user a private group and a umask of 002, such as Debian and Ubuntu with user private groups.',
    uses: ['Collaborative files in a shared group directory', 'Web content edited by a deploy group'],
  },
  {
    mode: '666',
    note: 'Everyone can read and write, but no one can execute. It is the mode programs request when they create a file, before the umask removes bits; left as is on disk, any local user can change the file.',
    uses: ['/dev/null and /dev/tty style device files', 'The starting mode before umask applies'],
    caution: 'World-writable regular files are a common audit finding. Any local account or compromised service can alter them.',
  },
  {
    mode: '700',
    note: 'The owner has full access and no one else has any. On a directory it hides the contents entirely from other users, which is why ~/.ssh and ~/.gnupg are normally 700; GnuPG warns about unsafe permissions on its home directory otherwise.',
    uses: ['~/.ssh and ~/.gnupg directories', 'Private scripts', 'Per-user cache and runtime directories'],
  },
  {
    mode: '711',
    note: 'The owner has full access, while the group and others can only pass through. On a directory, execute without read means others can reach a file by its exact path but cannot list what is inside, a common setting for home directories on shared hosts.',
    uses: ['Home directories on shared web hosts', 'Directories that must be traversed to reach a public subfolder'],
  },
  {
    mode: '744',
    note: 'The owner can read, write and execute; everyone else can only read. On a script, only the owner can run it, but anyone can read the source. On a directory it is unusual, because read without execute lets others list names but not open anything.',
    uses: ['Owner-run scripts whose source others may read'],
  },
  {
    mode: '750',
    note: 'Full access for the owner, read and execute for the group, nothing for others. It is a tidy default for application and data directories that one service group needs to reach while the rest of the system stays out.',
    uses: ['Application directories owned by a deploy user and read by a service group', 'Group-restricted scripts', 'Home directories on hardened systems'],
  },
  {
    mode: '751',
    note: 'The owner has full access, the group can read and enter, and others can only pass through without listing. It is occasionally used on a parent directory that must be traversable to reach a public child.',
    uses: ['Parent directories on the path to public content'],
  },
  {
    mode: '755',
    note: 'The owner can read, write and execute; everyone else can read and execute but not change anything. It is the standard mode for directories and executables: a umask of 022 makes every new directory 755, and package managers install programs this way.',
    uses: ['Directories in general, including web roots', 'Shell scripts and binaries meant for everyone', 'CGI scripts', '/usr/local/bin programs'],
  },
  {
    mode: '770',
    note: 'The owner and group have full access and others have none. It is the usual mode for a shared team directory where every member must create, rename and delete files.',
    uses: ['Shared group work directories', 'Upload directories written by an app server group'],
  },
  {
    mode: '775',
    note: 'Owner and group have full access, and everyone else can read and enter. It is the directory counterpart of 664 and the default for new directories under a umask of 002.',
    uses: ['Shared group directories that others may browse', 'Web content directories edited by a deploy group'],
  },
  {
    mode: '777',
    note: 'Everyone can read, write and execute. It makes a permissions error go away by removing all protection, so any local user, or any compromised service on the machine, can change or replace the file.',
    uses: ['Almost never appropriate on a real system', 'Throwaway containers and test fixtures'],
    caution: 'If 777 "fixes" a web upload or cache problem, the real fix is ownership: chown the directory to the web server user (or a shared group) and use 755 or 775.',
  },
  {
    mode: '1777',
    note: 'Everyone can read, write and enter, and the sticky bit (the leading 1) means only a file\'s owner can delete or rename it. This is exactly how /tmp and /var/tmp are set, so users can share the directory without removing each other\'s files.',
    uses: ['/tmp and /var/tmp', 'Shared scratch or drop directories'],
  },
  {
    mode: '2755',
    note: 'A 755 directory or program with the setgid bit. On a directory, new files inherit the directory\'s group instead of the creator\'s primary group; on an executable, it runs with the file\'s group privileges.',
    uses: ['Group-owned directories where files should keep the project group', 'Programs such as wall or write that need a tty group'],
  },
  {
    mode: '2775',
    note: 'A shared group directory (775) with setgid, so every file created inside belongs to the directory\'s group. Combined with a umask of 002 it is the classic setup for a team folder that stays writable by the whole group.',
    uses: ['Team project directories', 'Shared web deployment directories'],
  },
  {
    mode: '4755',
    note: 'A 755 executable with the setuid bit, so it runs with the privileges of the file\'s owner rather than the user who starts it. passwd and sudo are setuid root for this reason.',
    uses: ['/usr/bin/passwd, /usr/bin/sudo and similar system tools'],
    caution: 'A setuid-root program with a bug is a privilege escalation. Never set it on scripts (Linux ignores setuid on interpreted scripts anyway) or on anything you did not write and audit.',
  },
];
