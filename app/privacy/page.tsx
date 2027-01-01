import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy — SideQuest',
  description: 'What SideQuest stores, why, and what it never does with your 2027 plan.',
}

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What we store',
    body: [
      'Account basics: your email address, a separate display name you choose, and optional email preferences.',
      'Your SideQuest content: year intention, bucket list, goals, milestones, quests, completions, notes, focus sessions and recaps — stored as one private document attached to your account.',
      'A hashed session token in an http-only cookie so you stay signed in. The raw token is never written to the database.',
      'If you arrived through an invite link, which invite code brought you and whether you created your first 2027 goal. Invite codes do not contain your account id or any secret.',
    ],
  },
  {
    title: 'What we never do',
    body: [
      'We do not sell your data, show your goals to other people, or put your notes, money entries, moods or quest titles into analytics events.',
      'We do not infer sensitive traits (health, religion, sexuality, politics, disability) from your goals.',
      'We do not email you optional updates unless you opt in, and you can turn them off again at any time in Settings.',
    ],
  },
  {
    title: 'Guests',
    body: [
      'Browsing as a guest keeps your progress on this device and in a 30-day guest session. Creating an account carries that progress over, then the guest record is deleted.',
    ],
  },
  {
    title: 'Deleting your account',
    body: [
      'Signed-in accounts can delete their account from Settings → Account. That removes the account, sessions, saved 2027 plan, email preferences, queued email and invite records in one step.',
    ],
  },
  {
    title: 'Third parties',
    body: [
      'Sign-in uses only your email address and a password we store as a salted hash. Email delivery (if enabled) is handled by our email provider. Hosting and database infrastructure is provided by Vercel and Neon.',
    ],
  },
  {
    title: 'Advertising and cookies',
    body: [
      'SideQuest loads the Google AdSense script on every page so Google can verify that we own this site. Until our AdSense application is approved, that script does not serve ads.',
      'Once ads are approved, Google and its partners may use cookies and similar technologies to serve, measure and personalise ads. You can manage personalised advertising in your Google Ads Settings or opt out of third-party vendor cookies at aboutads.info/choices.',
      'We never send your goals, notes, moods, money entries or account details to Google. Optional sponsor slots inside the app are off by default and only appear after you choose to allow contextual ads in Settings.',
    ],
  },
]

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-5 py-10">
      <div>
        <Link href="/" className="text-[13px] font-bold underline underline-offset-4">
          ← back to SideQuest
        </Link>
        <h1 className="sq-display mt-4 text-[34px] leading-[0.98]">privacy, in plain words.</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
          SIDEQUEST is a 2027 bucket-list planner. Your plan is private by default.
        </p>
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
      <p className="text-[12px] text-muted-foreground">
        Questions about your data? Use the same email you signed up with and we will help.
      </p>
    </main>
  )
}
