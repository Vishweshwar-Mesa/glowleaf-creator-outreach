# Glowleaf Creator Outreach: user guide

What the system does, page by page, and what every button does. For how it is built, see `docs/ARCHITECTURE.md`; for the rules, `docs/GUARDRAILS.md`.

## What happens to every invitation
1. **Invite.** The creator gets an email with their standard fee. Every email to that creator uses one subject, `[INV-001] <campaign> collaboration`, so the whole negotiation is one thread.
2. **Reply.** The AI only reads the reply and labels it (yes, no, fee ask, question, opt-out, out-of-brief). It never sees fees. Code then decides:
   - Clear **yes** → **Confirmed** at that fee.
   - A **fee within the approved max** → "We can do Rs X, please confirm". Confirmed only after a clear yes.
   - A **fee above the max** → one counter at the max, never higher. Still too high → polite no (**Declined**).
   - **Exclusivity or paid-ad usage** not mentioned in the deliverables → **Needs your decision** (Escalated). The creator gets a holding note; you get a separate `ESCALATION [INV-xxx]` email.
   - **Unclear** → asked once to clarify; still unclear → **Declined**.
   - **"Don't email me"** → **Declined** at once, and never emailed again in any campaign.
3. **No reply.** One reminder after 40 minutes; still nothing after 80 minutes → **No response**.
4. **Confirmation.** A confirmed creator gets the booking details: invite ID, campaign, deliverables, post-by date, agreed fee and next steps.
5. **Summary.** When every invitation in an upload is final (at the latest 105 minutes after it started), the manager gets one email, "Creator outreach summary", with one line per invitation: `INV-001 | CONFIRMED | 12000`. On the live copy a second email follows right after it, **"Creator outreach: negotiation details"**: for each invitation the creator, campaign, result and price against the standard fee and approved max, and the negotiation step by step with times, then totals.

Statuses: **Invited**, **Negotiating** (counter, proposal or clarification out), then one of **Confirmed**, **Declined**, **No response**, **Needs your decision**.

## Overview (`/`)
- **KPI tiles:** active campaigns, creators in the bank, deals confirmed (and how many are still in play), committed fees (and how much under the approved max), decisions waiting for you.
- **Running now:** one card per campaign still collecting replies or waiting for you. The bar shows every creator coloured by status; "% resolved" is the share with a final status. Click a card to open the campaign.
- **Needs your decision:** escalations across all campaigns. Click one to open it in its campaign.
- **Latest emails:** the last emails sent across all campaigns.
- **Locked:** campaigns where everything is final.
- **New campaign** button: see Campaigns.

## Campaigns (`/campaigns`)
- **Filter tabs:** All, Collecting replies, Needs your decision, Locked.
- **Table:** each campaign with its phase, status bar, confirmed count, committed fees (and budget), post-by date. Click a name to open it.
- **New campaign** (also on the Overview page) has two tabs. **Choose from creator bank:** name, product, deliverables, post-by date, manager email, optional budget; then tick creators from the bank (search and niche filter; opted-out creators can't be picked; up to 25 a day on the sandbox copy, 100 a day on the Gmail live copy). The footer shows the fee range (all at standard → all at max). **Send invitations** emails each creator at once and opens the campaign.
  - Put exclusivity or paid-ad usage in the deliverables if the campaign includes them; otherwise such asks come to you.
- **Upload roster** (a button here, and a tab inside New campaign): the Excel template (Creators + Invitations sheets); after a successful upload from New campaign, the new campaign opens. Each campaign name becomes, or joins, a campaign; every creator is added to the bank. An incomplete file sends nothing to creators and emails the manager what is wrong. Uploading the same file twice does nothing the second time.

## A campaign (`/campaigns/<id>`)
- **Header:** product, deliverables, post-by date, manager email, the ring (share resolved, by outcome), confirmed count and committed fees against the budget, and how long until the summary.
- **Add creators:** pick more creators from the bank; anyone already in the campaign is skipped.
- **Negotiation pipeline:** six lanes (Invited, Negotiating, Confirmed, Needs you, Declined, No response). Each lane scrolls on its own. A card shows the creator, invite ID, what is happening, and a fee bar (fee against the approved max; the tick is the standard fee). Cards glide to a new lane when a reply changes their status. **Board / Table** switches to a sortable list view.
- **Click a card** to open its panel:
  - The fees (standard, max, on the table, agreed) and the whole conversation, with how each reply was labelled and what was decided.
  - **Escalation:** the email the manager received. Reply to the creator yourself from your inbox.
  - **Simulate a creator reply** (sandbox mode only): type what a creator would write and see what the system does.
  - **Mark as wrong** (on a final invitation): choose the status it should have been. Corrections teach the AI labeler (similar replies get that label next time) and count toward the safety halt: above 20% corrections, automation stops until reviewed.
- **Manager summary:** the exact "Creator outreach summary" email (one line per invitation) once it has gone; until then, how many invitations are still open.
- **Latest emails in this campaign:** the last emails for this campaign.

## Creators (`/creators`)
- **Search** by name, email, handle, city or tag; **filter** by niche and platform.
- **Table:** platform and handle, niche and city, followers, standard fee → approved max, every campaign they are in (dot = status there; click to open), deals and average agreed fee. Opted-out creators are greyed out.
- **Tick creators → Start campaign** opens New campaign with them selected.
- **Add creator:** name, email, niche, city, platform, handle, followers, tags, standard fee, approved max, notes. The same email updates the existing creator.
- **Import:** a spreadsheet (.xlsx or .csv) from your influencer marketplace or your own list. Needs name, email, standard_fee, max_fee; other columns are optional. Bad rows are listed; good rows are kept.

## Cost & quality (`/cost`)
- **Feedback loop:** corrections in the last 30 days, corrected replies stored as examples, replies labelled with examples today, offline labels today, correction rate against the 20% halt.
- **Spend:** AI spend today and over the last 30 days (trend lines), calls, tokens, the burn meter (alert at ₹1,000 a day, AI stops at ₹10,000 a day), daily spend and the recent calls.

## Settings (`/settings`)
- **This workspace:** sandbox or live, and which email service.
- **Gmail connection** (live copy): who it's connected as, when, the last inbox check, the permissions. **Send me a test email** sends a real email to that inbox. **Reconnect** re-runs Google's permission screen (needed every 7 days for a Testing-mode Google app). **Disconnect** revokes the app's access.

## Live copy
No login. On **Settings → Connect Gmail**, the brand manager allows the app to send invitations from their Gmail and read creators' replies every minute (read-only; nothing in the mailbox is changed). Only the allowed Google account can be connected. Creator emails end with a one-line note: reply "stop" to never be emailed again.

## Sample data
Rows marked **SAMPLE** were seeded to show the product working. On Cost & quality, earlier days include sample AI-call history so the trends have a shape; today's spend, the alert and the kill switch only ever count real calls. Sample creators are fictional with `@example.com` addresses, which are never emailed, even in live mode. Real creators you add or import are never marked.

## Live email
In sandbox mode emails are stored and shown, not sent. Live mode sends through Resend and reads creators' email replies automatically; setup is in `docs/DEPLOYMENT.md` §7.
