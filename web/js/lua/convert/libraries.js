// The modules other modules need, found in the list of SyatiManager. What a module asks for is the name of an
// interface, a kind of data or a folder; the list only has folders.
const HOME = {
  AreaObjMgr: "Syati_ObjectFactories", SceneObjHolder: "Syati_ObjectFactories", PostCreateFunc: "Syati_ObjectFactories", ModelChangableObj: "Syati_ObjectFactories",
  OnGameSceneStart: "Syati_CommonFunctionHooks", OnGameSceneUpdate: "Syati_CommonFunctionHooks", OnAnySceneDestroy: "Syati_CommonFunctionHooks", OnGameSystemFrameLoop: "Syati_CommonFunctionHooks",
  ClassExtensionsMajorMinor: "Syati_ClassExtensions", GlobalLayout: "Syati_GlobalLayouts", NewSaveChunk: "Syati_ExtGameData", StarPointerMode: "Syati_ExtStarPointer", StationedFileEntry: "ExtStationedFileTable",
  CoinBaseSpawning: "CoinBase", CannonShell_API: "SMG2_CannonShellBase", ThrowableProjectile_API: "ThrowingRockBase", StarPointerCommandStream_API: "SMG2_CommandStream", StarPieceColor: "SMG2_StarPieceColors", SuperFlagCustomFlags: "SuperFlag", DebugMenuPage: "TicoKit_DebugMenu", BranchFlow: "MessageSystemExtensions", EventFlow: "MessageSystemExtensions", ReplaceTag: "MessageSystemExtensions", TextColors: "ExtTextColors",
};
/** In that repository too, but not in the list. */
const ALSO = ["CameraTargetDemoActor", "ExtTextColors", "MessageSystemExtensions"];
export const withMore = (library) => [...library, ...ALSO.filter((f) => !library.some((x) => folderIn(x) === f)).map((f) => ({ Name: f, FolderName: f, Author: "Lord-G Inc.", Install: `lginc:${f}` }))];
const bare = (s) => String(s || "").toLowerCase().replace(/_api$/, "").replace(/^(syati|smg\d)[_-]/, "").replace(/[^a-z\d]/g, "");
export const folderIn = (x) => String(x.FolderName || x.Name || "").replace(/[^\w.-]+/g, "");
/** The name to show for what is missing: a kind of data says nothing to anybody, the module that wants it does. */
export const sayMissing = (n) => HOME[n] || n;
/** Where a module of the list is on GitHub. "lginc" are the folders of one repository. */
export const pageOf = (source) => String(source || "").replace(/^lginc:(.+)$/, "https://github.com/Lord-G-INC/Modular-PTD/tree/main/PTD/$1").replace(/^git(_folder|_recursive)?:/, "");
/** The entries of the list that have what is missing: { found: [entry], lost: [name] }. missing: what convertModules gives. */
export function librariesFor(missing, list) {
  const library = withMore(list), by = new Map(library.map((x) => [folderIn(x).toLowerCase(), x])), found = [], lost = [];
  for (const n of new Set(missing.map((x) => x.needs))) {
    const x = by.get(String(HOME[n] || n).toLowerCase()) || library.find((y) => bare(folderIn(y)) === bare(n)) || library.find((y) => bare(y.Name) === bare(n)); if (!x) lost.push(n); else if (!found.includes(x)) found.push(x);
  }
  return { found, lost };
}
