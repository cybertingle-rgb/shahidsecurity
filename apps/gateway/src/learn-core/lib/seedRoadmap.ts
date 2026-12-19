import { eq } from 'drizzle-orm';
import { db } from '@/learn-core/db';
import { roadmapStages, roadmapStageResources } from '@/learn-core/db/schema';

/**
 * Initial content for the public /learn/roadmap page — the 18-stage
 * structure specified in docs/lms-roadmap.md, authored once here so the
 * page stops showing its "hasn't been published yet" empty state.
 * Idempotent by levelNumber (the closest thing this table has to a
 * natural unique key), same pattern as seedPricingData.ts: safe to run
 * more than once, and never overwrites a stage an admin has since edited
 * in /admin/dashboard/learn/roadmap — only inserts a level that doesn't
 * exist yet.
 *
 * externalLinks point only at blog posts confirmed to exist in the Astro
 * site's content collection at the time this was written — never a
 * fabricated or guessed slug.
 */
type StageSeed = {
  levelNumber: number;
  title: string;
  description: string;
  prerequisitesText: string | null;
  isRequired: boolean;
  externalLinks?: Array<{ type: 'blog'; url: string; label: string }>;
};

const STAGES: StageSeed[] = [
  {
    levelNumber: 1,
    title: 'IT & Computer Fundamentals',
    description:
      'Operating systems, file systems, hardware basics, and how a computer actually boots and runs software — the ground floor everything else in security builds on.',
    prerequisitesText: null,
    isRequired: false,
  },
  {
    levelNumber: 2,
    title: 'Networking Fundamentals',
    description:
      "How data actually moves — IP addressing, DNS, routing, the OSI model, and the protocols (TCP/UDP, HTTP, DNS) every attack and defense depends on.",
    prerequisitesText: 'Helpful to have IT fundamentals first, but not required if you already understand how a computer works.',
    isRequired: false,
  },
  {
    levelNumber: 3,
    title: 'Linux',
    description:
      'Command-line fluency, file permissions, process management, and package management — the operating system behind most servers, security tools, and the majority of hands-on labs you’ll do.',
    prerequisitesText: 'Comfortable with IT fundamentals.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/top-5-linux-distros-penetration-testing/', label: 'Top 5 Linux Distributions for Penetration Testing' },
    ],
  },
  {
    levelNumber: 4,
    title: 'Windows & Active Directory',
    description:
      'Windows internals, the registry, and Active Directory — how most businesses actually run their internal networks, and where a large share of real-world attacks (and defenses) happen.',
    prerequisitesText: 'IT and networking fundamentals.',
    isRequired: false,
  },
  {
    levelNumber: 5,
    title: 'Cybersecurity Fundamentals',
    description:
      'Core concepts: the CIA triad, common attack types, the difference between a threat, a vulnerability, and a risk — the shared vocabulary everything past this point assumes you already have.',
    prerequisitesText: 'Genuinely needed before most of what follows — this is the shared vocabulary for the rest of the roadmap.',
    isRequired: true,
  },
  {
    levelNumber: 6,
    title: 'Security Operations / SOC',
    description:
      'How a Security Operations Center actually runs day to day — monitoring, alert triage, escalation paths, and the shift-based reality of watching a network live.',
    prerequisitesText: 'Networking and cybersecurity fundamentals.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/agentic-soc-ai-security-operations/', label: 'Agentic SOC: How AI Is Actually Changing Security Operations' },
    ],
  },
  {
    levelNumber: 7,
    title: 'SIEM & Log Analysis',
    description:
      'Collecting, correlating, and actually reading logs at scale — the tooling (SIEM platforms) and the skill of spotting a real signal inside a huge volume of noise.',
    prerequisitesText: 'Helpful to have SOC fundamentals first.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/top-5-open-source-siem-tools-small-teams/', label: 'Top 5 Open-Source SIEM Tools for Small Security Teams' },
    ],
  },
  {
    levelNumber: 8,
    title: 'Threat Detection',
    description:
      'Recognizing attacker behavior in the wild — indicators of compromise, detection rules, and the difference between a false positive and a missed real one.',
    prerequisitesText: 'SIEM & log analysis.',
    isRequired: false,
  },
  {
    levelNumber: 9,
    title: 'Incident Response',
    description:
      'What actually happens after a detection fires: containment, eradication, recovery, and the documentation that turns a chaotic incident into a lessons-learned report.',
    prerequisitesText: 'Threat detection.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/how-to-run-incident-response-tabletop-exercise/', label: 'How to Run an Incident Response Tabletop Exercise' },
      { type: 'blog', url: '/blog/ransomware-readiness-backup-recovery-guide/', label: 'Ransomware Readiness: Backups, Recovery Testing, and Incident Response' },
    ],
  },
  {
    levelNumber: 10,
    title: 'Vulnerability Assessment',
    description:
      'Finding and prioritizing weaknesses before attackers do — scanning tools, CVSS scoring, and deciding what actually needs fixing first.',
    prerequisitesText: 'Cybersecurity fundamentals.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/vulnerability-prioritization-real-world-risk/', label: 'Beyond CVSS: How to Prioritize Vulnerabilities by Real-World Risk' },
      { type: 'blog', url: '/blog/patch-management-cisa-kev-guide/', label: "A Business Owner's Guide to Patch Management and the CISA KEV Catalog" },
    ],
  },
  {
    levelNumber: 11,
    title: 'Web Application Security',
    description:
      'The OWASP Top 10 and the specific ways web applications get broken — injection, broken auth, access control failures, and how to actually test for them.',
    prerequisitesText: 'Cybersecurity fundamentals and basic familiarity with how web requests work.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/owasp-top-10-2025-explained/', label: 'OWASP Top 10:2025 Explained' },
      { type: 'blog', url: '/blog/api-security-best-practices/', label: 'API Security in 2026' },
      { type: 'blog', url: '/blog/web-application-security-testing-checklist-2026/', label: 'Web Application Security Testing Checklist for 2026' },
    ],
  },
  {
    levelNumber: 12,
    title: 'Penetration Testing',
    description:
      'Authorized, simulated attacks against real systems — scoping an engagement properly, the methodology, and reporting findings in a way a business can actually act on.',
    prerequisitesText: 'Vulnerability assessment and web application security.',
    isRequired: true,
    externalLinks: [
      { type: 'blog', url: '/blog/how-to-scope-authorized-penetration-test/', label: 'How to Scope and Run an Authorized Penetration Test' },
      { type: 'blog', url: '/blog/top-5-osint-tools-investigators-pentesters/', label: 'Top 5 OSINT Tools for Investigators and Pentesters' },
    ],
  },
  {
    levelNumber: 13,
    title: 'Cloud Security',
    description:
      'Securing AWS, Azure, and GCP environments — identity and access management, misconfigurations, and the shared-responsibility model most breaches actually fall through.',
    prerequisitesText: 'Networking and cybersecurity fundamentals.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/cloud-misconfiguration-data-breaches/', label: 'Why Cloud Misconfiguration Is Now the Leading Cause of Data Breaches' },
      { type: 'blog', url: '/blog/cloud-token-theft/', label: 'Cloud Token Theft' },
      { type: 'blog', url: '/blog/container-kubernetes-security-fundamentals/', label: 'Container and Kubernetes Security Fundamentals' },
    ],
  },
  {
    levelNumber: 14,
    title: 'Threat Intelligence',
    description:
      'Turning raw indicators and reporting into something a team can actually act on — tracking threat actors, feeds worth paying attention to, and separating signal from noise.',
    prerequisitesText: 'Threat detection and incident response.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/cyber-threat-intelligence-smb-guide/', label: 'Cyber Threat Intelligence for SMBs' },
    ],
  },
  {
    levelNumber: 15,
    title: 'Digital Forensics',
    description:
      "Preserving and analyzing evidence after an incident — disk and memory forensics, chain of custody, and the discipline of not destroying what you're trying to investigate.",
    prerequisitesText: 'Incident response.',
    isRequired: false,
  },
  {
    levelNumber: 16,
    title: 'Red Team / Advanced Security',
    description:
      'Full adversary simulation — chaining techniques the way a real, patient attacker would, testing people and process as much as technology.',
    prerequisitesText: 'Penetration testing.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/ai-red-teaming-llm-security-testing/', label: 'AI Red Teaming: How to Stress-Test Your AI Systems' },
    ],
  },
  {
    levelNumber: 17,
    title: 'Security Research',
    description:
      'Finding genuinely new vulnerabilities — vulnerability research methodology, responsible disclosure, and, for some, bug bounty work as a path in itself.',
    prerequisitesText: 'Penetration testing or red team experience.',
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/bug-bounty-hunting-realistic-income-guide/', label: 'Bug Bounty Hunting as Income: What It Realistically Pays' },
    ],
  },
  {
    levelNumber: 18,
    title: 'Career Preparation',
    description:
      'Turning everything above into an actual job or client base — resumes, certifications worth the money, interview prep, and the realistic paths this field actually offers.',
    prerequisitesText: null,
    isRequired: false,
    externalLinks: [
      { type: 'blog', url: '/blog/cybersecurity-career-paths-and-salary-guide/', label: 'Cybersecurity Career Paths and What They Actually Pay' },
      { type: 'blog', url: '/blog/cybersecurity-certifications-that-actually-raise-your-pay/', label: 'Which Cybersecurity Certifications Actually Raise Your Pay' },
      { type: 'blog', url: '/blog/how-to-become-a-freelance-cybersecurity-consultant/', label: 'How to Become a Freelance Cybersecurity Consultant' },
      { type: 'blog', url: '/blog/top-5-platforms-learn-ethical-hacking-2026/', label: 'Top 5 Platforms to Learn Ethical Hacking in 2026' },
    ],
  },
];

export async function seedRoadmap(): Promise<{ stagesCreated: string[] }> {
  const stagesCreated: string[] = [];

  for (const stage of STAGES) {
    const existing = await db
      .select()
      .from(roadmapStages)
      .where(eq(roadmapStages.levelNumber, stage.levelNumber))
      .limit(1);
    if (existing[0]) continue;

    const id = crypto.randomUUID();
    await db.insert(roadmapStages).values({
      id,
      levelNumber: stage.levelNumber,
      title: stage.title,
      description: stage.description,
      prerequisitesText: stage.prerequisitesText,
      isRequired: stage.isRequired,
      sortOrder: stage.levelNumber - 1,
    });

    if (stage.externalLinks?.length) {
      await db.insert(roadmapStageResources).values({
        id: crypto.randomUUID(),
        roadmapStageId: id,
        externalLinks: stage.externalLinks,
      });
    }

    stagesCreated.push(`Level ${stage.levelNumber}: ${stage.title}`);
  }

  return { stagesCreated };
}
