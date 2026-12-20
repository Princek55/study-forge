import {
  ArrowRight,
  Brain,
  Code2,
  Cpu,
  ExternalLink,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  Server,
  Sparkles,
  Wrench,
} from 'lucide-react';
import studyforgeEmblem from '@/assets/studyforge-emblem.png';
import { NeuralLogoMark, RexifyLogoMark } from '@/components/neural/NeuralLogo';
import { NEURAL_CONFIG, openRexifyMoreUrl } from '@/config/neuralConfig';

const SKILL_GROUPS = [
  {
    title: 'Programming Languages',
    icon: Code2,
    accent: 'text-[#8E72F5] bg-[#7657D9]/15',
    items: [
      { name: 'C', label: 'Core fundamentals' },
      { name: 'C++', label: 'Problem solving' },
      { name: 'Python', label: 'AI & scripting' },
    ],
  },
  {
    title: 'AI & Machine Learning',
    icon: Brain,
    accent: 'text-[#7397E8] bg-[#7397E8]/15',
    items: [
      { name: 'AI/ML fundamentals', label: 'Learning' },
      { name: 'Large Language Models (LLMs)', label: 'Exploring' },
      { name: 'Local LLM experimentation', label: 'Hands-on' },
      { name: 'Retrieval-Augmented Generation (RAG)', label: 'Exploring' },
      { name: 'AI-assisted development', label: 'Active' },
    ],
  },
  {
    title: 'Web & Application Development',
    icon: Globe,
    accent: 'text-emerald-400 bg-emerald-500/15',
    items: [
      { name: 'HTML', label: 'Fundamentals' },
      { name: 'CSS', label: 'Fundamentals' },
      { name: 'JavaScript fundamentals', label: 'Learning' },
      { name: 'Android APK experimentation', label: 'Prototyping' },
      { name: 'Software prototyping', label: 'Hands-on' },
    ],
  },
  {
    title: 'Development Tools',
    icon: Wrench,
    accent: 'text-amber-400 bg-amber-500/15',
    items: [
      { name: 'Git', label: 'Version control' },
      { name: 'GitHub', label: 'Collaboration' },
      { name: 'VS Code', label: 'Daily editor' },
      { name: 'LM Studio', label: 'Local models' },
    ],
  },
];

const INTERESTS = [
  'Artificial Intelligence',
  'Data Science',
  'Machine Learning',
  'Backend Development',
  'Automation',
  'Application Development',
];

const PROJECTS = [
  {
    title: 'AI Interview Simulator',
    tag: 'AI Experiment',
    desc: 'Interactive interview practice concept exploring AI-driven questioning and feedback workflows.',
  },
  {
    title: 'AI Attendance System',
    tag: 'Automation',
    desc: 'Applied AI experiment exploring smart attendance tracking ideas.',
  },
  {
    title: 'Local AI & RAG Experiments',
    tag: 'LLM / RAG',
    desc: 'Hands-on exploration with local models in LM Studio and retrieval-augmented generation pipelines.',
  },
  {
    title: 'AI-Powered Assistant Projects',
    tag: 'Assistants',
    desc: 'Prototyping practical personal assistant tools for study and productivity.',
  },
  {
    title: 'Application Development Experiments',
    tag: 'Prototyping',
    desc: 'Cross-platform web, desktop, and Android APK software prototyping experiments.',
  },
];

