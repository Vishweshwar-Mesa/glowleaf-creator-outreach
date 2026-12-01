import { json } from "@/lib/http";

/** Machine-readable index of the API (full reference: docs/API.md). */
export function GET() {
  return json({
    name: "Glowleaf Creator Outreach API",
    docs: "https://github.com/Vishweshwar-Mesa/glowleaf-creator-outreach/blob/main/docs/API.md",
    endpoints: {
      "POST /api/upload": "Roster: multipart .xlsx/.json file (any field name) or a JSON body {Creators:[...], Invitations:[...]}. 201 accepted, 422 incomplete file (manager told, nothing sent), 200 duplicate.",
      "POST /api/replies": "Creator reply: {invite_id | subject containing [INV-xxx], body | text | message, from?, message_id?}. Returns the new status and decision.",
      "GET /api/status": "Every invitation with its status and fees, plus system health.",
      "GET /api/summary": "Summary lines 'INV-001 | CONFIRMED | 12000' for the latest upload (?upload_id=, ?campaign_id=, ?format=text).",
      "GET /api/outbox": "Every email the system sent or stored (?invite_id=, ?to=, ?upload_id=).",
      "GET /api/campaigns": "Campaigns with progress. POST creates one from the creator bank.",
      "GET /api/campaigns/{id}": "One campaign with its invitations and latest emails.",
      "GET /api/creators": "The creator bank. POST adds one; POST /api/creators/import takes .xlsx/.csv.",
      "GET /api/invitations/{id}": "One invitation: emails, replies, audit trail.",
      "GET /api/overview": "Dashboard totals across campaigns.",
      "GET /api/cost": "AI spend and calls, last 30 days.",
    },
  });
}
