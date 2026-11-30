# Curator District — Seller UGC Video System
## PRD + Tech Stack

**Date:** Nov 30, 2026 · **Owner:** Jhansi (CD admin) · **Builder:** any Claude or developer
**Source spec:** `ugc-video-system-spec-nov30.md` (read that first — this document turns it into build requirements)
**One line:** A seller adds ONE product inside Curator District and gets UGC-style video ads back — one per *angle* (a different reason to buy) — reviews them, and posts only what they approve.

**Jargon, in plain words:** *UGC* = user-generated content, videos that look like a real customer filmed them on their phone. *PRD* = product requirements document, the "what to build" list. *MVP* = minimum viable product, the smallest version worth testing. *API* = a way for two software systems to talk to each other automatically.

---

# PART A — PRODUCT REQUIREMENTS (PRD)

## A1. Product summary + the problem it solves

**What it is:** a self-serve video maker inside Curator District. A seller gives it one product (link, photos, or a short description). The system suggests *angles* for that product, the seller picks the ones they like, and the system produces one finished 9:16 UGC-style video ad per picked angle — talking head + showcase shots of the seller's exact product + natural voice + captions. The seller reviews every video and posts only on their own tap.

**The problem, from CD's side:** Curator District's core problem is **seller sign-ups** — the mall has shoppers and products but not enough outside sellers and creators. A free tool that turns one product into four ready-to-post video ads is a concrete seller benefit CD can offer at sign-up and in outreach: "join, add a product, get video ads." It strengthens the existing seller offer (own shop page, $0 to open, free forever tier, self-serve AI post tool under Marketing > Social Posts) with the one thing sellers consistently struggle with.

**The problem, from the seller's side:** most small sellers and handmade owners cannot make video content. They have no camera confidence, no editor, no script, and no time. Video is what sells on Instagram and TikTok, so their products sit unseen. This tool removes every step between "I have a product" and "I have a video ad": no filming, no writing, no editing.

**Secondary effect:** every video a seller posts points back to their CD shop page, so seller videos also drive product sales and mall traffic — but the tool is justified by sign-ups first, sales second.

## A2. Users / personas