export function AboutPage() {
  return (
    <div className="animate-neural-fade-up mx-auto max-w-5xl space-y-8 pb-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            About
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Two distinct identities: personal developer profile and Rexify Studio company profile.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs text-[var(--text-muted)]">
          <NeuralLogoMark size={18} />
          <span className="font-semibold text-[var(--text-primary)]">
            {NEURAL_CONFIG.productName}
          </span>
          <span>v{NEURAL_CONFIG.version}</span>
        </div>
      </div>

      {/* SECTION 1: ABOUT ME — ADWIN GULDEVKAR */}
      <section className="neural-card space-y-6 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7657D9]/35 bg-[#7657D9]/12 px-3 py-1 text-[11px] font-semibold text-[#8E72F5]">
              <Server className="h-3.5 w-3.5" /> About Me
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {NEURAL_CONFIG.author.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span className="text-[#8E72F5]">{NEURAL_CONFIG.author.companyRoleLabel}</span>
              <span className="text-[var(--text-faint)]">•</span>
              <span className="inline-flex items-center gap-1">
                <GraduationCap className="h-3.5 w-3.5 text-[#7397E8]" />
                {NEURAL_CONFIG.author.education}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Data Science · Programming · AI/ML
            </p>
          </div>

          <a
            href={NEURAL_CONFIG.author.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:brightness-110"
          >
            <Github className="h-4 w-4" />
            View My GitHub <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Personal Introduction */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <p>
            Hi, I&apos;m Adwin Guldevkar, a Data Science student passionate about artificial
            intelligence, programming and building innovative software solutions.
          </p>
          <p>
            I enjoy experimenting with AI technologies, developing applications, exploring backend
            systems and turning ideas into practical projects. I&apos;m continuously learning and
            improving my technical skills through hands-on development.
          </p>
          <p className="pt-1 text-xs text-[var(--text-muted)]">
            GitHub:{' '}
            <a
              href={NEURAL_CONFIG.author.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#7397E8] hover:underline"
            >
              {NEURAL_CONFIG.author.githubHandle}
              <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>

        {/* Technical Skills */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Technical Skills &amp; Tools
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {SKILL_GROUPS.map((group) => {
              const Icon = group.icon;
              return (
                <div
                  key={group.title}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="mb-3 flex items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-xl ${group.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                      {group.title}
                    </h4>
                  </div>
                  <div className="space-y-1.5">
                    {group.items.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                        <span className="shrink-0 text-[10.5px] text-[var(--text-muted)]">
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Technical Interests */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Technical Interests</h3>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((interest) => (
              <span
                key={interest}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                <Cpu className="h-3 w-3 text-[#7397E8]" />
                {interest}
              </span>
            ))}
          </div>
        </div>

        {/* Projects & Experiments */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-[#8E72F5]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Projects &amp; Experiments
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PROJECTS.map((proj) => (
              <div
                key={proj.title}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition hover:border-[#7657D9]/40"
              >
                <span className="inline-block rounded-full bg-[#7657D9]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#8E72F5]">
                  {proj.tag}
                </span>
                <h4 className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                  {proj.title}
                </h4>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {proj.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: ABOUT REXIFY STUDIO (Completely Separate Company Profile) */}
      <section className="neural-glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background:
              'radial-gradient(600px circle at 90% 10%, rgba(118,87,217,0.22), transparent 60%), radial-gradient(450px circle at 10% 90%, rgba(115,151,232,0.18), transparent 62%)',
          }}
        />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-sm">
                <RexifyLogoMark size={34} />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7397E8]/35 bg-[#7397E8]/12 px-3 py-0.5 text-[10.5px] font-semibold text-[#7397E8]">
                  <Sparkles className="h-3 w-3" /> Company Profile
                </span>
                <h2 className="mt-1.5 text-2xl font-bold tracking-wide text-[var(--text-primary)] uppercase">
                  {NEURAL_CONFIG.companyName}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Creative Technology &amp; AI
                </p>
              </div>
            </div>

            {/* Strictly no URL displayed in text, title, href, or tooltip */}
            <button
              type="button"
              onClick={openRexifyMoreUrl}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7657D9] to-[#7397E8] px-5 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:brightness-110"
            >
              More About Rexify <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-5">
              <h3 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Company Introduction
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Rexify Studio is a creative technology initiative focused on developing innovative
                digital experiences, intelligent applications and AI-powered solutions.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-5">
              <h3 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Mission Statement
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Building smarter digital experiences through creativity, technology and artificial
                intelligence.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-5">
            <div className="flex items-center gap-4">
              <img
                src={studyforgeEmblem}
                alt="StudyForge Learning Emblem"
                className="h-14 w-auto rounded-xl border border-[var(--border-subtle)] bg-[#05060a] object-contain p-1"
              />
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {NEURAL_CONFIG.productName} — {NEURAL_CONFIG.tagline}
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Product v{NEURAL_CONFIG.version} · Developed by {NEURAL_CONFIG.companyName}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#7657D9]/35 bg-[#7657D9]/12 px-4 py-2 text-right">
              <div className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                My Role
              </div>
              <div className="text-xs font-semibold text-[#8E72F5]">
                {NEURAL_CONFIG.author.role}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
