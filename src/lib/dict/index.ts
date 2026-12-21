export { getKey, getLabels, getMeta, lookup } from "./api"
export type { DictError, HandshakeError, LegalChangedError, SignatureError } from "./errors"
export { handshake, type HandshakeOk } from "./handshake"
export {
  acceptedLegal,
  changedDocuments,
  legalChanged,
  legalHeader,
  pendingLegal,
  type LegalDocument,
} from "./legal"
export { refreshLabels } from "./labels"
export { boundLanguages, lookupWord, type BoundRoute, type LookupOutcome } from "./lookup"
export { rankRoutes, type LookupHints } from "./rank"
export { coversLanguage, creditSources, creditedSource, sourceLinks, type SourceLink } from "./sources"
export { normalizeServerUrl } from "./url"
export type { LookupEntry, LookupResult, LookupSegment, ServerLegal, ServerMeta, ServerSource } from "./types"
