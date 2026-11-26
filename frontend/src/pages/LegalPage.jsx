import { Link, NavLink } from 'react-router-dom';
import { LEGAL } from '../legal/config';

function Fill({ value, label }) {
  return value ? <>{value}</> : <mark className="placeholder">[{label}]</mark>;
}

const operator = <Fill value={LEGAL.operator} label="operator name" />;
const email = LEGAL.contactEmail
  ? <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
  : <Fill value={null} label="contact email" />;

const STORAGE = [
  { key: 'sb-…-auth-token', where: 'Local storage', why: 'Keeps you signed in. Only present while you have an account session.', lasts: 'Until you sign out' },
  { key: 'sb-…-auth-token-code-verifier', where: 'Local storage', why: 'A one-time security code used while confirming your email or resetting your password.', lasts: 'Removed once used' },
  { key: 'cinephilia_watchlist', where: 'Local storage', why: 'A copy of the films you saved, so your season appears instantly and works offline.', lasts: 'Until you clear it or sign out' },
  { key: 'cinephilia_user_id', where: 'Local storage', why: 'A random ID for this browser so guests can save films without an account. It contains nothing about you.', lasts: 'Until you clear your browser data' },
  { key: 'cinephilia_notice_seen', where: 'Local storage', why: 'Remembers that you have read the storage notice, so it doesn’t keep appearing.', lasts: 'Until you clear your browser data' },
  { key: 'cinephilia_reel_seed', where: 'Session storage', why: 'Keeps the Browse wildcard shuffle in the same order while you scroll.', lasts: 'Until you close the tab' },
];

