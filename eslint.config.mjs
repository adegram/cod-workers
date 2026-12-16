import { createRequire } from "node:module";
import tseslint from "typescript-eslint";

// eslint-config-next is installed in the web apps.
const next = createRequire(new URL("./apps/portal/package.json", import.meta.url))(
  "eslint-config-next/core-web-vitals",
);

export default tseslint.config(
  { ignores: ["**/dist/**", "**/.next/**", "**/next-env.d.ts", "**/migrations/**"] },
  ...tseslint.configs.recommended,
  ...next.map((config) => ({
    ...config,
    files: ["apps/{portal,backoffice}/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"],
    settings: { ...config.settings, next: { rootDir: ["apps/portal", "apps/backoffice"] } },
  })),
);