| Persona | Who they are | What they need from this |
|---|---|---|
| **Handmade owner (primary)** | Etsy-style makers CD recruits first (per Jhansi's Nov 29 priority: handmade owners first, then brands). Low tech confidence, no video skills, sells a handful of products | One product in → finished videos out, in plain steps, no filming, honest claims about their own products |
| **Brand seller** | Established brands in CD's recruitment pipeline, incl. China-based brands (email-first route). Has product photos and a catalogue | Fast video ads for many products, consistent quality, their real product photos used exactly |
| **High-ticket brand** | $500+ products (saunas, massage chairs, espresso machines, strollers) recruited under CD's high-ticket tier (lead 15% commission, floor 10%) | Premium-looking ads that justify a premium price; angles like upgrade/luxury and vs-the-alternative matter most here |
| **CD admin (Jhansi)** | Runs CD, approves spend, owns quality | See who used the tool, what was made, what it cost in credits; nothing posts in CD's name without her process; zero unapproved spend |
| **Buyer (indirect)** | Watches the finished video on Instagram/TikTok/CD | A video that looks real, shows the exact product, and makes one honest promise |

## A3. Goals and non-goals

**Goals**
- G1. Give CD a sign-up-worthy seller benefit: "add one product, get video ads" — usable in recruitment outreach.
- G2. Prove the format with a pilot: one real CD product → a full set of finished, QA-passed videos a seller would be proud to post.
- G3. Keep every video honest and on-brand: exact product, true claims, CD text style, seller approval before anything posts.
- G4. Cost nothing beyond tools already in hand (ElevenLabs credits with approval) until sellers demonstrably use it.

**Non-goals (explicitly out of scope)**
- N1. **Not a done-for-you service.** CD staff never make videos for sellers by hand as an ongoing offer. The tool makes them; the seller reviews and posts. (Standing CD rule, Nov 21: no done-for-you posts/Pins for any seller.)
- N2. **No paid ads.** This system makes organic content only. No ad spend, no boosting.
- N3. **No buying tools without Jhansi's explicit approval.** No paid UGC/avatar tool, subscription, or credit pack gets purchased under this PRD. Evaluation is allowed; purchase is a separate decision.
- N4. **No posting without the seller's approval**, and no posting under anyone else's name or account.
- N5. No promises to sellers about views, virality, or sales. The offer is the videos, not results.
- N6. No generating a product that doesn't exist: if the seller's photos are missing or unusable, the system stops and asks — it never invents a product image.

## A4. User stories

**Seller — core flow**
- S1. As a seller, I add one product (paste my listing link, or upload 2–5 photos, or type a short description) so the system knows what I'm selling.
- S2. As a seller, I see a set of angle cards — each one line, in plain words ("Saves you the salon trip") — suggested for *my* product type, so I can pick the reasons to buy that feel true.
- S3. As a seller, I can drop an angle, swap one, or describe my own angle in my own words, so the videos sound like my shop, not a template.
- S4. As a seller, I choose whose face is on camera: my own (from a photo or selfie clip I upload), or an AI creator I pick — so I never have to film myself.
- S5. As a seller, I receive one finished video per picked angle and can preview each one full-screen before deciding anything.
- S6. As a seller, I can approve a video, edit its caption, or ask for one re-make, so nothing goes out that I haven't seen and accepted.
- S7. As a seller, I post the approved video myself, from the tool to my own account / CD shop page, so I stay in control of my channels. Exactly one version of a post is ever live.

**Admin (Jhansi)**
- A-1. As admin, I can see a simple usage list: which sellers ran the tool, which products, how many videos were made, approved, and posted — so I know if the benefit is actually being used.
- A-2. As admin, I can see ElevenLabs credit use per batch before it runs, and approve or stop it — so voice generation never spends silently.
- A-3. As admin, I can pull any video that fails QA or makes a false claim, so CD's name is never attached to a bad video.

**Buyer (indirect)**
- B-1. As a viewer, I see the exact product the seller sells — same colour, shape and details — in a real-looking setting, so I can trust what I'd be buying.

## A5. Feature list by phase

Priority key: **P0** = must have for that phase · **P1** = should have · **P2** = later.

### Phase 1 — Manual pilot (Muse runs the pipeline by hand; proves the format)
| # | Feature | Priority |
|---|---|---|
| F1.1 | Product intake by hand: link/photos/description → a structured product brief (name, appearance, benefits, buyer, price band) | P0 |
| F1.2 | Angle engine as a prompt: suggests ranked angle cards from the 16-angle library, fitted to product type | P0 |
| F1.3 | Script writer: one 30–45s script per picked angle in the fixed structure (hook → talking-head lines → showcase beats → CTA) | P0 |
| F1.4 | Voice generation via ElevenLabs (stock natural voice or Jhansi-approved clone use), natural speed | P0 |
| F1.5 | Showcase clips: image-to-video from the product's real photos, real-location settings, phone-shot look | P0 |
| F1.6 | Talking head, limited: image-to-video from a real photo under the face rules (wide/medium only), or voiceover-over-showcase format where a talking head isn't reliable | P0 |
| F1.7 | Assembly: existing reel pipeline — CD captions/text style, end card, per-beat voice timing, 9:16 MP4 + cover frame | P0 |
| F1.8 | Human QA pass against the spec checklist before anything is shown to a seller | P0 |
| F1.9 | Seller-facing demo pack: the finished videos + a one-page "this is what the tool makes for you" sheet, for use in recruitment | P1 |
| F1.10 | Pilot log: product, angles picked, credits used, QA results — one simple file per pilot run | P1 |

### Phase 2 — Semi-automated workflow (seller submits a form; Claude runs a saved workflow)
| # | Feature | Priority |
|---|---|---|
| F2.1 | Seller intake form: product link/photos/description + face choice + consent checkboxes (face/voice use) | P0 |
| F2.2 | Saved, versioned prompt templates for the angle engine and script writer (same output every time, editable in one place) | P0 |
| F2.3 | Batch job runner: one submission → all picked angles processed in sequence, status tracked per video | P0 |
| F2.4 | Automated pre-QA: frame sampling, audio-presence and duration checks flag bad renders before the human QA pass | P1 |
| F2.5 | Review link per seller: preview all videos, approve / edit caption / request one re-make, recorded against each video | P0 |
| F2.6 | Admin usage view: sellers, products, videos made/approved/posted, credit use per batch | P1 |
| F2.7 | Talking-head upgrade evaluation: test dedicated UGC/avatar tools against the current image-to-video output on the same script; report quality + cost to Jhansi (purchase still needs her approval) | P1 |
| F2.8 | Seller asset storage: per-seller folders for uploads, clips and finished videos, so re-makes don't start from zero | P1 |

### Phase 3 — In-platform one-click (inside CD, beside Marketing > Social Posts)
| # | Feature | Priority |
|---|---|---|
| F3.1 | "Make video ads" entry point inside the seller's CD admin, next to the existing AI post tool | P0 |
| F3.2 | In-platform upload: product link auto-fills from the seller's own CD listing; photo upload with consent flow | P0 |
| F3.3 | Angle picker UI: cards with pick/drop/swap/custom, defaults pre-selected | P0 |
| F3.4 | Render queue: jobs processed in the background; seller notified when videos are ready | P0 |
| F3.5 | In-platform review: preview, approve, caption edit, one re-make per video, post/share out | P0 |
| F3.6 | Usage + cost dashboard for admin, incl. per-seller limits if volume grows | P1 |
| F3.7 | Reliable lip-synced talking head integrated (whichever tool won the Phase 2 evaluation, if approved and paid for) | P1 |

## A6. Functional requirements (numbered, testable)

**Input**
- FR-1. The system accepts exactly three input types: a product link, 2–5 uploaded photos, or a text description (name, price band, who it's for, 2–3 benefits). Test: submitting any one of the three produces a product brief.
- FR-2. The system extracts a product brief with these fields: name, exact appearance (colour, shape, size cues), benefits, target buyer, price band. Test: every field is present or explicitly marked "not provided."
- FR-3. If photos are missing, unusable, or don't match the description, the system stops and asks. It never generates a substitute product image. Test: a submission with no usable photo produces a request for photos, not a video.

**Angle engine**
- FR-4. The angle library contains exactly the 16 defined angles: Brook's core 4 (Mine not shared; Ready when I am; Unwind / feel better; Share it with someone) + emotional, benefits-led, stress relief, time saver, money saver, problem→solution, before/after, gift, beginner friendly, upgrade/luxury, health & wellness, vs the alternative.
- FR-5. For each product, the engine suggests a ranked subset fitted to the product type, defaulting to the top 4–6. An angle is suggested only if the product honestly supports it (e.g. health & wellness only where the product genuinely supports a health claim). Test: a baby product is never offered "upgrade/luxury"; a sauna is offered stress relief and health & wellness.
- FR-6. Each suggested angle is shown as a one-line plain-words card before any video work starts. The seller can drop, swap, or add a custom angle in their own words. Test: no video job exists for an angle the seller didn't confirm.
- FR-7. No angle, script or video may contain a claim, discount, price, or result the product doesn't actually have. Test: QA rejects any output naming a benefit absent from the product brief.

**Scripts**
- FR-8. Each picked angle gets one script of 30–45 seconds at natural speaking speed, in the fixed structure: hook (0–2s) → 2–3 talking-head lines → intercut showcase beats → one soft CTA (last ~3s). Test: every script parses into those four parts.
- FR-9. Script word count is sized to the time window *before* voice generation, so the voice is never sped up to fit. Test: generated audio duration falls inside 30–45s without speed adjustment.
- FR-10. Scripts are written for the ear: short spoken sentences, no hype words, no fake urgency in the CTA.

**Talking head**
- FR-11. The seller chooses one of: (a) their own face, animated only from a photo/selfie clip they uploaded; (b) an AI creator avatar from a small approved set, clearly an AI creator. Test: no video is generated from any face material outside those two sources.
- FR-12. Animated faces appear in wide/medium framing only. Close-ups are always the product or hands. Test: sampled frames show no face close-up.
- FR-13. For Jhansi's own personas (Janvi, Nyra, Ratna), generation is image-to-video from canonical photos only; text-to-video is forbidden in all phases and tools.

**Voice**
- FR-14. Voice is a natural American voice at natural speed, clean (no music bed by default; for seller-posted videos music is the seller's choice, default none).
- FR-15. Voice source is one of: seller's own recording, seller's voice clone (only with recorded consent), or a stock natural AI voice. Jhansi's clone "jhansi11labs" is for Jhansi's own brand content, not a default seller voice.
- FR-16. Every batch of voice generation reports its ElevenLabs credit use, and generation runs only under the standing credit-approval rule (see A7).

**Showcase**
- FR-17. Showcase shots are built by image-to-video from the seller's real product photos. The product in every shot is the exact product — same colour, shape, details, true scale — readable at a glance. Test: a side-by-side of source photo and sampled frames shows no product change.
- FR-18. Settings are real photographed/filmed locations or real stock, with a phone-shot UGC look (natural uneven light, real textures). No AI-invented rooms, no studio/CGI-smooth look.

**Captions & text**
- FR-19. Output is 9:16 native. On-screen text sits in the safe zone (nothing in the top ~12% or bottom ~15%; headline starts ~18–20% down).
- FR-20. CD text style: solid bold white + exactly one solid bold yellow cursive accent word per frame, small transparent black patch behind text for readability, and **no colons, periods or dashes on screen**.
- FR-21. Every video carries captions (most UGC is watched on mute).

**Assembly**
- FR-22. Assembly order per video: hook frame → talking head → showcase beats intercut → CTA → end card.
- FR-23. Voice timing rule: each spoken line starts ~0.5 seconds *after* its picture appears — voice waits for the picture, never leads it. Test: per-beat check on the finished file.
- FR-24. Deliverables per angle: one 9:16 MP4 (30–45s) + one cover frame. A standard run delivers one MP4 per picked angle (default batch 4–6).

**QA**
- FR-25. No video reaches the seller until it passes the spec's QA checklist: face stability (no drift/morphing/ghosting), exact product, sync, audio present in every beat and checked **by ear** (incl. correct pronunciation of names), CD text style + safe zone, claims true, and not a duplicate of a video already posted by that seller for that product/angle.
- FR-26. A video that fails any checklist line is rebuilt, not shown. QA results are recorded per video.

**Review & post**
- FR-27. The seller can preview every video and, per video: approve, edit the caption, or request **one** re-make. Test: a second re-make request is not accepted by the flow (it becomes a new run).
- FR-28. Posting happens only on the seller's own tap, to their own accounts / CD shop page. The system never posts automatically and never posts as the seller or as CD without that tap.
- FR-29. Exactly one version of a post is live at a time; if a fixed version replaces an old one, the old one is archived in the same step.

**Admin**
- FR-30. Admin can view, per seller: products submitted, angles picked, videos made / approved / posted, and credit use. (Phase 2+ as a view; Phase 1 as the pilot log.)

## A7. Business rules & constraints (locked — do not redesign around these)

1. **Self-serve, never done-for-you.** The tool makes videos; sellers review and post. CD staff do not hand-make seller videos as an offer. Outreach copy must never promise done-for-you posts or videos.
2. **Zero-spend rule.** No purchase — tool, subscription, credit pack, ad — without Jhansi's explicit approval for that specific purchase. Free tiers and tools already in hand only.
3. **ElevenLabs credits need approval.** Voice generation uses credits; each batch's credit use is estimated/reported and runs under Jhansi's OK. Background runs cannot reach the ElevenLabs website flow — voice generation happens in live sessions or an approved API setup, never silently.
4. **Honest claims only.** Angles, scripts and captions may only use benefits the product actually has. No invented prices, discounts, results, or urgency. No exact Amazon price in social content (price-grouping language like "under $25" is fine; the CD website itself may show prices).
5. **Real material only.** Product shots come from the seller's real photos; faces come from the seller's own uploads or a clearly-AI creator; Jhansi's personas come from canonical photos only (image-to-video, never text-to-video). Real locations, never AI-made rooms.
6. **Face framing rule.** Animated faces in wide/medium shots only; close-ups go to the product and hands (this is what prevents face drift).
7. **Clean voice, natural speed.** Never speed audio to fit a window — size the script to the window. A silent video is a failed build, never a deliverable.
8. **CD text style** on every frame (FR-19 to FR-21), including the no-colons/periods/dashes rule.
9. **Seller approval before posting**, always (FR-28), and **exactly one version live at a time** (FR-29).
10. **Outreach honesty.** The tool is pitched to sellers as part of CD's existing offer only (own shop page, $0 to open, free forever tier, flat 5% brand commission / high-ticket tier terms as already set). Outreach never mentions Amazon. Handmade sellers' 100%-for-6-months term is handmade-only and is not part of this tool's pitch.
11. **Consent is recorded** before any seller's face or voice is cloned or animated (Phase 2+ form checkbox + stored record; Phase 1 pilot uses Jhansi's own/CD products only).

## A8. Success metrics (honest — no vanity promises)

**Phase 1 pilot — the bar:**
- 1 real CD product run end-to-end → a full set of finished videos (one per picked angle, default 4–6), every one QA-passed.
- A seller-facing demo pack exists and has been shown in at least one real recruitment conversation.
- Credit cost of the pilot is known and reported (credits per video), so Phase 2 pricing of effort is real, not guessed.
- Jhansi's verdict on quality: would she let a seller post these under CD's name? If not, the pilot iterates before Phase 2.

**Phase 2 — usage, not applause:**
- Number of sellers who submit a product (target set after pilot; count real submissions, not form views).
- % of generated videos sellers approve without a re-make; % actually posted by the seller.
- Average turnaround from submission to review-ready videos.
- Credit cost per posted video.

**Phase 3 / ongoing — business effect, stated carefully:**
- Seller sign-ups where the video tool was part of the pitch (tracked by asking/tagging at sign-up — attribution will be rough, say so).
- Videos posted → clicks to CD shop pages → orders, where the platform reports them. Report the chain as measured; never promise sellers a sales number.
- Explicitly **not** metrics: raw views, follower counts, or "reach" with no click behind them.

## A9. Risks & open questions

**Risks**
- R1. **Talking-head lip-sync quality is the biggest risk.** Current image-to-video talking heads are limited and drift-prone. If the face looks fake, the whole "natural UGC" promise breaks and sellers won't post. Mitigation: Phase 1 allows the voiceover-over-showcase format (no on-camera speaking) as the fallback; Phase 2 formally evaluates dedicated tools before any money moves.
- R2. **Product accuracy.** Image-to-video can subtly change a product's colour/details. A wrong-looking product in a seller's ad damages trust in CD. Mitigation: FR-17 + side-by-side QA; rebuild on any change.
- R3. **Credit burn.** Voice + video generation per angle × 4–6 angles × many sellers adds up. Mitigation: per-batch credit reporting (A7.3), pilot cost baseline (A8), per-seller limits in Phase 3 (F3.6).
- R4. **Consent and likeness.** Animating a seller's face/voice without clear consent is a legal and trust problem. Mitigation: A7.11 — no clone/animation without a stored consent record; AI avatars must be clearly AI.
- R5. **Seller expectations.** "AI video tool" can be heard as "videos that will sell for me." Mitigation: N5 — the pitch promises videos, never results.

**Open questions (need answers before the phase noted)**
- Q1. **CD platform dev capacity is unknown.** Who builds Phase 3 inside CD, on what stack, on what timeline? (Blocks Phase 3 planning only; Phases 1–2 don't depend on it.)
- Q2. Which dedicated UGC/avatar tool, if any, wins the Phase 2 evaluation — and will Jhansi approve its cost? (Blocks F3.7.)
- Q3. Seller upload consent wording: who writes/approves the face-and-voice consent text sellers agree to? (Blocks Phase 2 form.)
- Q4. Where do seller assets live long-term, and who can delete them on request? (Phase 2 storage decision, Part B6.)
- Q5. Does the pilot product come from CD's own catalogue or a friendly first seller? (Phase 1, Jhansi's pick.)

---

# PART B — TECH STACK

Zero-spend first: every layer starts with what's already in hand. Paid paths are named as *options with an approval gate*, never as assumed purchases. Costs are not quoted where they aren't verified — several tools' pricing changes often, and no tool below is "connected" unless it says so.

## B1. Angle + script engine — LLM (Claude)
- **Choice:** Claude, driven by **versioned prompt templates** (saved text files with a version number, e.g. `angle-engine-v1.md`, `script-writer-v1.md`), not ad-hoc chat prompts.
- **Why:** Claude already does this work well in the pilot (it's a prompt, not new software — spec §3). Templates make output consistent, testable against FR-5/FR-8, and fixable in one place when an angle comes out wrong.
- **How it runs:** Phase 1 = Claude in chat, by hand. Phase 2 = the same templates run through a saved workflow from the intake form. Phase 3 = the CD backend calls the Claude API with the same templates.
- **Paid path:** API usage is pay-per-use if Phase 3 goes that way — flagged for Jhansi's approval at that time; Phases 1–2 run on the existing Muse setup.

## B2. Voice — ElevenLabs
- **Choice:** ElevenLabs (already connected for Jhansi's account; her professional clone "jhansi11labs" exists; stock natural American voices available for sellers).
- **Why:** It's the voice tool already in hand and already quality-approved by Jhansi at natural speed. Clean voice, no music bed by default (A7.7).
- **How it runs:** Phase 1 = ElevenLabs website in a live session with Jhansi present (background runs can't reach it — known constraint). Phase 2/3 = ElevenLabs API, so generation can run inside the workflow; API setup and per-batch credit reporting (FR-16) are part of that phase's work.
- **Paid path:** ElevenLabs is already a paid plan Jhansi keeps (Creator tier). Credit use still needs her OK per batch (A7.3). Seller voice clones only with recorded consent (A7.11).

## B3. Talking head / avatar generation — the honest gap
- **Phase 1 choice:** the image-to-video generation Muse already uses for CD/NyraHome reels, animating a real photo under the face rules (FR-11 to FR-13). Known limit: limited, drift-prone talking heads — acceptable for a pilot, with the **voiceover-over-showcase format as the standing fallback** (talking-head lines delivered as voiceover over product shots; no fake speaking face).
- **Phase 2 task (F2.7):** formally evaluate the **dedicated UGC/avatar tool category** (tools built specifically for lip-synced AI presenter/UGC videos) against the Phase 1 output, on the *same script and same product*: score face stability, lip-sync, naturalness, turnaround, and cost per video. Report to Jhansi.
- **Rules for this layer:** no specific tool is claimed as connected (none is), no prices are quoted here (unverified), and **any purchase needs Jhansi's explicit approval** (A7.2). If nothing passes or nothing is approved, the system ships with the fallback format — the product does not depend on this layer succeeding.

## B4. Product showcase video — image-to-video from real photos
- **Choice:** the same image-to-video generation used today for CD/NyraHome reels, fed with the seller's real product photos.
- **Why:** it already produces the phone-shot UGC look Jhansi requires (natural light, real textures), and starting from real photos is what keeps the product exact (FR-17).
- **Settings:** real photographed locations / real stock footage for rooms and settings — never AI-generated rooms (FR-18).
- **Paid path:** none assumed; if generation volume outgrows current access in Phase 3, that's a separate approval conversation.

## B5. Video assembly / rendering — FFmpeg pipeline
- **Choice:** **FFmpeg** (the free, standard video-processing tool) driven by small scripts — the same approach as the existing reel build pipeline (overlays, end cards, per-beat timing).
- **What it does per video:** stitches talking-head + showcase clips in FR-22 order; lays voice per beat with the **~0.5s voice-after-picture rule** (FR-23); burns in captions; applies CD text overlays (safe zone, one yellow cursive accent word, transparent black patch); appends the end card; exports 9:16 MP4 (1080×1920) at 30–45s + extracts the cover frame.
- **Why:** free, scriptable, identical output every run, and already proven in-house. No editing software licence needed at any phase.
- **Paid path:** none for assembly itself. Phase 3 may need server/render capacity if many sellers render at once — infrastructure cost, flagged then, not now.

## B6. Storage & delivery
- **Phase 1:** the existing workspace — per-run folders under `~/workspace/shopcuratordistrict/` holding the product brief, angle cards, scripts, audio, clips, finished MP4s and the pilot log (F1.10). Delivery to the seller = the demo pack / shared files.
- **Phase 2:** per-seller folders (uploads, clips, finished videos, consent record) in one organised storage root, so re-makes and repeat products reuse assets (F2.8). A cloud drive already in use (Google Drive is connected for Jhansi) is the zero-spend candidate; the seller-facing review link (F2.5) points at these.
- **Phase 3:** storage moves inside/near the CD platform (seller's own media library in their admin). Exact choice depends on Q1/Q4 — flag, don't guess.
- **Rule at every phase:** a seller's uploaded face/voice material is stored only for their videos, never reused for another seller, and deletable on request (Q4).

## B7. Seller-facing surface
- **Phase 1:** no surface — Muse runs the pipeline; the "interface" is the demo pack Jhansi shows sellers.
- **Phase 2:** a simple intake form (product link/photos/description, face choice, consent checkboxes — F2.1) + a review link per seller (F2.5). A form tool already available (e.g. a Google Form, since Google is connected) is the zero-spend option; submissions trigger the saved workflow (B1/B2).
- **Phase 3:** inside the CD seller admin, **beside Marketing > Social Posts**, where sellers already go for the AI post tool (F3.1).
- **Honest unknown:** **CD's platform stack is not known to us** (what it's built on, who maintains it, what can be added). So Phase 3 integration is framed as options, in order of increasing platform work: (a) **link/embed** — the tool lives outside CD, sellers click through from the admin; (b) **API integration** — CD calls the pipeline (Claude API + ElevenLabs API + FFmpeg render service) and shows results natively; (c) **fully native build** — everything inside CD's codebase. Choosing between them is blocked on Q1 and is a developer conversation, not a decision this document can make.

## B8. QA automation
- **Automated pre-QA (Phase 2, F2.4)** — cheap checks a script can do before a human looks:
  - *Frame sampling:* pull frames across the whole video (start/middle/end of every beat) for the human checklist and for face/product comparison against the source photo.
  - *Audio presence:* verify an audio track exists and has sound in every beat (a silent video is a failed build — A7.7), and total duration is inside 30–45s.
  - *Sync spot-check:* confirm each beat's audio starts after its visual cut (FR-23), flagged for the human ear-check.
  - *Text check:* confirm captions are present and overlays sit inside the safe zone.
- **Human QA stays mandatory.** The spec's checklist (FR-25) — face drift, exact product, pronunciation **by ear**, honest claims, duplicate check — is judgement, not automation. Automation's job is to stop obviously broken renders from wasting the human pass.
- **Phase 1:** all QA is the human pass, using the existing video QA discipline Muse already applies to CD reels.

## B9. Data model (simple — start this small)

| Table | Key fields | Notes |
|---|---|---|
| **sellers** | id, name, shop, type (handmade / brand / high-ticket), contact | One row per seller using the tool |
| **products** | id, seller_id, name, source (link/photos/description), appearance, benefits, buyer, price_band, photo files | The product brief from FR-2 |
| **angles** | id, product_id, angle_type (one of the 16), card_text, status (suggested / picked / dropped / custom), custom_text | One row per suggested angle per product |
| **scripts** | id, angle_id, hook, lines, beats, cta, word_count, version | One script per picked angle |
| **jobs** | id, product_id, phase/run type, status, credits_used, created_at | One row per run (a run = one product, all its picked angles) |
| **videos** | id, angle_id, script_id, file, cover_frame, duration, qa_status, qa_notes | One finished (or failed) video per angle |
| **approvals** | id, video_id, seller_action (approved / caption edit / re-make), caption_final, posted (yes/no), posted_at | The seller's decision record per video (FR-27/FR-28) |
| **consents** | id, seller_id, face_consent, voice_consent, agreed_at | Required before any clone/animation of a seller (A7.11) |

Phase 1 keeps this as the pilot log file (F1.10) — same fields, no database. Phase 2 can keep it as structured files or a small database; Phase 3 implements it properly inside CD.

## B10. Build order / roadmap

| Phase | What gets built (stack pieces) | Rough effort — honest |
|---|---|---|
| **Phase 1 — Manual pilot** | Prompt templates v1 (B1) · ElevenLabs voice in live session (B2) · image-to-video showcase + limited talking head (B3/B4) · FFmpeg assembly as today (B5) · workspace folders + pilot log (B6/B9) · human QA (B8) · demo pack | **Days, not weeks.** Mostly Muse's time in live sessions + Jhansi's approvals. Only cost: ElevenLabs credits, with approval. Output: proof, a demo for recruitment, and a real cost-per-video number. |
| **Phase 2 — Semi-automated** | Intake form + consent flow (B7) · saved workflow running the templates end-to-end (B1) · ElevenLabs API hookup (B2) · automated pre-QA scripts (B8) · per-seller storage + review links (B6) · admin usage view (A4 A-1) · talking-head tool evaluation report (B3) | **A focused build project** — realistically a few weeks of part-time Claude/developer work, still zero tool spend unless Jhansi approves the evaluated avatar tool. Output: sellers can actually self-serve with light supervision. |
| **Phase 3 — In-platform** | CD admin integration (B7 — embed, API, or native, per Q1) · render queue (B5 at volume) · data model as real tables (B9) · usage/cost dashboard · integrated talking head if approved (B3) | **A developer project on the CD platform** — timeline cannot be honestly estimated until Q1 (platform stack + dev capacity) is answered. Do not start Phase 3 on the strength of Phase 1 alone; start it when Phase 2 shows sellers using the tool repeatedly. |

**Build order inside each phase:** input → angle engine → scripts → voice → showcase → talking head → assembly → QA → review. Each step is independently testable against its FR numbers before the next is wired in.

---

*End of PRD. Companion document: `ugc-video-system-spec-nov30.md` (the format spec — angle library, pipeline, QA checklist, worked sauna example).*
