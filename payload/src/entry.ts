// Barecord entry. Runs in Discord's Hermes runtime before Discord's bundle,
// injected by the loader. Fail-open: any error here must still boot Discord.
//
// TODO (first device test): prove __r hook + metro finder resolve on
// Discord 359.24 before wiring any kill hooks.
export {};
