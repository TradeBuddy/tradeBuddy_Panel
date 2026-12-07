import { useEffect, type ReactNode } from "react";
import { ArrowLeft, FileText, Moon, ShieldCheck, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { getToken } from "../../api/baseApi";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_LAST_UPDATED,
  OPERATOR_NAME,
  PRIVACY_PATH,
  SERVICE_NAME,
  TERMS_PATH,
  TERMS_VERSION,
} from "../../features/legal/legal";

type Section = { id: string; title: string; body: ReactNode };

/** The contact line both documents end with - an email link when one is configured. */
function Contact() {
  return LEGAL_CONTACT_EMAIL ? (
    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
  ) : (
    <>the support contact shown in the app, or your {SERVICE_NAME} administrator</>
  );
}

const TERMS_SECTIONS: Section[] = [
  {
    id: "acceptance",
    title: "1. About these terms",
    body: (
      <>
        <p>
          These Terms of Use (&ldquo;Terms&rdquo;) govern your use of the {SERVICE_NAME} website, web application and related services (the
          &ldquo;Service&rdquo;), operated by {OPERATOR_NAME} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account or using the Service you
          agree to these Terms and to our <Link to={PRIVACY_PATH}>Privacy Policy</Link>. If you do not agree, please do not use the Service.
        </p>
      </>
    ),
  },
  {
    id: "education",
    title: "2. Education and research only - no investment advice",
    body: (
      <>
        <p>
          {SERVICE_NAME} is an education and research platform. It provides market data, analytics, scores, setups, backtests and written
          explanations to help you understand how Indian equity, futures and options markets work.
        </p>
        <ul>
          <li>
            Nothing on the Service is investment advice, a research report, a recommendation, or an offer or solicitation to buy or sell any
            security or derivative.
          </li>
          <li>
            We are not registered with the Securities and Exchange Board of India (SEBI) as an investment adviser, research analyst or stock
            broker, and we do not act in any of those capacities.
          </li>
          <li>
            Scores, signals and &ldquo;setups&rdquo; are produced by rules and models applied to market data. They are illustrations for study,
            not predictions or guarantees, and they do not consider your personal financial situation.
          </li>
          <li>Past performance and backtested or simulated results do not indicate or guarantee future results.</li>
        </ul>
        <p>You are solely responsible for your own investment and trading decisions. Consult a SEBI-registered investment adviser before acting.</p>
      </>
    ),
  },
  {
    id: "no-trading",
    title: "3. We never trade or hold funds for you",
    body: (
      <>
        <p>
          The Service does not place orders on any exchange, does not connect to your broker account, and never receives, holds or manages your
          money or securities. Order tickets, positions, &ldquo;autopilot&rdquo; results and P&amp;L shown in the app are simulated (paper)
          trades that exist only inside {SERVICE_NAME}.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "4. Your account",
    body: (
      <ul>
        <li>You must be at least 18 years old and able to enter into a binding contract under Indian law to use the Service.</li>
        <li>Give accurate information, keep your password confidential, and tell us promptly if you suspect unauthorised use of your account.</li>
        <li>Accounts are personal. Do not share, sell or transfer your account or let others use it.</li>
        <li>You are responsible for activity that happens under your account.</li>
      </ul>
    ),
  },
  {
    id: "market-data",
    title: "5. Market data",
    body: (
      <>
        <p>
          Live and historical market data is obtained from third-party providers, including Upstox, through accounts operated by {SERVICE_NAME}.
          You do not need to connect a broker account of your own.
        </p>
        <ul>
          <li>
            Data may be delayed, interrupted, incomplete or inaccurate, and live data may be unavailable at times (for example before the daily
            provider login, or during a provider outage). Always verify prices with your broker or the exchange before acting.
          </li>
          <li>
            Market data is licensed for your personal, non-commercial viewing only. You may not copy, redistribute, resell, publish, scrape or
            feed it into another product or service.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "subscriptions",
    title: "6. Plans, payments and renewals",
    body: (
      <ul>
        <li>Some features require a free trial or a paid plan. Prices, inclusions and billing periods are shown before you pay.</li>
        <li>
          Payments are processed by Razorpay. We do not see or store your full card, UPI or bank details. Applicable taxes are included or shown
          at checkout.
        </li>
        <li>
          A plan gives access to the features listed for it for the period paid for. Refunds, if any, follow the terms shown with the plan at the
          time of purchase, or as required by law.
        </li>
        <li>We may change prices or plan features for future billing periods; we will tell you before a change affects a renewal.</li>
      </ul>
    ),
  },
  {
    id: "ai",
    title: "7. AI-generated explanations",
    body: (
      <p>
        Some explanations and answers are generated by artificial-intelligence models from market context. They can be incomplete, out of date
        or wrong, and are provided for learning only. Do not rely on them as advice.
      </p>
    ),
  },
  {
    id: "acceptable-use",
    title: "8. Acceptable use",
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>use the Service for any unlawful purpose, including market manipulation or misleading other investors;</li>
          <li>
            present {SERVICE_NAME} output to others as investment advice or research, or use it to run a paid tips, advisory or signals service;
          </li>
          <li>reverse-engineer, scrape, overload, probe or bypass the security or access limits of the Service;</li>
          <li>upload malware, or access accounts or data that are not yours.</li>
        </ul>
      </>
    ),
  },
  {
    id: "ip",
    title: "9. Intellectual property",
    body: (
      <p>
        The Service, its software, design, scoring methods and content belong to {OPERATOR_NAME} or its licensors. We grant you a limited,
        personal, non-exclusive, non-transferable licence to use the Service under these Terms. Market data remains the property of its
        providers and exchanges.
      </p>
    ),
  },
  {
    id: "liability",
    title: "10. Disclaimers and limitation of liability",
    body: (
      <>
        <p>
          The Service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of accuracy, completeness, availability
          or fitness for a particular purpose, to the extent permitted by law.
        </p>
        <p>
          To the fullest extent permitted by law, {OPERATOR_NAME} is not liable for any trading or investment loss, loss of profit, or indirect
          or consequential loss arising from your use of, or reliance on, the Service or its data. Our total liability for any claim relating to
          the Service is limited to the fees you paid us in the three months before the claim arose.
        </p>
      </>
    ),
  },
  {
    id: "termination",
    title: "11. Suspension and termination",
    body: (
      <p>
        You can stop using the Service and ask us to close your account at any time. We may suspend or close an account that breaches these
        Terms, puts the Service or other users at risk, or where the law requires us to.
      </p>
    ),
  },
  {
    id: "changes",
    title: "12. Changes to these terms",
    body: (
      <p>
        We may update these Terms as the Service or the law changes. We will show the new date at the top of this page and, for material
        changes, ask you to accept the updated Terms in the app. Continuing to use the Service after that means you accept them.
      </p>
    ),
  },
  {
    id: "law",
    title: "13. Governing law and disputes",
    body: (
      <p>
        These Terms are governed by the laws of India. Any dispute will be subject to the exclusive jurisdiction of the competent courts in
        India. Please contact us first - most concerns can be resolved quickly.
      </p>
    ),
  },
  {
    id: "contact",
    title: "14. Contact",
    body: (
      <p>
        Questions about these Terms: <Contact />.
      </p>
    ),
  },
];

const PRIVACY_SECTIONS: Section[] = [
  {
    id: "scope",
    title: "1. Who we are",
    body: (
      <p>
        This Privacy Policy explains how {OPERATOR_NAME} (&ldquo;we&rdquo;) collects, uses and protects personal data when you use{" "}
        {SERVICE_NAME}. We process personal data in line with the Digital Personal Data Protection Act, 2023 and other applicable Indian law.
      </p>
    ),
  },
  {
    id: "collect",
    title: "2. What we collect",
    body: (
      <ul>
        <li>
          <strong>Account details</strong> - your email address, an optional name, and your password stored only as a one-way hash (we can
          never see it).
        </li>
        <li>
          <strong>Preferences and activity</strong> - settings, watchlists, alerts, paper trades, backtests and saved research you create in the
          app.
        </li>
        <li>
          <strong>Plan and payment records</strong> - your plan, billing dates, and the payment and order references Razorpay returns. Card, UPI
          and bank details are handled by Razorpay, not by us.
        </li>
        <li>
          <strong>Telegram link</strong> - if you choose to receive alerts on Telegram, your Telegram chat ID.
        </li>
        <li>
          <strong>Acceptance records</strong> - the date and time you accepted the risk disclosure and these policies, and the version accepted.
        </li>
        <li>
          <strong>Technical data</strong> - IP address, browser and device details, and request logs, used for security, rate limiting and
          troubleshooting.
        </li>
      </ul>
    ),
  },
  {
    id: "not-collect",
    title: "3. What we don't collect",
    body: (
      <ul>
        <li>We do not ask for, or connect to, your broker or demat account, and we never hold your funds or securities.</li>
        <li>We do not collect your PAN, Aadhaar or bank details.</li>
        <li>We do not use advertising or third-party analytics trackers, and we never sell your personal data.</li>
      </ul>
    ),
  },
  {
    id: "use",
    title: "4. How we use it",
    body: (
      <ul>
        <li>to create and secure your account, and keep you signed in;</li>
        <li>to provide market data, research tools, alerts and your saved work;</li>
        <li>to manage trials, plans and payments, and send service notices (for example renewal reminders);</li>
        <li>to prevent abuse, investigate problems and improve the Service;</li>
        <li>to meet legal, tax and regulatory obligations.</li>
      </ul>
    ),
  },
  {
    id: "sharing",
    title: "5. Who we share it with",
    body: (
      <>
        <p>We share personal data only with service providers that help us run the Service, and only what each one needs:</p>
        <ul>
          <li>
            <strong>Razorpay</strong> - to process payments.
          </li>
          <li>
            <strong>OpenAI</strong> - when you ask for an AI explanation or ask a question, the market context and the text of your question are
            sent to generate the answer. Your name and email are not sent.
          </li>
          <li>
            <strong>Telegram</strong> - to deliver alerts, only if you link it.
          </li>
          <li>
            <strong>Hosting and infrastructure providers</strong> - to store data and run the Service.
          </li>
        </ul>
        <p>
          Market data flows <em>from</em> providers such as Upstox to us; we do not send your personal data to them. We may also disclose data
          where the law requires it, or to protect the rights and safety of our users and the Service.
        </p>
      </>
    ),
  },
  {
    id: "browser",
    title: "6. Data stored in your browser",
    body: (
      <p>
        We use your browser&apos;s local storage - not advertising cookies - to keep you signed in and to remember your theme, settings, chart
        drawings and layouts, and radar filters on this device. Signing out removes your sign-in token; you can clear the rest in your browser
        settings.
      </p>
    ),
  },
  {
    id: "security",
    title: "7. How we protect it",
    body: (
      <p>
        Passwords are hashed, sensitive credentials are encrypted at rest, access to production data is restricted, and requests are protected
        by authentication and rate limits. No system is perfectly secure; if a breach affects your data we will notify you and the authorities
        as the law requires.
      </p>
    ),
  },
  {
    id: "retention",
    title: "8. How long we keep it",
    body: (
      <p>
        We keep account data while your account is open. When you ask us to delete your account we erase or anonymise your personal data,
        except records we must keep for longer by law (for example payment and tax records).
      </p>
    ),
  },
  {
    id: "rights",
    title: "9. Your rights",
    body: (
      <>
        <p>Subject to applicable law, you can:</p>
        <ul>
          <li>ask for a summary of the personal data we hold about you and how it is used;</li>
          <li>correct or update inaccurate data;</li>
          <li>ask us to erase your data and close your account;</li>
          <li>withdraw consent (this may mean we can no longer provide the Service);</li>
          <li>nominate someone to exercise these rights for you; and</li>
          <li>raise a grievance with us, and if unresolved, with the Data Protection Board of India.</li>
        </ul>
        <p>
          To use these rights, contact us at <Contact />. We aim to respond within 30 days.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "10. Children",
    body: <p>The Service is for adults only. We do not knowingly collect data from anyone under 18.</p>,
  },
  {
    id: "changes",
    title: "11. Changes to this policy",
    body: (
      <p>
        We will post any update here with a new date, and ask you to accept material changes in the app. See also our{" "}
        <Link to={TERMS_PATH}>Terms of Use</Link>.
      </p>
    ),
  },
  {
    id: "contact",
    title: "12. Contact and grievances",
    body: (
      <p>
        For privacy questions, requests or complaints, contact our grievance officer at <Contact />.
      </p>
    ),
  },
];

function LegalDocument({ kind }: { kind: "terms" | "privacy" }) {
  const { dark, toggleTheme } = useAppTheme();
  const isTerms = kind === "terms";
  const title = isTerms ? "Terms of Use" : "Privacy Policy";
  const sections = isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS;
  const signedIn = Boolean(getToken());

  useEffect(() => {
    document.title = `${title} - ${SERVICE_NAME}`;
    window.scrollTo?.(0, 0);
  }, [title]);

  const muted = dark ? "text-slate-400" : "text-slate-500";
  const card = dark ? "border-[#2b3140] bg-[#151922]" : "border-slate-200 bg-white";

  return (
    <main
      data-dashboard-themed="true"
      className={`min-h-[100dvh] ${dark ? "bg-[#0f1115] text-slate-200" : "bg-[#eaeff7] text-slate-700"}`}
    >
      <header className={`sticky top-0 z-10 border-0 border-b border-solid backdrop-blur ${dark ? "border-[#242a36] bg-[#0f1115]/90" : "border-slate-200 bg-[#eaeff7]/90"}`}>
        <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to={signedIn ? "/" : "/login"}
            className={`inline-flex items-center gap-1.5 text-xs font-bold no-underline ${dark ? "text-slate-300 hover:text-white" : "text-slate-600 hover:text-slate-950"}`}
          >
            <ArrowLeft size={14} aria-hidden /> {signedIn ? `Back to ${SERVICE_NAME}` : "Back to sign in"}
          </Link>
          <nav aria-label="Legal documents" className="flex items-center gap-1">
            {[
              { to: TERMS_PATH, label: "Terms of Use", active: isTerms },
              { to: PRIVACY_PATH, label: "Privacy Policy", active: !isTerms },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={item.active ? "page" : undefined}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold no-underline ${
                  item.active
                    ? dark
                      ? "bg-[#1f2532] text-white"
                      : "bg-white text-slate-950 shadow-sm"
                    : dark
                      ? "text-slate-400 hover:text-white"
                      : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Switch to Light mode" : "Switch to Dark mode"}
              className={`ml-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border ${
                dark ? "border-[#2b3140] bg-[#151922] text-amber-400" : "border-slate-300 bg-white text-blue-600"
              }`}
            >
              {dark ? <Sun size={14} aria-hidden /> : <Moon size={14} aria-hidden />}
            </button>
          </nav>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1080px] grid-cols-1 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Contents */}
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-20">
            <p className={`m-0 mb-2 text-[11px] font-bold uppercase tracking-[0.14em] ${muted}`}>On this page</p>
            <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className={`block rounded-md px-2 py-1 text-xs leading-snug no-underline ${dark ? "text-slate-400 hover:bg-[#151922] hover:text-white" : "text-slate-500 hover:bg-white hover:text-slate-900"}`}
                  >
                    {section.title.replace(/^\d+\.\s*/, "")}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <article className={`rounded-2xl border px-5 py-7 sm:px-9 ${card}`}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${
              dark ? "border-[#2b3140] bg-[#12151c] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"
            }`}
          >
            {isTerms ? <FileText size={12} aria-hidden /> : <ShieldCheck size={12} aria-hidden />} {SERVICE_NAME}
          </span>
          <h1 className={`m-0 mt-3 text-[1.75rem] font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>{title}</h1>
          <p className={`m-0 mt-1.5 text-xs ${muted}`}>
            Last updated {LEGAL_LAST_UPDATED} · Version {TERMS_VERSION}
          </p>

          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-[13px] leading-relaxed ${
              dark ? "border-blue-500/25 bg-blue-500/10 text-blue-100" : "border-blue-200 bg-blue-50 text-blue-900"
            }`}
          >
            {isTerms ? (
              <>
                <strong>In short:</strong> {SERVICE_NAME} is for learning and research. It is not investment advice, it never places real trades,
                and every decision you make in the market is your own.
              </>
            ) : (
              <>
                <strong>In short:</strong> we collect only what we need to run your account, we never sell your data, we use no ad or analytics
                trackers, and you can ask us to see, correct or delete your data at any time.
              </>
            )}
          </div>

          <div className={`legal-prose mt-2 ${dark ? "legal-prose-dark" : ""}`}>
            {sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-20">
                <h2 className={dark ? "text-white" : "text-slate-950"}>{section.title}</h2>
                {section.body}
              </section>
            ))}
          </div>
        </article>
      </div>
    </main>
  );
}

export function TermsPage() {
  return <LegalDocument kind="terms" />;
}

export function PrivacyPage() {
  return <LegalDocument kind="privacy" />;
}
