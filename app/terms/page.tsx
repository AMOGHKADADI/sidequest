import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Terms — SideQuest',
  description: 'The short, human version of the rules for using SideQuest.',
}

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What SideQuest is',
    body: [
      'A playful planner for your 2027 goals: bucket list, milestones, doable quests and a weekly recap you can share.',
      'It is a planning tool, not professional advice. You decide what your goals are; we will not shame you for missed days or slow progress.',
    ],
  },
  {
    title: 'Your account',
    body: [
      'Keep your sign-in details private. You are responsible for activity under your account.',
      'You can export your data as JSON or delete your account at any time from Settings.',
    ],
  },
  {
    title: 'Your content',
    body: [
      'Your goals, notes and recaps belong to you. We only store and display them so the product works for you.',
      'Share cards are created on your device and only leave it when you choose to save or share them.',
    ],
  },
  {
    title: 'Fair use',
    body: [
      'Do not use SideQuest to break the law, harass people, or attack the service. Invite links are for inviting real friends — self-referral and automated sign-up floods are not allowed.',
      'We may pause or remove accounts that abuse the service.',
    ],
  },
  {
    title: 'Changes',
    body: [
      'If these rules or the product change in a way that matters to you, we will say so in the app before it takes effect.',
    ],
  },
]

export default function TermsPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-5 py-10">
      <div>
        <Link href="/" className="text-[13px] font-bold underline underline-offset-4">
          ← back to SideQuest
        </Link>
        <h1 className="sq-display mt-4 text-[34px] leading-[0.98]">terms, without the fine print.</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">The short version of how SideQuest works.</p>
      </div>
      {SECTIONS.map((section) => (
        <section key={section.title} className="rounded-card border-2 border-card-line bg-card p-4 text-card-foreground">
          <h2 className="text-[16px] font-extrabold">{section.title}</h2>
          {section.body.map((paragraph) => (
            <p key={paragraph} className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </main>
  )
}
