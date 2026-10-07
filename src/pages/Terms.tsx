import LegalPageLayout, { LegalSection } from "@/components/LegalPageLayout";

const UPDATED = "3 September 2026";

const Terms = () => (
  <LegalPageLayout
    eyebrow="Terms"
    title={<>Terms of <em className="italic">Service</em></>}
    intro="The rules for using Curator District as a shopper and as a curator running a storefront on the platform."
    updated={UPDATED}
  >
    <LegalSection title="1. Agreement">
      <p>
        By browsing Curator District or opening a curator shop, you agree to these terms. If you do not agree,
        please do not use the service.
      </p>
    </LegalSection>

    <LegalSection title="2. What Curator District is">
      <p>
        Curator District is a discovery platform. Most products shown here are hand-picked by curators and
        sold by third-party retailers such as Amazon. We are not the seller of those items: we do not hold
        stock, take payment, ship, or process returns for them. Your purchase contract is with the retailer.
      </p>
      <p>
        Some curators also sell their own products directly through the platform. Those listings are clearly
        operated by that curator, who is responsible for fulfilment, delivery and customer service.
      </p>
    </LegalSection>

    <LegalSection title="3. Prices and availability">
      <p>
        Prices, discounts and stock shown on Curator District are captured from retailers and may be out of
        date by the time you click through. The price displayed at the retailer's checkout is the price that
        applies. We make no guarantee that any deal will still be live.
      </p>
    </LegalSection>

    <LegalSection title="4. Accounts">
      <ul className="list-disc pl-5 space-y-2">
        <li>You are responsible for keeping your login credentials secure and for activity under your account.</li>
        <li>Provide accurate information, and keep your shop details current.</li>
        <li>We may suspend or close accounts that breach these terms or applicable law.</li>
      </ul>
    </LegalSection>

    <LegalSection title="5. Curator obligations">
      <ul className="list-disc pl-5 space-y-2">
        <li>Use your own valid affiliate tracking IDs and comply with each affiliate programme's operating agreement, including Amazon Associates' disclosure and pricing rules.</li>
        <li>Do not misstate prices, savings or product claims, and do not publish fake reviews or endorsements.</li>
        <li>Only upload images, logos and copy you have the right to use.</li>
        <li>Do not list illegal, counterfeit, hateful, adult or otherwise prohibited items.</li>
        <li>Do not use the platform to send spam or to scrape it at a scale that harms performance.</li>
        <li>If you sell your own products, honour your stated delivery times, refund and returns policy.</li>
      </ul>
      <p>You keep ownership of the content you upload, and grant us a licence to display and promote it on the platform and its social channels while your shop is active.</p>
    </LegalSection>

    <LegalSection title="6. Assisted content">
      <p>
        The platform offers automated content tools that draft product copy and generate promotional images and
        videos. Results can be inaccurate or imperfect. You are responsible for reviewing anything you publish
        and for making sure it is truthful and compliant with the rules of the platform you post it to.
      </p>
    </LegalSection>

    <LegalSection title="7. Fees">
      <p>
        A free tier is available. Paid plans, where used, are billed as described on the pricing page at the
        time you subscribe, and you can cancel at any time — access continues until the end of the paid
        period. Affiliate commissions are paid to you directly by the affiliate programme under your own tag,
        not by us.
      </p>
    </LegalSection>

    <LegalSection title="8. Intellectual property">
      <p>
        The Curator District name, monogram, site design and software are ours. Product names, images and
        trademarks belong to their respective owners and are used to identify the products listed.
      </p>
    </LegalSection>

    <LegalSection title="9. Availability and liability">
      <p>
        The service is provided "as is". We work to keep it available but do not promise uninterrupted or
        error-free operation. To the extent permitted by law, we are not liable for losses arising from
        third-party retailers, missed deals, expired prices, or content published by curators.
      </p>
    </LegalSection>

    <LegalSection title="10. Termination">
      <p>
        You may stop using the service or ask us to delete your shop at any time. We may suspend or remove a
        shop that breaches these terms, is inactive for an extended period, or puts the platform's affiliate
        standing at risk.
      </p>
    </LegalSection>

    <LegalSection title="11. Changes to these terms">
      <p>
        We may update these terms; the date above shows the current version. Continuing to use the service
        after an update means you accept it.
      </p>
    </LegalSection>
  </LegalPageLayout>
);

export default Terms;
