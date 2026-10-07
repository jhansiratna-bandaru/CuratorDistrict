import LegalPageLayout, { LegalSection } from "@/components/LegalPageLayout";

const UPDATED = "3 September 2026";

const AffiliateDisclosure = () => (
  <LegalPageLayout
    eyebrow="Transparency"
    title={<>Affiliate <em className="italic">Disclosure</em></>}
    intro="How Curator District makes money, and what that means for the prices you pay."
    updated={UPDATED}
  >
    <LegalSection title="The short version">
      <p>
        Curator District participates in affiliate programmes, including the Amazon Associates Programme. As
        an Amazon Associate we earn from qualifying purchases. If you click a link here and buy something, we
        or the curator who picked it may earn a commission — <strong className="text-foreground">at no extra cost to you</strong>.
        You never pay more for using our link.
      </p>
    </LegalSection>

    <LegalSection title="How affiliate links work">
      <p>
        Product links on this site are tagged with an affiliate tracking ID. When you click one, the retailer
        sets a cookie that credits the referral for a limited window. If you complete a purchase in that
        window, the retailer pays a small percentage of the sale to the referring account. The retailer sets
        the price; we cannot change it.
      </p>
    </LegalSection>

    <LegalSection title="Who earns what">
      <p>
        Products inside a curator's shop carry that curator's own tracking ID, so the commission goes to them.
        Products on the main Curator District pages carry ours. Either way, the commission comes out of the
        retailer's margin, not your wallet.
      </p>
    </LegalSection>

    <LegalSection title="How this affects what we show">
      <p>
        Curators choose products because they think they're worth buying. Commission rates are not used to
        rank listings, and we do not accept payment for a higher position in search results or on the
        homepage. Where a brand partnership or sponsored placement exists, it is labelled.
      </p>
    </LegalSection>

    <LegalSection title="Prices and availability">
      <p>
        Prices and discounts shown here are captured from retailers and refreshed periodically, so they can
        change or expire without notice. Always check the price on the retailer's page before you buy — that
        is the price that applies.
      </p>
    </LegalSection>

    <LegalSection title="Reviews and opinions">
      <p>
        Opinions and picks published on Curator District are those of the curator who wrote them. Some product
        copy may be drafted with assisted content tools using public product information and reviewed before publishing. We
        do not publish fabricated testimonials or invented results.
      </p>
    </LegalSection>

    <LegalSection title="Questions">
      <p>
        If anything about a listing or a link is unclear, reach out through our{" "}
        <a className="text-foreground underline underline-offset-4" href="/contact">contact page</a> and we'll explain it.
      </p>
    </LegalSection>
  </LegalPageLayout>
);

export default AffiliateDisclosure;
