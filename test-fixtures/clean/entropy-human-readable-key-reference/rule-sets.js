export async function downloadedRuleSet(mod) {
  if (!Array.isArray(mod.proOnlyRules)) {
    throw new Error("Downloaded bundle has no proOnlyRules export");
  }

  return {
    rules: mod.proOnlyRules,
    source: "downloaded with XPLOITSCAN_API_KEY",
  };
}
