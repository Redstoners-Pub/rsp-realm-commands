import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";

const token = process.env.RSP_TOKEN;

if (!token || token.length < 32) {
    throw new Error(
        "Set RSP_TOKEN to a secret of at least 32 characters"
    );
}

const db = new DatabaseSync(
    process.env.RSP_DB ||
    fileURLToPath(new URL("./rsp.db", import.meta.url))
);

// ============================================================
// Database schema
// ============================================================

db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        claim_limit INTEGER NOT NULL DEFAULT 1
            CHECK(claim_limit >= 0)
    );

    CREATE TABLE IF NOT EXISTS plot_groups (
        id INTEGER PRIMARY KEY,
        owner_id INTEGER REFERENCES players(id),
        alias TEXT,
        home_x REAL,
        home_y REAL,
        home_z REAL
    );

    CREATE TABLE IF NOT EXISTS plot_cells (
        x INTEGER NOT NULL,
        z INTEGER NOT NULL,
        group_id INTEGER REFERENCES plot_groups(id),
        generated INTEGER NOT NULL DEFAULT 0
            CHECK(generated IN (0, 1)),
        PRIMARY KEY (x, z)
    );

    CREATE TABLE IF NOT EXISTS plot_members (
        group_id INTEGER REFERENCES plot_groups(id)
            ON DELETE CASCADE,
        player_id INTEGER REFERENCES players(id),
        role TEXT NOT NULL
            CHECK(role IN ('trusted', 'member', 'denied')),
        PRIMARY KEY (group_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS plot_wildcards (
        group_id INTEGER PRIMARY KEY
            REFERENCES plot_groups(id) ON DELETE CASCADE,
        role TEXT NOT NULL
            CHECK(role IN ('trusted', 'member', 'denied'))
    );

    CREATE TABLE IF NOT EXISTS plot_flags (
        group_id INTEGER REFERENCES plot_groups(id)
            ON DELETE CASCADE,
        flag TEXT NOT NULL,
        value TEXT NOT NULL CHECK(json_valid(value)),
        PRIMARY KEY (group_id, flag)
    );

    CREATE INDEX IF NOT EXISTS cells_group
        ON plot_cells(group_id);

    CREATE INDEX IF NOT EXISTS groups_owner
        ON plot_groups(owner_id);

    CREATE TABLE IF NOT EXISTS metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
`);

// ============================================================
// Database utilities
// ============================================================

const q = (sql, ...args) =>
    db.prepare(sql).all(...args);

const get = (sql, ...args) =>
    db.prepare(sql).get(...args);

const run = (sql, ...args) =>
    db.prepare(sql).run(...args);

function tx(fn) {
    db.exec("BEGIN IMMEDIATE");

    try {
        const result = fn();

        db.exec("COMMIT");

        return result;
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

function fail(message, status = 400) {
    throw Object.assign(new Error(message), { status });
}

// Rebuild only the parent table, preserving IDs and all child rows.
if (q("PRAGMA table_info(plot_groups)").find(c => c.name === "owner_id").notnull) {
    db.exec("PRAGMA foreign_keys=OFF");
    try {
        tx(() => {
            db.exec(`CREATE TABLE plot_groups_new (
                id INTEGER PRIMARY KEY, owner_id INTEGER REFERENCES players(id),
                alias TEXT, home_x REAL, home_y REAL, home_z REAL
            );
            INSERT INTO plot_groups_new SELECT id,owner_id,alias,home_x,home_y,home_z FROM plot_groups;
            DROP TABLE plot_groups;
            ALTER TABLE plot_groups_new RENAME TO plot_groups;
            CREATE INDEX groups_owner ON plot_groups(owner_id);`);
            if (q("PRAGMA foreign_key_check").length) throw new Error("Plot migration foreign key check failed");
        });
    } finally { db.exec("PRAGMA foreign_keys=ON"); }
}

// ============================================================
// Validation
// ============================================================

function name(value) {
    if (
        typeof value !== "string" ||
        !value.trim() ||
        value.length > 64 ||
        /[\x00-\x1f]/.test(value)
    ) {
        fail("Invalid username");
    }

    return value.trim();
}

function integer(value, min, max) {
    if (
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
    ) {
        fail("Invalid integer");
    }

    return value;
}

function coords(body) {
    return [
        integer(body.x, -140000, 140000),
        integer(body.z, -140000, 140000)
    ];
}

function player(value) {
    const result = get(
        "SELECT * FROM players WHERE username = ?",
        name(value)
    );

    if (!result) {
        fail("Unknown player", 404);
    }

    return result;
}

function cell(body) {
    const result = get(
        "SELECT * FROM plot_cells WHERE x = ? AND z = ?",
        ...coords(body)
    );

    if (!result || !result.generated) {
        fail("Plot not registered as generated", 409);
    }

    return result;
}

// ============================================================
// Plot snapshot
// ============================================================

function snapshot() {
    return {
        players: q("SELECT * FROM players"),

        groups: q("SELECT * FROM plot_groups"),

        cells: q("SELECT * FROM plot_cells"),

        members: q("SELECT * FROM plot_members"),

        wildcards: q("SELECT * FROM plot_wildcards"),

        flags: q("SELECT * FROM plot_flags").map(flag => ({
            ...flag,
            value: JSON.parse(flag.value)
        })),

        claimingEnabled: get(`
            SELECT value FROM metadata
            WHERE key = 'claiming'
        `)?.value === "true"
    };
}

// ============================================================
// API routes
// ============================================================

const routes = {
    "/plots/server": body => tx(() => {
        if (body.admin !== true) fail("Not plot owner",403);
        const plot = cell(body);
        let id = plot.group_id;
        if (id === null) {
            id = Number(run("INSERT INTO plot_groups(owner_id) VALUES (NULL)").lastInsertRowid);
            run("UPDATE plot_cells SET group_id=? WHERE x=? AND z=?",id,plot.x,plot.z);
        } else run("UPDATE plot_groups SET owner_id=NULL WHERE id=?",id);
        return {group_id:id};
    }),
    "/plots/flag": body => tx(() => {
        const plot = cell(body);
        const actor = player(body.actor);
        const group = get("SELECT * FROM plot_groups WHERE id = ?", plot.group_id);
        if (!group) fail("Unowned plot",409);
        // Admin assertion is supplied by the authenticated server, not a player.
        if (group.owner_id !== actor.id && body.admin !== true) fail("Not plot owner",403);
        const {flag,operation,value} = body;
        const list = ["use","break","place"].includes(flag);
        if (!list && !["explosion","item-drop","item-pickup"].includes(flag)) fail("Unknown flag");
        if (!["set","add","remove"].includes(operation)) fail("Invalid flag operation");
        if (operation === "remove" && value === undefined) {
            run("DELETE FROM plot_flags WHERE group_id = ? AND flag = ?",group.id,flag);
            return {flag};
        }
        if (list ? !Array.isArray(value) || value.length > 128 || !value.every(v => typeof v === "string" && v.length <= 128 && /^(#[a-z_]+|[a-z0-9_]+:[a-z0-9_]+)$/.test(v)) : typeof value !== "boolean" || operation !== "set") fail("Invalid flag value");
        let next = value;
        if (list) {
            const old = get("SELECT value FROM plot_flags WHERE group_id = ? AND flag = ?",group.id,flag);
            const previous = old ? JSON.parse(old.value) : [];
            next = [...new Set(operation === "add" ? [...previous,...value] : operation === "remove" ? previous.filter(v=>!value.includes(v)) : value)];
            if (next.length > 128) fail("Invalid flag value");
        }
        run("INSERT INTO plot_flags(group_id,flag,value) VALUES(?,?,?) ON CONFLICT(group_id,flag) DO UPDATE SET value=excluded.value",group.id,flag,JSON.stringify(next));
        return {flag,value:next};
    }),


    // ========================================================
    // Plot membership and wildcard permissions
    // ========================================================

    "/plots/member": body => tx(() => {
        const plot = cell(body);
        const actor = player(body.actor);

        const group = get(
            "SELECT * FROM plot_groups WHERE id = ?",
            plot.group_id
        );

        if (!group) {
            fail("Unowned plot", 409);
        }

        if (group.owner_id !== actor.id && !(group.owner_id === null && body.admin === true)) {
            fail("Not plot owner", 403);
        }

        if (
            !["trusted", "member", "denied", "remove"]
                .includes(body.role)
        ) {
            fail("Invalid role");
        }

        // Wildcard membership

        if (body.username === "*") {
            if (body.role === "remove") {
                run(`
                    DELETE FROM plot_wildcards
                    WHERE group_id = ?
                `, group.id);

                run(`
                    DELETE FROM plot_members
                    WHERE group_id = ?
                `, group.id);

            } else {
                run(`
                    INSERT INTO plot_wildcards(group_id, role)
                    VALUES (?, ?)
                    ON CONFLICT(group_id)
                    DO UPDATE SET role = excluded.role
                `, group.id, body.role);
            }

            return {
                group_id: group.id,
                role: body.role
            };
        }

        // Individual membership

        const target = player(body.username);

        if (target.id === group.owner_id) {
            fail("Cannot change owner membership", 409);
        }

        if (body.role === "remove") {
            run(`
                DELETE FROM plot_members
                WHERE group_id = ? AND player_id = ?
            `, group.id, target.id);

        } else {
            if (
                !["trusted", "member", "denied"]
                    .includes(body.role)
            ) {
                fail("Invalid role");
            }

            run(`
                INSERT INTO plot_members(
                    group_id,
                    player_id,
                    role
                )
                VALUES (?, ?, ?)
                ON CONFLICT(group_id, player_id)
                DO UPDATE SET role = excluded.role
            `, group.id, target.id, body.role);
        }

        return {
            group_id: group.id,
            player_id: target.id,
            role: body.role
        };
    }),

    // ========================================================
    // Player registration
    // ========================================================

    "/players/register": body => tx(() => {
        const username = name(body.username);

        run(`
            INSERT INTO players(username)
            VALUES (?)
            ON CONFLICT(username)
            DO UPDATE SET username = excluded.username
        `, username);

        return player(username);
    }),

    // ========================================================
    // Player claim limits
    // ========================================================

    "/players/limit": body => tx(() => {
        const target = player(body.username);

        run(`
            UPDATE players
            SET claim_limit = ?
            WHERE id = ?
        `,
            integer(body.limit, 0, 10000),
            target.id
        );

        return player(body.username);
    }),

    // ========================================================
    // Register existing generated plots
    // ========================================================

    "/plots/seed": body => tx(() => {
        const minX = integer(body.minX, -140000, 140000);
        const maxX = integer(body.maxX, minX, 140000);

        const minZ = integer(body.minZ, -140000, 140000);
        const maxZ = integer(body.maxZ, minZ, 140000);

        const count =
            (maxX - minX + 1) *
            (maxZ - minZ + 1);

        if (count > 10000) {
            fail("Seed too large");
        }

        let added = 0;

        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) {
                added += run(`
                    INSERT INTO plot_cells(x, z, generated)
                    VALUES (?, ?, 1)
                    ON CONFLICT(x, z)
                    DO UPDATE SET generated = 1
                    WHERE generated = 0
                `, x, z).changes;
            }
        }

        return {
            registered: added
        };
    }),

    // ========================================================
    // Register newly generated plots
    // ========================================================

    "/plots/generated": body => tx(() => {
        const [x, z] = coords(body);

        run(`
            INSERT INTO plot_cells(x, z, generated)
            VALUES (?, ?, 1)
            ON CONFLICT(x, z)
            DO UPDATE SET generated = 1
        `, x, z);

        return cell(body);
    }),

    // ========================================================
    // Public claiming toggle
    // ========================================================

    "/plots/claiming": body => tx(() => {
        if (typeof body.enabled !== "boolean") {
            fail("Expected boolean");
        }

        run(`
            INSERT INTO metadata(key, value)
            VALUES ('claiming', ?)
            ON CONFLICT(key)
            DO UPDATE SET value = excluded.value
        `, String(body.enabled));

        return {
            enabled: body.enabled
        };
    }),

    // ========================================================
    // Administrative unassignment
    // ========================================================

    "/plots/unassign": body => tx(() => {
        const plot = cell(body);

        if (plot.group_id === null) {
            fail("Unowned plot", 409);
        }

        run(`
            UPDATE plot_cells
            SET group_id = NULL
            WHERE group_id = ?
        `, plot.group_id);

        run(`
            DELETE FROM plot_groups
            WHERE id = ?
        `, plot.group_id);

        return {
            group_id: plot.group_id
        };
    }),

    // ========================================================
    // Administrative ownership transfer
    // ========================================================

    "/plots/transfer": body => tx(() => {
        const plot = cell(body);
        const target = player(body.username);

        if (plot.group_id === null) {
            fail("Unowned plot", 409);
        }

        run(`
            UPDATE plot_groups
            SET owner_id = ?
            WHERE id = ?
        `, target.id, plot.group_id);

        run(`
            DELETE FROM plot_members
            WHERE group_id = ? AND player_id = ?
        `, plot.group_id, target.id);

        return {
            group_id: plot.group_id,
            owner_id: target.id
        };
    }),

    // ========================================================
    // Automatic claiming
    // ========================================================

    "/plots/auto": body => tx(() => {
        const claimingEnabled = get(`
            SELECT value FROM metadata
            WHERE key = 'claiming'
        `)?.value === "true";

        if (!claimingEnabled) {
            fail("Public claiming disabled", 409);
        }

        const target = player(body.username);

        const owned = get(`
            SELECT count(*) AS n
            FROM plot_groups
            WHERE owner_id = ?
        `, target.id).n;

        if (owned >= target.claim_limit) {
            fail("Claim limit reached", 409);
        }

        const plot = get(`
            SELECT *
            FROM plot_cells
            WHERE generated = 1
                AND group_id IS NULL
            ORDER BY x*x + z*z + x + z, x, z
            LIMIT 1
        `);

        if (!plot) {
            fail("No available plots", 409);
        }

        const groupId = Number(run(`
            INSERT INTO plot_groups(owner_id)
            VALUES (?)
        `, target.id).lastInsertRowid);

        run(`
            UPDATE plot_cells
            SET group_id = ?
            WHERE x = ? AND z = ?
        `, groupId, plot.x, plot.z);

        return {
            group_id: groupId,
            x: plot.x,
            z: plot.z,
            owner_id: target.id
        };
    }),

    // ========================================================
    // Administrative assignment and regular claiming
    // ========================================================

    "/plots/assign": body => assign(body, true),

    "/plots/claim": body => assign(body, false)
};

// ============================================================
// Plot ownership
// ============================================================

function assign(body, admin) {
    return tx(() => {
        const claimingEnabled = get(`
            SELECT value FROM metadata
            WHERE key = 'claiming'
        `)?.value === "true";

        if (!admin && !claimingEnabled) {
            fail("Public claiming disabled", 409);
        }

        const target = player(body.username);
        const plot = cell(body);

        if (plot.group_id !== null) {
            fail("Already owned", 409);
        }

        if (!admin) {
            const owned = get(`
                SELECT count(*) AS n
                FROM plot_groups
                WHERE owner_id = ?
            `, target.id).n;

            if (owned >= target.claim_limit) {
                fail("Claim limit reached", 409);
            }
        }

        const groupId = Number(run(`
            INSERT INTO plot_groups(owner_id)
            VALUES (?)
        `, target.id).lastInsertRowid);

        run(`
            UPDATE plot_cells
            SET group_id = ?
            WHERE x = ? AND z = ?
        `, groupId, plot.x, plot.z);

        return {
            group_id: groupId,
            x: plot.x,
            z: plot.z,
            owner_id: target.id
        };
    });
}

// ============================================================
// HTTP authentication
// ============================================================

function authorised(request) {
    const received = Buffer.from(
        request.headers.authorization || ""
    );

    const expected = Buffer.from(
        `Bearer ${token}`
    );

    return (
        received.length === expected.length &&
        timingSafeEqual(received, expected)
    );
}

// ============================================================
// HTTP request body
// ============================================================

async function body(request) {
    let size = 0;
    const chunks = [];

    for await (const chunk of request) {
        size += chunk.length;

        if (size > 16384) {
            fail("Body too large", 413);
        }

        chunks.push(chunk);
    }

    try {
        const parsed = JSON.parse(
            Buffer.concat(chunks).toString("utf8")
        );

        if (
            !parsed ||
            typeof parsed !== "object" ||
            Array.isArray(parsed)
        ) {
            fail("Expected object");
        }

        return parsed;

    } catch {
        fail("Invalid JSON");
    }
}

// ============================================================
// HTTP server
// ============================================================

const server = http.createServer(async (request, response) => {
    let status = 200;
    let result;

    try {
        if (!authorised(request)) {
            fail("Unauthorised", 401);
        }

        const path = new URL(
            request.url,
            "http://localhost"
        ).pathname;

        if (
            request.method === "GET" &&
            path === "/health"
        ) {
            result = {
                status: "online"
            };

        } else if (
            request.method === "GET" &&
            path === "/plots/snapshot"
        ) {
            result = snapshot();

        } else if (
            request.method === "POST" &&
            Object.hasOwn(routes, path)
        ) {
            result = routes[path](
                await body(request)
            );

        } else {
            fail("Not found", 404);
        }

    } catch (error) {
        status = error.status || 500;

        result = {
            error: error.status
                ? error.message
                : "Internal error"
        };

        if (!error.status) {
            console.error(error);
        }
    }

    response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8"
    });

    response.end(JSON.stringify(result));
});

// ============================================================
// Startup
// ============================================================

server.listen(3001, "127.0.0.1", () => {
    console.log(
        "RSP backend listening on 127.0.0.1:3001"
    );
});

// ============================================================
// Graceful shutdown
// ============================================================

for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
        server.close(() => {
            db.close();
            process.exit(0);
        });
    });
}
