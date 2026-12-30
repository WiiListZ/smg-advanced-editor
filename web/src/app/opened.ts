const query = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
/** What this window was opened for. stage: one galaxy, and nothing else. */
export const opened = { stage: query.get("stage"), project: query.get("project"), game: query.get("game"), go: query.get("go"), launch: query.get("launch") };