function Privacy() {
  return (
    <>
      <h1 className="legal__title">Privacy policy</h1>
      <p className="legal__meta">Effective {LEGAL.effectiveDate}</p>

      <p>Cinephilia is run by {operator}{LEGAL.country ? `, based in ${LEGAL.country}` : ''} (&ldquo;we&rdquo;). This policy explains what we collect when you use {LEGAL.site}, why, who helps us run the service, and the choices you have. Questions or requests: {email}.</p>

      <h2>The short version</h2>
      <ul>
        <li>You can use Cinephilia without an account. Guests&rsquo; saved films stay tied to a random ID in their browser.</li>
        <li>If you create an account we keep your email address, your chosen tastes and your saved films. Your password is never visible to us; our sign-in provider stores only a one-way hash of it.</li>
        <li>No advertising, no tracking, no analytics, and we never sell or share your data for marketing.</li>
        <li>You can download everything we hold about you, or delete your account, from your account page at any time.</li>
      </ul>

      <h2>What we collect</h2>
      <h3>If you create an account</h3>
      <ul>
        <li><strong>Email address and password.</strong> Used to sign you in, confirm your address, and send password-reset links. The password is hashed by our sign-in provider before storage.</li>
        <li><strong>Your tastes.</strong> The genres, story interests and five films you choose at sign-up, used only to build your feed and your spins.</li>
        <li><strong>Saved films.</strong> The films in &ldquo;Your season&rdquo;, with the film details shown on the page.</li>
        <li><strong>Sign-in records.</strong> Our sign-in provider keeps security logs of sign-ins, including IP address, browser type and time, to protect accounts against abuse.</li>
      </ul>
      <h3>If you use the site as a guest</h3>
      <ul>
        <li><strong>A random browser ID</strong> and any films you save, so your season works without an account.</li>
      </ul>
      <h3>When anyone uses the site</h3>
      <ul>
        <li><strong>Searches.</strong> What you type is sent to our server to find films. We don&rsquo;t store searches in a database or link them to your account, though our hosting provider&rsquo;s request logs may briefly contain them.</li>
        <li><strong>Technical data.</strong> Like every website, our hosting providers receive your IP address and browser details when you load pages, and keep short-lived logs for security and reliability.</li>
      </ul>

      <h2>Why we use it, and our legal basis</h2>
      <ul>
        <li><strong>To provide the service you asked for</strong> (your account, feed, season and spins): performance of our agreement with you.</li>
        <li><strong>To keep the service secure and working</strong> (sign-in logs, rate limiting, error logs): our legitimate interest in protecting users and the service.</li>
        <li><strong>To send account emails</strong> (confirmation and password reset only, never marketing): performance of our agreement with you.</li>
      </ul>

      <h2>Who helps us run Cinephilia</h2>
      <p>We use a small number of providers who process data on our behalf and only as needed to run the service:</p>
      <ul>
        <li><strong>Supabase</strong>: sign-in, account emails and our database (hosted in the EU, Ireland region).</li>
        <li><strong>Render</strong>: runs our recommendation server.</li>
        <li><strong>Vercel</strong>: hosts this website.</li>
        <li><strong>The Movie Database (TMDB)</strong>: film posters are loaded directly from TMDB&rsquo;s image servers, so TMDB receives your IP address when your browser requests them. Film information comes from TMDB; this product uses the TMDB API but is not endorsed or certified by TMDB.</li>
      </ul>
      <p>Some of these providers may process data outside your country, including in the United States. Where that happens they rely on recognised safeguards such as Standard Contractual Clauses.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Account data: until you delete your account. Deletion removes your tastes, saved films and sign-in from our systems straight away; provider backups and security logs expire on their own schedules, usually within 30 days.</li>
        <li>Guest data: stays in your browser until you clear it; saved films linked to a guest ID are kept until you remove them.</li>
      </ul>

      <h2>Your rights</h2>
      <p>Depending on where you live, you may have the right to access, correct, export or delete your data, to object to or restrict how we use it, and to complain to your data protection authority. You can:</p>
      <ul>
        <li>Download your data or delete your account from your <Link to="/account">account page</Link>.</li>
        <li>Change your tastes at any time from the same page.</li>
        <li>Email {email} for anything else. We aim to reply within 30 days.</li>
      </ul>

      <h2>Security</h2>
      <p>Connections are encrypted, passwords are hashed, every signed-in request is verified, and the tables holding your data can&rsquo;t be reached with the public keys used in the browser. No system is perfectly secure; if a breach ever affects your data we will tell you and the relevant authorities as the law requires.</p>

      <h2>Children</h2>
      <p>Cinephilia isn&rsquo;t intended for children. You must be at least {LEGAL.minimumAge} to create an account. If you believe a child has given us data, contact us and we will delete it.</p>

      <h2>Changes</h2>
      <p>If we change this policy we will update the date above, and for significant changes we will tell account holders by email or on the site before they take effect.</p>

      <p>See also our <Link to="/cookies">cookie and storage policy</Link> and <Link to="/terms">terms of service</Link>.</p>
    </>
  );
}

