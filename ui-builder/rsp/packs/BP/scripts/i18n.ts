import {
    createI18n,
    createResourceBundle
} from "@bedrock-core/i18n";

import { translations } from "./generated/translations";

const bundle = createResourceBundle(
    "ashleyredstone_rsp",
    {
        en_US: {}
    },
    {
        defaultLocale: "en_US",
        extra: translations
    }
);

// Register the existing translation bundle at runtime.
const registerI18n = createI18n;

export const i18n = registerI18n(bundle);