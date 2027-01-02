// The page's words for a claim's result. A rent never reads "differs": the listing states its own rent (BH-242).
const RENT = {
  wish: { differs: "above your rent limit", fits: "within your rent limit" },
  official: { differs: "above the official range", fits: "inside the official range", ask: "depends on the year built" },
};

export function resultWords(claim) {
  if (claim?.words) return claim.words;
  const result = claim?.result ?? "";
  if (claim?.kind !== "rent" || !claim.source) return result;
  return RENT[claim.source === "your wish" ? "wish" : "official"][result] ?? result;
}
