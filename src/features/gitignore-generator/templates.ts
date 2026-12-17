/**
 * Curated .gitignore templates, written for PrivacyKit. Each list keeps to
 * files a tool, editor or OS generates and that never belong in a commit.
 * Lines starting with "#" are comments that travel with their template.
 */

export type Group = 'Languages' | 'Frameworks and tools' | 'Editors and IDEs' | 'Operating systems' | 'Secrets and housekeeping';

export interface Template {
  id: string;
  name: string;
  group: Group;
  /** Extra words the filter box should match. */
  keywords: string;
  lines: string[];
}

export const GROUPS: Group[] = ['Languages', 'Frameworks and tools', 'Editors and IDEs', 'Operating systems', 'Secrets and housekeeping'];

export const TEMPLATES: Template[] = [
  // ---------------------------------------------------------------- Languages
  {
    id: 'node',
    name: 'Node.js',
    group: 'Languages',
    keywords: 'javascript typescript npm yarn pnpm bun',
    lines: [
      'node_modules/',
      'npm-debug.log*',
      'yarn-debug.log*',
      'yarn-error.log*',
      'pnpm-debug.log*',
      '.npm/',
      '.yarn/cache/',
      '.yarn/install-state.gz',
      '.pnp.*',
      '*.tsbuildinfo',
      '.eslintcache',
      'coverage/',
      '.nyc_output/',
      'dist/',
    ],
  },
  {
    id: 'python',
    name: 'Python',
    group: 'Languages',
    keywords: 'pip venv poetry uv pytest',
    lines: [
      '__pycache__/',
      '*.py[cod]',
      '*.so',
      'build/',
      'dist/',
      '*.egg-info/',
      '.eggs/',
      '.venv/',
      'venv/',
      '.pytest_cache/',
      '.mypy_cache/',
      '.ruff_cache/',
      '.tox/',
      '.nox/',
      '.coverage',
      '.coverage.*',
      'htmlcov/',
    ],
  },
  {
    id: 'java',
    name: 'Java',
    group: 'Languages',
    keywords: 'jvm kotlin class jar',
    lines: ['*.class', '*.jar', '*.war', '*.ear', 'hs_err_pid*', 'replay_pid*'],
  },
  {
    id: 'gradle',
    name: 'Gradle',
    group: 'Languages',
    keywords: 'java kotlin android build',
    lines: ['.gradle/', 'build/', '.kotlin/', '# The wrapper jar must stay in the repository', '!gradle/wrapper/gradle-wrapper.jar'],
  },
  {
    id: 'maven',
    name: 'Maven',
    group: 'Languages',
    keywords: 'java pom mvn',
    lines: ['target/', 'pom.xml.tag', 'pom.xml.releaseBackup', 'pom.xml.versionsBackup', 'release.properties', 'dependency-reduced-pom.xml'],
  },
  {
    id: 'go',
    name: 'Go',
    group: 'Languages',
    keywords: 'golang',
    lines: [
      '*.exe',
      '*.exe~',
      '*.dll',
      '*.so',
      '*.dylib',
      '*.test',
      '*.out',
      'go.work',
      'go.work.sum',
      '# Uncomment if dependencies are not vendored on purpose',
      '# vendor/',
    ],
  },
  {
    id: 'rust',
    name: 'Rust',
    group: 'Languages',
    keywords: 'cargo crate',
    lines: ['target/', '**/*.rs.bk', '*.pdb', '# Cargo.lock is committed for apps and, since 2023, libraries too'],
  },
  {
    id: 'dotnet',
    name: '.NET (C#, F#)',
    group: 'Languages',
    keywords: 'csharp dotnet nuget visual basic',
    lines: ['bin/', 'obj/', 'artifacts/', '*.user', '*.rsuser', '*.suo', '*.nupkg', '*.snupkg', 'TestResults/', '*.trx'],
  },
  {
    id: 'ruby',
    name: 'Ruby',
    group: 'Languages',
    keywords: 'gem bundler rspec',
    lines: ['*.gem', '.bundle/', 'vendor/bundle/', 'coverage/', 'pkg/', '.rspec_status', '.byebug_history', '.yardoc/'],
  },
  {
    id: 'php',
    name: 'PHP',
    group: 'Languages',
    keywords: 'composer phpunit',
    lines: ['vendor/', 'composer.phar', '.phpunit.result.cache', '.phpunit.cache/', '.php-cs-fixer.cache'],
  },
  {
    id: 'cpp',
    name: 'C and C++',
    group: 'Languages',
    keywords: 'c++ cmake make clang gcc',
    lines: [
      '*.o',
      '*.obj',
      '*.a',
      '*.lib',
      '*.so',
      '*.so.*',
      '*.dylib',
      '*.dll',
      '*.exe',
      '*.out',
      '*.d',
      '*.gch',
      '*.pch',
      'build/',
      'cmake-build-*/',
      'CMakeFiles/',
      'CMakeCache.txt',
      'cmake_install.cmake',
      'compile_commands.json',
      '.cache/clangd/',
    ],
  },
  {
    id: 'swift',
    name: 'Swift and Xcode',
    group: 'Languages',
    keywords: 'ios macos apple swiftpm cocoapods objective-c',
    lines: [
      'xcuserdata/',
      'DerivedData/',
      '*.xcscmblueprint',
      '*.xccheckout',
      '.build/',
      'Carthage/Build/',
      '*.ipa',
      '*.dSYM',
      '*.dSYM.zip',
      'fastlane/report.xml',
      'fastlane/test_output/',
      '# Uncomment if CocoaPods dependencies are not committed',
      '# Pods/',
    ],
  },
  {
    id: 'dart',
    name: 'Dart and Flutter',
    group: 'Languages',
    keywords: 'flutter pub mobile',
    lines: ['.dart_tool/', 'build/', '.flutter-plugins', '.flutter-plugins-dependencies', '.pub-cache/', '.pub/'],
  },

  // ----------------------------------------------------- Frameworks and tools
  {
    id: 'nextjs',
    name: 'Next.js',
    group: 'Frameworks and tools',
    keywords: 'react vercel',
    lines: ['.next/', 'out/', 'next-env.d.ts', '.vercel/'],
  },
  {
    id: 'astro',
    name: 'Astro',
    group: 'Frameworks and tools',
    keywords: 'static site',
    lines: ['dist/', '.astro/'],
  },
  {
    id: 'vite',
    name: 'Vite',
    group: 'Frameworks and tools',
    keywords: 'react vue svelte bundler',
    lines: ['dist/', 'dist-ssr/', '*.local', 'vite.config.*.timestamp-*'],
  },
  {
    id: 'nuxt',
    name: 'Nuxt',
    group: 'Frameworks and tools',
    keywords: 'vue',
    lines: ['.nuxt/', '.output/', '.data/', '.nitro/', '.cache/', 'dist/'],
  },
  {
    id: 'sveltekit',
    name: 'SvelteKit',
    group: 'Frameworks and tools',
    keywords: 'svelte',
    lines: ['.svelte-kit/', 'build/', 'vite.config.*.timestamp-*'],
  },
  {
    id: 'django',
    name: 'Django',
    group: 'Frameworks and tools',
    keywords: 'python web',
    lines: ['local_settings.py', 'db.sqlite3', 'db.sqlite3-journal', 'media/', 'staticfiles/'],
  },
  {
    id: 'rails',
    name: 'Ruby on Rails',
    group: 'Frameworks and tools',
    keywords: 'ruby web',
    lines: [
      '/log/*',
      '!/log/.keep',
      '/tmp/*',
      '!/tmp/.keep',
      '/storage/*',
      '!/storage/.keep',
      '/public/assets/',
      '/app/assets/builds/*',
      '!/app/assets/builds/.keep',
      '/db/*.sqlite3',
      '/db/*.sqlite3-*',
      '/config/master.key',
      '/config/credentials/*.key',
    ],
  },
  {
    id: 'laravel',
    name: 'Laravel',
    group: 'Frameworks and tools',
    keywords: 'php web',
    lines: ['/vendor/', '/node_modules/', '/public/build/', '/public/hot', '/public/storage', '/storage/*.key', '.env', '.env.backup', '.env.production', 'Homestead.json', 'Homestead.yaml', 'auth.json'],
  },
  {
    id: 'android',
    name: 'Android',
    group: 'Frameworks and tools',
    keywords: 'kotlin java mobile gradle',
    lines: ['*.apk', '*.aab', '*.ap_', '*.dex', '.gradle/', 'build/', 'local.properties', 'captures/', '.externalNativeBuild/', '.cxx/', '*.jks', '*.keystore'],
  },
  {
    id: 'unity',
    name: 'Unity',
    group: 'Frameworks and tools',
    keywords: 'game c# engine',
    lines: [
      '/[Ll]ibrary/',
      '/[Tt]emp/',
      '/[Oo]bj/',
      '/[Bb]uild/',
      '/[Bb]uilds/',
      '/[Ll]ogs/',
      '/[Uu]ser[Ss]ettings/',
      '/[Mm]emoryCaptures/',
      '# Unity regenerates IDE project files',
      '*.csproj',
      '*.sln',
      '*.pidb.meta',
      '*.pdb.meta',
      'crashlytics-build.properties',
    ],
  },
  {
    id: 'terraform',
    name: 'Terraform',
    group: 'Frameworks and tools',
    keywords: 'opentofu hashicorp infrastructure iac',
    lines: [
      '.terraform/',
      '*.tfstate',
      '*.tfstate.*',
      'crash.log',
      'crash.*.log',
      '# Variable files often hold credentials',
      '*.tfvars',
      '*.tfvars.json',
      'override.tf',
      'override.tf.json',
      '*_override.tf',
      '*_override.tf.json',
      '.terraformrc',
      'terraform.rc',
      '# Keep .terraform.lock.hcl in the repository',
    ],
  },
  {
    id: 'jupyter',
    name: 'Jupyter notebooks',
    group: 'Frameworks and tools',
    keywords: 'python ipython data science',
    lines: ['.ipynb_checkpoints/', 'profile_default/', 'ipython_config.py'],
  },

  // ---------------------------------------------------------- Editors and IDEs
  {
    id: 'vscode',
    name: 'VS Code',
    group: 'Editors and IDEs',
    keywords: 'visual studio code vscodium cursor',
    lines: ['.vscode/*', '# Shared settings worth committing', '!.vscode/settings.json', '!.vscode/tasks.json', '!.vscode/launch.json', '!.vscode/extensions.json', '.history/'],
  },
  {
    id: 'jetbrains',
    name: 'JetBrains IDEs',
    group: 'Editors and IDEs',
    keywords: 'intellij webstorm pycharm phpstorm goland rider android studio clion',
    lines: ['.idea/', '*.iml', '*.iws', '*.ipr', 'out/'],
  },
  {
    id: 'visualstudio',
    name: 'Visual Studio',
    group: 'Editors and IDEs',
    keywords: 'microsoft c# c++ windows',
    lines: ['.vs/', '*.user', '*.suo', '*.userosscache', '*.sln.docstates', '[Dd]ebug/', '[Rr]elease/', 'x64/', 'x86/', 'ipch/', '*.VC.db', '*.VC.opendb'],
  },
  {
    id: 'vim',
    name: 'Vim and Neovim',
    group: 'Editors and IDEs',
    keywords: 'neovim nvim',
    lines: ['[._]*.sw[a-p]', '[._]sw[a-p]', '[._]*.un~', '*~', 'Session.vim', 'Sessionx.vim', '.netrwhist', '/tags'],
  },
  {
    id: 'emacs',
    name: 'Emacs',
    group: 'Editors and IDEs',
    keywords: 'doom spacemacs',
    lines: ['*~', '\\#*\\#', '.\\#*', '*.elc', 'auto-save-list/', '/.emacs.desktop', '/.emacs.desktop.lock', '.projectile'],
  },

  // -------------------------------------------------------- Operating systems
  {
    id: 'macos',
    name: 'macOS',
    group: 'Operating systems',
    keywords: 'apple mac ds_store finder',
    lines: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.Spotlight-V100', '.Trashes', '.fseventsd', '.TemporaryItems', '.DocumentRevisions-V100', '.apdisk'],
  },
  {
    id: 'windows',
    name: 'Windows',
    group: 'Operating systems',
    keywords: 'microsoft thumbs explorer',
    lines: ['Thumbs.db', 'Thumbs.db:encryptable', 'ehthumbs.db', 'ehthumbs_vista.db', '[Dd]esktop.ini', '$RECYCLE.BIN/', '*.lnk', '*.stackdump'],
  },
  {
    id: 'linux',
    name: 'Linux',
    group: 'Operating systems',
    keywords: 'gnome kde unix',
    lines: ['*~', '.fuse_hidden*', '.directory', '.Trash-*', '.nfs*'],
  },

  // ---------------------------------------------------- Secrets and housekeeping
  {
    id: 'secrets',
    name: '.env files and secrets',
    group: 'Secrets and housekeeping',
    keywords: 'environment dotenv keys credentials certificates api',
    lines: [
      '.env',
      '.env.*',
      '# Templates without real values can stay',
      '!.env.example',
      '!.env.sample',
      '!.env.template',
      '*.pem',
      '*.key',
      '*.p12',
      '*.pfx',
      'id_rsa',
      'id_ed25519',
      'credentials.json',
    ],
  },
  {
    id: 'logs',
    name: 'Logs and temporary files',
    group: 'Secrets and housekeeping',
    keywords: 'tmp cache backup',
    lines: ['*.log', 'logs/', '*.tmp', '*.temp', '*.bak', 'tmp/', 'temp/', '.cache/'],
  },
];

