/**
 * API pública de tsdocgen para usarlo desde código o escribir plugins de otros lenguajes.
 *
 * @example
 * import { defineAnalyzer } from "tsdocgen";
 *
 * export default defineAnalyzer({
 *     name: "python",
 *     extensions: [".py"],
 *     analyze({ files }) {
 *         return { symbols: [...], models: [...] };
 *     },
 * });
 */
export { defineAnalyzer } from "./analyzers.js";
export type { AnalyzerContext, AnalyzerResult, LanguageAnalyzer } from "./analyzers.js";
export { loadConfig } from "./config.js";
export type { TsDocGenConfig } from "./config.js";
export { writeSite } from "./generator.js";
export { typescriptAnalyzer } from "./parser/index.js";
export { parseProject } from "./project.js";
export type * from "./types.js";
