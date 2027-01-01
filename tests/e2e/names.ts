// One name per test, so tests can run side by side. The Playwright config allows exactly these.
export const names = ["library", "unverified", "signout", "daily", "revoked", "shelf", "twice", "stranger", "menu", "dialog", "phone", "late", "lost", "moves", "longname", "waiting", "saver", "drag", "keys", "touch", "buttons", "streak", "fresh", "leaver", "wave", "ring", "quiet", "plain", "midway", "settle", "shape", "single", "fading", "telling", "counting", "shared", "unstyled", "timing", "blank", "sending", "failing", "expired", "refusal", "dismissing", "nocopy", "blockedstore", "pair", "switchfrom", "switchto", "between", "outclean", "outnojs", "outsends", "outstay", "outanyway", "outoffline", "stalefrom", "staleto", "cleanfrom", "cleanto", "outlate", "outswap", "memended", "memfrom", "memto", "targets", "keywords", "undoing", "markup", "dropped", "unsent", "backagain", "newnote", "ownsubject", "firstnote", "gonenote", "noteload", "phonenote", "offlineback", "importer", "nottext", "stopper", "canceller", "dropper", "elsewhere", "deleter", "cacheout"] as const;

export type Name = (typeof names)[number];

export const emailFor = (name: Name) => `${name}@example.test`;