export const DEFAULT_IDS = ['node', 'vscode', 'macos', 'windows', 'secrets'];

export interface Built {
  text: string;
  patterns: number;
  duplicates: number;
  sections: number;
}

/**
 * Merge the chosen templates in catalogue order. A pattern already written
 * by an earlier section is skipped, and a section left with nothing new says
 * so rather than disappearing.
 */
export function buildGitignore(ids: string[], custom: string, comments: boolean): Built {
  const chosen = TEMPLATES.filter((t) => ids.includes(t.id));
  const seen = new Set<string>();
  const out: string[] = [];
  let patterns = 0;
  let duplicates = 0;
  let sections = 0;

  const addSection = (title: string, lines: string[]) => {
    const fresh: string[] = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('#') && !line.startsWith('\\#')) {
        if (comments) fresh.push(line);
        continue;
      }
      if (seen.has(line)) {
        duplicates++;
        continue;
      }
      seen.add(line);
      fresh.push(line);
      patterns++;
    }
    const hasPattern = fresh.some((l) => !l.startsWith('#') || l.startsWith('\\#'));
    if (!hasPattern && !comments) return;
    sections++;
    if (out.length) out.push('');
    if (comments) out.push(`# ${title}`);
    if (hasPattern) out.push(...fresh);
    else if (comments) out.push('# (every pattern is already listed above)');
  };

  for (const t of chosen) addSection(t.name, t.lines);
  const extra = custom.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (extra.length) addSection('Project-specific', extra);

  const text = out.length ? `${out.join('\n')}\n` : '';
  return { text, patterns, duplicates, sections };
}
