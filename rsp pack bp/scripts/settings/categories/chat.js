import {registerSettingsCategory} from "../registry.js";
import {openTranslationSettings} from "./translation.js";

registerSettingsCategory({
    id: "chat",
    title: "rsp.settings.chat.title",
    settings: [
        {
            id: "translation",
            type: "action",
            title: "rsp.settings.translation.title",
            open: openTranslationSettings
        },
        {
            id: "deathMessages",
            type: "toggle",
            title: "rsp.settings.chat.death_messages.title",
            enabledTitle: "rsp.settings.chat.death_messages.enable",
            disabledTitle: "rsp.settings.chat.death_messages.disable",
            storage: "tag",
            tag: "hideDeathMessages",
            default: false
        },
        {
            id: "afkMessages",
            type: "toggle",
            title: "rsp.settings.chat.afk_messages.title",
            enabledTitle: "rsp.settings.chat.afk_messages.enable",
            disabledTitle: "rsp.settings.chat.afk_messages.disable",
            storage: "tag",
            tag: "hideAfkMessages",
            default: false
        }
    ]
});