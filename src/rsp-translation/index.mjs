import http from "node:http";
import translate from "google-translate-api-x";

const HOST = "127.0.0.1";
const PORT = 3002;

const MAX_CACHE_ENTRIES = 10000;
const CACHE_TTL = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT = 5000;
const MAX_MESSAGE_LENGTH = 512;
const MAX_TARGET_LANGUAGES = 32;

const cache = new Map();
const pending = new Map();

function normaliseLanguage(language) {
    return language.trim().replaceAll("_", "-").toLowerCase();
}

function getCached(key) {
    const entry = cache.get(key);

    if (!entry) return undefined;

    if (Date.now() >= entry.expires) {
        cache.delete(key);
        return undefined;
    }

    // Move recently accessed entries to the end.
    cache.delete(key);
    cache.set(key, entry);

    return entry.value;
}

function setCached(key, value) {
    cache.delete(key);

    cache.set(key, {
        value,
        expires: Date.now() + CACHE_TTL
    });

    while (cache.size > MAX_CACHE_ENTRIES) {
        cache.delete(cache.keys().next().value);
    }
}

async function withTimeout(promise, timeout) {
    let timer;

    try {
        return await Promise.race([
            promise,
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    reject(new Error("Translation timed out"));
                }, timeout);
            })
        ]);
    } finally {
        clearTimeout(timer);
    }
}

async function translateMessage(message, target) {
    const key = JSON.stringify([message, target]);

    const cached = getCached(key);

    if (cached !== undefined) {
        return cached;
    }

    if (pending.has(key)) {
        return pending.get(key);
    }

    const request = (async () => {
        const result = await withTimeout(
            translate(message, {
                from: "auto",
                to: target
            }),
            REQUEST_TIMEOUT
        );

        const translation = {
            text: result.text,
            source: result.from.language.iso
        };

        setCached(key, translation);

        return translation;
    })();

    pending.set(key, request);

    try {
        return await request;
    } finally {
        pending.delete(key);
    }
}

async function handleTranslation(body) {
    const { message, targets } = body;

    if (
        typeof message !== "string" ||
        !message.trim() ||
        message.length > MAX_MESSAGE_LENGTH
    ) {
        throw new Error("Invalid message");
    }

    if (
        !Array.isArray(targets) ||
        targets.length > MAX_TARGET_LANGUAGES ||
        targets.some(target =>
            typeof target !== "string" ||
            !/^[a-z]{2,3}(?:[-_][a-z]{2,8})?$/i.test(target.trim())
        )
    ) {
        throw new Error("Invalid target languages");
    }

    const languages = [
        ...new Set(targets.map(normaliseLanguage))
    ];

    const translations = Object.create(null);
    const errors = Object.create(null);

    let source = null;

    await Promise.all(languages.map(async target => {
        try {
            const result = await translateMessage(
                message,
                target
            );

            source ??= result.source;
            translations[target] = result.text;

        } catch (error) {
            console.warn(
                `[Translation] ${target}: ${error.message}`
            );

            translations[target] = message;
            errors[target] = "translation_failed";
        }
    }));

    return {
        original: message,
        source,
        translations,
        errors
    };
}

function sendJson(response, status, data) {
    response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8"
    });

    response.end(JSON.stringify(data));
}

async function readBody(request) {
    const chunks = [];
    let size = 0;

    for await (const chunk of request) {
        size += chunk.length;

        if (size > 16384) {
            throw new Error("Request body too large");
        }

        chunks.push(chunk);
    }

    return JSON.parse(
        Buffer.concat(chunks).toString("utf8")
    );
}

const server = http.createServer(async (request, response) => {
    const url = new URL(
        request.url,
        `http://${HOST}:${PORT}`
    );

    if (request.method === "GET" && url.pathname === "/health") {
        return sendJson(response, 200, {
            status: "online",
            cacheEntries: cache.size,
            pendingRequests: pending.size
        });
    }

    if (request.method === "POST" && url.pathname === "/translate") {
        try {
            const body = await readBody(request);
            const result = await handleTranslation(body);

            return sendJson(response, 200, result);

        } catch (error) {
            return sendJson(response, 400, {
                error: error.message
            });
        }
    }

    sendJson(response, 404, {
        error: "Not found"
    });
});

server.listen(PORT, HOST, () => {
    console.log("[Translation] Bridge started");
    console.log(`[Translation] http://${HOST}:${PORT}`);
});

function shutdown() {
    console.log("[Translation] Shutting down");

    server.close(() => {
        process.exit(0);
    });

    setTimeout(() => process.exit(0), 5000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

