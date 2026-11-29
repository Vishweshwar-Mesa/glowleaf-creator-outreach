export function sample() {
  return {
    Creators: [
      { creator_id: "C001", name: "Riya Kapoor", email: "riya.kapoor@example.com", niche: "Skincare", standard_fee: 10000, max_fee: 14000 },
      { creator_id: "C002", name: "Aman Shah", email: "aman.shah@example.com", niche: "Lifestyle", standard_fee: 8000, max_fee: 11000 },
    ],
    Invitations: [
      { invite_id: "INV-001", creator_id: "C001", campaign: "Glow Serum Launch", deliverables: "1 Reel and 2 Stories", post_deadline: "2026-12-15", manager_email: "manager@example.com" },
      { invite_id: "INV-002", creator_id: "C002", campaign: "Glow Serum Launch", deliverables: "1 Reel", post_deadline: "2026-12-15", manager_email: "manager@example.com" },
    ],
  };
}
