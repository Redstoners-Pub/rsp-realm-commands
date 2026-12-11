import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const source = resolve(root, "../../translations/texts");
const output = resolve(
    root,
    "packs/BP/scripts/generated/translations.ts"
);

const translations = {};

for (const file of await readdir(source)) {
    if (!file.endsWith(".lang")) continue;

    const locale = file.slice(0, -5).replaceAll("-", "_");
    const content = await readFile(resolve(source, file), "utf8");

    const entries = {};

    for (const line of content.replace(/^\uFEFF/, "").split(/\r?\n/)) {
        if (!line.trim() || line.trimStart().startsWith("#")) {
            continue;
        }

        const separator = line.indexOf("=");

        if (separator === -1) continue;

        const key = line.slice(0, separator).trim();
        const value = line.slice(separator + 1).split("\t#")[0];

        if (value.trim() !== "") {
            entries[key] = value;
        }
    }

    translations[locale] = entries;

    console.log(
        `[i18n] ${locale}: ${Object.keys(entries).length} entries`
    );
}

await mkdir(dirname(output), { recursive: true });

await writeFile(
    output,
    "// Automatically generated. Do not edit.\n\n" +
    "export const translations: Record<string, Record<string, string>> = " +
    JSON.stringify(translations, null, 4) +
    ";\n",
    "utf8"
);

console.log("[i18n] Translation data generated.");
const guideOutput = resolve(root, "../../rsp pack bp/scripts/features/guide/generated_translations.js");
const guideTranslations = Object.fromEntries(Object.entries(translations).map(([locale, entries]) => [locale, Object.fromEntries(Object.entries(entries).filter(([key]) => key.startsWith("rsp.guide.")))]));
await mkdir(dirname(guideOutput), {recursive:true});
await writeFile(guideOutput, "// Generated from translations/texts. Do not edit.\nexport const translations = " + JSON.stringify(guideTranslations, null, 4) + ";\n", "utf8");
