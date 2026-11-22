import logoIcon from "@/assets/cd-logo.png";

export default function EmailPreview({ subject, heading, body, buttonLabel, buttonUrl, to }: {
  subject: string; heading?: string | null; body: string; buttonLabel?: string | null; buttonUrl?: string | null; to?: string;
}) {
  return (
    <div className="email-preview" aria-label="Email preview">
      <div className="email-preview-meta">
        <p><span className="text-muted-foreground">To</span> {to || "recipient@example.com"}</p>
        <p><span className="text-muted-foreground">Subject</span> <strong>{subject || "(no subject)"}</strong></p>
      </div>
      <div className="email-preview-sheet">
        <img src={logoIcon} alt="Curator District" className="email-preview-logo" />
        {heading && <h4>{heading}</h4>}
        <div className="email-preview-body">{body || "Your message will appear here."}</div>
        {buttonLabel && buttonUrl && <span className="email-preview-button">{buttonLabel}</span>}
        <p className="email-preview-foot">Curator District · An unsubscribe link is added automatically.</p>
      </div>
    </div>
  );
}