function Cookies() {
  return (
    <>
      <h1 className="legal__title">Cookie and storage policy</h1>
      <p className="legal__meta">Effective {LEGAL.effectiveDate}</p>

      <p>Cinephilia doesn&rsquo;t use cookies, and we don&rsquo;t use any analytics, advertising or tracking technology. We do keep a few small items in your browser&rsquo;s own storage, each strictly necessary for something you asked the site to do. Because they are strictly necessary, the law doesn&rsquo;t require your consent for them, but you should know what they are.</p>

      <h2>What we store in your browser</h2>
      <div className="legal__table-wrap">
        <table className="legal__table">
          <thead><tr><th scope="col">Name</th><th scope="col">Where</th><th scope="col">What it&rsquo;s for</th><th scope="col">How long</th></tr></thead>
          <tbody>
            {STORAGE.map((s) => (
              <tr key={s.key}><td><code>{s.key}</code></td><td>{s.where}</td><td>{s.why}</td><td>{s.lasts}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Third parties</h2>
      <p>Film posters load from TMDB&rsquo;s image servers and fonts are served from our own site. We haven&rsquo;t added any third-party scripts that set cookies. If that ever changes, for example by adding analytics, we will update this policy and ask for your consent first.</p>

      <h2>Your choices</h2>
      <p>You can clear these items at any time in your browser settings (look for &ldquo;site data&rdquo; or &ldquo;storage&rdquo;). Doing so signs you out and, for guests, forgets the films saved on that device.</p>

      <p>Questions: {email}. See also our <Link to="/privacy">privacy policy</Link>.</p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1 className="legal__title">Terms of service</h1>
      <p className="legal__meta">Effective {LEGAL.effectiveDate}</p>

      <p>These terms are an agreement between you and {operator} about your use of Cinephilia at {LEGAL.site}. By using the site or creating an account you agree to them. If you don&rsquo;t agree, please don&rsquo;t use Cinephilia.</p>

      <h2>The service</h2>
      <p>Cinephilia helps you discover films: it recommends titles, builds a personal feed from your tastes, and lets you keep a list of films to watch. It is free. We don&rsquo;t stream, sell or host films. Recommendations are generated automatically and may not always suit you.</p>

      <h2>Your account</h2>
      <ul>
        <li>You must be at least {LEGAL.minimumAge} years old to create an account.</li>
        <li>Give a real email address you control, and keep your password private. You&rsquo;re responsible for activity on your account; tell us at {email} if you think someone else has accessed it.</li>
        <li>One person per account. Don&rsquo;t create accounts automatically or in bulk.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>Don&rsquo;t misuse Cinephilia. In particular, don&rsquo;t:</p>
      <ul>
        <li>scrape, copy or harvest the catalogue or other users&rsquo; data, or use automated tools to send large numbers of requests;</li>
        <li>try to break, probe or bypass our security, rate limits or sign-in;</li>
        <li>interfere with the service or other people&rsquo;s use of it;</li>
        <li>use the service for anything unlawful.</li>
      </ul>

      <h2>Film information and content</h2>
      <p>Film details and posters come from The Movie Database (TMDB) and belong to their respective owners. This product uses the TMDB API but is not endorsed or certified by TMDB. Some films in the catalogue are intended for adult audiences; check a film&rsquo;s rating before watching. The Cinephilia name, design and software are ours.</p>

      <h2>Availability and changes</h2>
      <p>We provide Cinephilia &ldquo;as is&rdquo; and may change, pause or stop parts of it. Our servers sleep when idle, so the first visit after a quiet period can take a little longer. We may update these terms; for significant changes we will give account holders notice before they take effect, and continuing to use the service afterwards means you accept them.</p>

      <h2>Ending your account</h2>
      <p>You can delete your account at any time from your <Link to="/account">account page</Link>. We may suspend or close accounts that break these terms, with notice where reasonable.</p>

      <h2>Liability</h2>
      <p>To the fullest extent the law allows, we are not liable for indirect or consequential losses, or for losses caused by events outside our reasonable control, and our total liability to you is limited to the amount you have paid us, which for a free service is nothing. Nothing in these terms limits liability that cannot legally be limited, or your rights as a consumer.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by <Fill value={LEGAL.governingLaw} label="governing law, e.g. the laws of Ghana" />. If you live elsewhere, you keep any protections your local law gives you.</p>

      <h2>Contact</h2>
      <p>{email}. See also our <Link to="/privacy">privacy policy</Link> and <Link to="/cookies">cookie and storage policy</Link>.</p>
    </>
  );
}

const DOCS = { privacy: Privacy, terms: Terms, cookies: Cookies };

export default function LegalPage({ doc }) {
  const Doc = DOCS[doc];
  return (
    <main id="main" className="legal">
      <nav className="legal__nav" aria-label="Policies">
        <NavLink to="/privacy" className="legal__link">Privacy</NavLink>
        <NavLink to="/terms" className="legal__link">Terms</NavLink>
        <NavLink to="/cookies" className="legal__link">Cookies &amp; storage</NavLink>
      </nav>
      <article className="legal__body"><Doc /></article>
    </main>
  );
}
