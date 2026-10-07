import LegalPageLayout, { LegalSection } from "@/components/LegalPageLayout";

const UPDATED = "3 September 2026";

const Privacy = () => (
  <LegalPageLayout
    eyebrow="Privacy"
    title={<>Privacy <em className="italic">Policy</em></>}
    intro="How Curator District collects, uses and protects information when you browse the site, subscribe, or open a curator shop."
    updated={UPDATED}
  >
    <LegalSection title="1. Who we are">
      <p>
        Curator District ("Curator District", "we", "us") operates curatordistrict.com and the curator
        storefronts hosted on it. This policy explains what information we handle and why. If you have a
        question about anything below, contact us through our <a className="text-foreground underline underline-offset-4" href="/contact">contact page</a>.
      </p>
    </LegalSection>

    <LegalSection title="2. Information we collect">
      <ul className="list-disc pl-5 space-y-2">
        <li><strong className="text-foreground">Information you give us.</strong> Your email address when you subscribe to deal alerts, and the details you submit in the curator application form (name, social handles, audience description, category focus).</li>
        <li><strong className="text-foreground">Account information.</strong> If you register as a curator, we store your login email, shop name, shop slug, profile image, theme choice and your own affiliate tracking ID.</li>
        <li><strong className="text-foreground">Shopping activity.</strong> Items you add to your wishlist or cart, and products you open or share.</li>
        <li><strong className="text-foreground">Click and usage data.</strong> When you click an outbound product link we record the product, the shop it belongs to, a timestamp, approximate country/region derived from your IP address, and basic device/browser information.</li>
        <li><strong className="text-foreground">Order information.</strong> For products sold directly by a curator (non-affiliate), we collect the delivery details you enter at checkout.</li>
      </ul>
      <p>We do not ask for, and do not want, sensitive personal data such as health, biometric or government ID information.</p>
    </LegalSection>

    <LegalSection title="3. How we use it">
      <ul className="list-disc pl-5 space-y-2">
        <li>To display products, run search and discovery, and remember your wishlist and cart.</li>
        <li>To send the deal alerts you asked for — every email includes an unsubscribe link.</li>
        <li>To attribute affiliate clicks and commissions to the correct curator shop.</li>
        <li>To produce aggregate analytics for curators (clicks per product, country breakdown, top performers).</li>
        <li>To review curator applications and operate curator accounts.</li>
        <li>To detect abuse, fraud and technical faults, and to keep the service secure.</li>
      </ul>
    </LegalSection>

    <LegalSection title="4. Cookies and local storage">
      <p>
        We use cookies and browser local storage to keep you signed in, remember your theme, wishlist and
        cart, and to measure which links are clicked. You can clear or block these in your browser settings;
        parts of the site (sign-in, cart, wishlist) will stop working if you do.
      </p>
    </LegalSection>

    <LegalSection title="5. Third parties">
      <p>
        When you click through to a retailer such as Amazon, you leave Curator District and that retailer's
        own privacy policy and cookies apply — including the affiliate cookie that credits the referral. We
        also rely on service providers to host the site and database, deliver email, and run the automated
        content tools used to write product copy and generate promotional images. These providers process data
        on our instructions only.
      </p>
      <p>We do not sell your personal information.</p>
    </LegalSection>

    <LegalSection title="6. Retention">
      <p>
        We keep subscriber emails until you unsubscribe, curator account data for as long as the shop is
        active, and click analytics in aggregated form for trend reporting. Applications that are not
        accepted are deleted once the review round closes.
      </p>
    </LegalSection>

    <LegalSection title="7. Your choices">
      <ul className="list-disc pl-5 space-y-2">
        <li>Unsubscribe from emails at any time using the link in any message.</li>
        <li>Ask us for a copy of the personal data linked to your account, or ask us to correct it.</li>
        <li>Ask us to delete your account and associated data.</li>
        <li>Clear cookies and local storage from your browser to reset wishlist, cart and session data.</li>
      </ul>
      <p>Send any of these requests through the contact page and we will respond within 30 days.</p>
    </LegalSection>

    <LegalSection title="8. Children">
      <p>Curator District is not intended for anyone under 16, and we do not knowingly collect their data.</p>
    </LegalSection>

    <LegalSection title="9. Changes">
      <p>
        If this policy changes we will update the date at the top of this page. Material changes affecting
        curators will also be sent by email.
      </p>
    </LegalSection>
  </LegalPageLayout>
);

export default Privacy;
