import { registerHooks } from "node:module";

// Lets Node run the game's TypeScript as-is: its imports omit the ".ts" extension, as the bundler allows.
const RELATIVE_WITHOUT_EXTENSION = /^\.{1,2}\/(?:[^/]+\/)*[^./]+$/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(RELATIVE_WITHOUT_EXTENSION.test(specifier) ? `${specifier}.ts` : specifier, context);
    return resolved.url.endsWith(".ts") ? { ...resolved, format: "module-typescript" } : resolved;
  },
});
