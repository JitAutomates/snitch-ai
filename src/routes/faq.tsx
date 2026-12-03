import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQ | Snitch" },
      {
        name: "description",
        content:
          "Frequently asked questions about Snitch competitor intelligence for startup founders.",
      },
      { property: "og:title", content: "FAQ | Snitch" },
      {
        property: "og:description",
        content:
          "Frequently asked questions about Snitch competitor intelligence for startup founders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FaqPage,
});

type FaqItem = { q: string; a: string };

const FAQS: FaqItem[] = [
  {
    q: "What is Snitch?",
    a: "Snitch is a competitor-intelligence tool for startup founders. After a short onboarding about your industry, product, region, and scale, it resolves peer companies, tracks niche news and public pricing signals, and produces short actionable briefs.",
  },
  {
    q: "Who is it for?",
    a: "Founders and small teams who need a weekly (or daily, on Premium) view of peers, pricing moves, and niche news—especially useful if you do not have a full research team.",
  },
  {
    q: "What does Free include?",
    a: "Free includes account setup, onboarding, and a limited view of peer monitoring. Premium unlocks full niche news history, peer pricing charts, competitor activity detail, pinned briefs, and daily brief generation with history.",
  },
  {
    q: "What does Premium unlock?",
    a: "Premium unlocks full monitors (news, pricing, competitor activity), daily briefs with pin and history, and dashboard notable updates. Billing is managed through Stripe when you upgrade.",
  },
  {
    q: "Where does the data come from?",
    a: "Snitch uses public web sources via research APIs and language models to summarise what is publicly available. It does not hack private systems or non-public data. Pricing and activity are estimates from public pages and can be incomplete when a company does not publish list prices.",
  },
  {
    q: "How accurate are briefs and peer lists?",
    a: "Peers are matched from your onboarding answers (industry, region, scale, sales band). Briefs and news are AI-assisted summaries of public information. Treat them as a research aid, not legal, financial, or investment advice. Always verify important decisions with primary sources.",
  },
  {
    q: "Why must I confirm I am 13 or older?",
    a: "Snitch is for users aged 13 and over. We store only a yes/no age-verification flag, not your full date of birth, after confirmation.",
  },
  {
    q: "How do I reset my password?",
    a: "Use Forgot password on the sign-in page. If an account exists for that email, we send a short code. For privacy, the same confirmation message is shown whether or not the email is registered.",
  },
  {
    q: "How do I cancel or get a refund?",
    a: "Manage or cancel Premium from Billing (Stripe customer portal when live payments are enabled). Refund rules follow the Terms and Conditions and your local consumer law where it applies.",
  },
  {
    q: "How do I delete my account?",
    a: "Settings → Data & account → Delete account. This removes your Snitch profile data and related monitor/brief records where possible, and signs you out. Stripe subscriptions are cancelled when we can.",
  },
  {
    q: "Is my data shared or sold?",
    a: "We use your account and onboarding details to run monitors and briefs. See the Privacy Policy for categories of data, processors (for example auth, email, payments, and research APIs), and your rights.",
  },
  {
    q: "How do I contact support?",
    a: "Email the address listed in Settings or on the Terms page once you have published a support address. Include the email on your Snitch account so we can find your workspace.",
  },
];

function FaqPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-5">
          <Link to="/" className="text-xl tracking-tight">
            Snitch
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signin" }}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 md:py-14">
        <article className="space-y-10 text-sm leading-relaxed text-muted-foreground md:text-base">
          <div>
            <h1 className="text-3xl tracking-tight text-foreground md:text-4xl">FAQ</h1>
            <p className="mt-2 text-sm">Common questions about Snitch.</p>
            <p className="mt-4">
              For legal detail, see the{" "}
              <Link
                to="/terms"
                className="text-foreground underline-offset-4 hover:underline"
              >
                Terms and Conditions
              </Link>{" "}
              and{" "}
              <Link
                to="/privacy"
                className="text-foreground underline-offset-4 hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </div>

          <div className="space-y-8">
            {FAQS.map((item) => (
              <section key={item.q} className="border-t border-border/60 pt-6">
                <h2 className="text-lg tracking-tight text-foreground md:text-xl">
                  {item.q}
                </h2>
                <p className="mt-3">{item.a}</p>
              </section>
            ))}
          </div>

          <p className="border-t border-border/60 pt-8 text-xs">
            Answers are general and may change as the product evolves. If something on this
            page conflicts with the Terms, the Terms control.
          </p>
        </article>
      </main>
    </div>
  );
}
