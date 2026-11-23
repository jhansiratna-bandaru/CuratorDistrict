import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Store, Handshake, ShieldCheck, Send } from "lucide-react";
import LegalPageLayout, { LegalSection } from "@/components/LegalPageLayout";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { APPLICATION_REPLY_TIME } from "@/lib/sellerInfo";

const EMAIL = "hello@curatordistrict.com";

const REASONS = [
  { icon: Store, title: "Open a shop", body: "Want your own curated storefront? Start with the curator application — it takes about three minutes.", to: "/curators/apply", cta: "Apply as a curator" },
  { icon: Handshake, title: "Brands & partnerships", body: "Collaborations, featured placements and product seeding for our curators.", to: null, cta: null },
  { icon: ShieldCheck, title: "Report a listing", body: "Wrong price, expired deal, or a product that shouldn't be here? Tell us and we'll review it.", to: null, cta: null },
];

const Contact = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
    window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(
      subject || "Curator District enquiry"
    )}&body=${encodeURIComponent(body)}`;
  };

  return (
    <LegalPageLayout
      eyebrow="Contact"
      title={<>Talk to <em className="italic">Curator District</em></>}
      intro="Questions about a listing, a curator shop, or a partnership — write to us and a real person will reply."
    >
      <LegalSection title="Email us">
        <p className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-primary" />
          <a className="text-foreground underline underline-offset-4" href={`mailto:${EMAIL}`}>{EMAIL}</a>
        </p>
        <p>We aim to reply within 2–3 working days. We reply to shop applications within {APPLICATION_REPLY_TIME}.</p>
      </LegalSection>

      <div className="grid sm:grid-cols-3 gap-4">
        {REASONS.map(({ icon: Icon, title, body, to, cta }) => (
          <div key={title} className="rounded-2xl border border-border bg-card p-6">
            <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Icon className="h-4 w-4" />
            </div>
            <h3 className="mt-4 font-serif text-lg text-foreground">{title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            {to && cta && (
              <Link to={to} className="mt-3 inline-block text-[11px] uppercase tracking-[0.18em] text-primary">
                {cta}
              </Link>
            )}
          </div>
        ))}
      </div>

      <LegalSection title="Send a message">
        <form onSubmit={send} className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <Input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input type="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <Textarea rows={6} placeholder="How can we help?" value={message} onChange={(e) => setMessage(e.target.value)} required />
          <Button type="submit" className="rounded-full px-8">
            <Send className="h-4 w-4 mr-2" /> Send message
          </Button>
          <p className="text-xs text-muted-foreground">
            This opens your email app with the message ready to send. Prefer to write directly? Use{" "}
            <a className="text-foreground underline underline-offset-4" href={`mailto:${EMAIL}`}>{EMAIL}</a>.
          </p>
        </form>
      </LegalSection>

      <LegalSection title="A note on purchases">
        <p>
          Most products here are sold by third-party retailers such as Amazon. For order, delivery or return
          questions on those purchases, contact the retailer directly — they hold your order. See our{" "}
          <Link className="text-foreground underline underline-offset-4" to="/affiliate-disclosure">affiliate disclosure</Link> for
          how this works.
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
};

export default Contact;
