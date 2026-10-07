import { Link } from "react-router-dom";
import { Store, Sparkles, BadgePercent } from "lucide-react";

/** Homepage teaser: brand/boutique collaborations, coming soon with zero-commission early access. */
const CollabSection = () => {
  return (
    <section className="bg-[#fbfaf8] px-4 py-12 md:px-8 md:py-[70px]" aria-labelledby="collaborations-heading">
      <div className="mx-auto w-full max-w-[880px]">
        <div className="border border-[#E5E5E5] bg-[#fff] px-6 py-9 sm:px-8 md:px-[44px] md:py-[47px]">
          <div className="mb-[18px] flex flex-wrap items-center gap-2.5">
            <span className="font-sans text-[9px] font-semibold uppercase tracking-[0.2em] text-[#756d66]">
              Collaborations
            </span>
            <span className="border border-[#d9d5d1] px-[9px] py-[5px] font-sans text-[8px] font-medium uppercase leading-none tracking-[0.2em] text-[#9b958f]">
              Coming soon
            </span>
          </div>

          <h2 id="collaborations-heading" className="max-w-[680px] font-display text-[29px] leading-[1.06] tracking-[-0.035em] text-[#2d2521] sm:text-[32px] md:text-[36px]">
            Own a boutique or make your own goods? Build your storefront with us.
          </h2>
          <p className="mt-4 max-w-[690px] font-sans text-[12px] leading-[1.55] text-[#817b76] sm:text-[12.5px]">
            We're opening Curator District to small boutiques, independent labels and own-manufacture brands — your own shop
            page, your own products, your own audience. Early partners join at{" "}
            <span className="font-medium text-[#39312c]">zero commission</span>.
          </p>

          <div className="mt-7 grid gap-0 sm:grid-cols-3 sm:gap-5 md:mt-[30px]">
            {[
              { icon: Store, t: "Your own storefront", d: "A branded shop page with your catalogue, story and links." },
              { icon: BadgePercent, t: "Zero commission", d: "Early access partners keep 100% of every sale." },
              { icon: Sparkles, t: "Creative merchandising", d: "Product write-ups, imagery and social posts, included." },
            ].map(({ icon: Icon, t, d }) => (
              <div key={t} className="border-t border-[#ededeb] py-4 sm:py-0 sm:pt-[13px]">
                <Icon strokeWidth={1.45} className="mb-[11px] h-[15px] w-[15px] text-[#ae8452]" aria-hidden="true" />
                <p className="font-sans text-[12px] font-medium leading-[1.3] text-[#3b332e]">{t}</p>
                <p className="mt-[7px] max-w-[210px] font-sans text-[11px] leading-[1.55] text-[#8b8580]">{d}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col items-start gap-3.5 sm:mt-[30px] sm:flex-row sm:items-center sm:gap-[15px]">
            <Link
              to="/curators/apply"
              className="inline-flex min-h-[40px] items-center justify-center bg-[#30241f] px-[29px] py-3 font-sans text-[9px] font-semibold uppercase tracking-[0.2em] text-[#fff] transition-opacity duration-200 hover:opacity-85"
            >
              Request early access
            </Link>
            <p className="font-sans text-[10px] italic leading-[1.4] text-[#918a84]">
              Limited partner slots at launch — we'll reach out in order of application.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CollabSection;
