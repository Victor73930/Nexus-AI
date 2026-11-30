
import { getStore } from "@netlify/blobs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash
} from "node:crypto";

const STORE_NAME = "nexus-data";
const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000;
const MAX_MESSAGES = 500;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqualText(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));

  return left.length === right.length &&
    timingSafeEqual(left, right);
}

async function createSession(store, details) {
  const token = randomBytes(32).toString("hex");

  await store.setJSON("sessions/" + hashToken(token), {
    ...details,
    expiresAt: Date.now() + SESSION_DURATION
  });

  return token;
}

async function authenticate(req, store) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7)
    : "";

  if (!token || token.length > 200) return null;

  const key = "sessions/" + hashToken(token);
  const session = await store.get(key, { type: "json" });

  if (!session || session.expiresAt < Date.now()) {
    if (session) await store.delete(key);
    return null;
  }

  return { ...session, token, sessionKey: key };
}

async function readMessages(store, userId) {
  const messages = await store.get(
    "conversations/" + userId,
    { type: "json" }
  );

  return Array.isArray(messages) ? messages : [];
}

function validUserId(value) {
  return typeof value === "string" &&
    /^[a-f0-9]{32}$/.test(value);
}

export default async function handler(req) {
  if (req.method !== "POST") {
    return json({ error: "Méthode non autorisée." }, 405);
  }

  let data;

  try {
    data = await req.json();
  } catch {
    return json({ error: "Requête JSON invalide." }, 400);
  }

  try {
    const store = getStore(STORE_NAME);
    const action = String(data.action || "");

    // CRÉATION DE COMPTE
    if (action === "register") {
      const pseudo = String(data.pseudo || "").trim();
      const password = String(data.password || "");

      if (!/^[a-zA-Z0-9_-]{3,20}$/.test(pseudo)) {
        return json({
          error: "Le pseudo doit contenir 3 à 20 caractères (lettres, chiffres, _ ou -)."
        }, 400);
      }

      if (password.length < 8 || password.length > 128) {
        return json({
          error: "Le mot de passe doit contenir entre 8 et 128 caractères."
        }, 400);
      }

      const salt = randomBytes(16).toString("hex");
      const passwordHash = scryptSync(password, salt, 64).toString("hex");

      const user = {
        id: randomBytes(16).toString("hex"),
        pseudo,
        salt,
        passwordHash,
        createdAt: new Date().toISOString()
      };

      const userKey = "users/" + pseudo.toLowerCase();

      // Vérification du pseudo
      const existingUser = await store.get(userKey, {
        type: "json"
      });

      if (existingUser !== null) {
        return json({
          error: "Ce pseudo est déjà utilisé."
        }, 409);
      }

      await store.setJSON(userKey, user);

      const token = await createSession(store, {
        role: "user",
        userId: user.id,
        pseudo: user.pseudo
      });

      return json({
        success: true,
        pseudo: user.pseudo,
        token
      });
    }

    // CONNEXION UTILISATEUR
    if (action === "login") {
      const pseudo = String(data.pseudo || "").trim();
      const password = String(data.password || "");

      if (
        !/^[a-zA-Z0-9_-]{3,20}$/.test(pseudo) ||
        !password ||
        password.length > 128
      ) {
        return json({
          error: "Pseudo ou mot de passe incorrect."
        }, 401);
      }

      const user = await store.get(
        "users/" + pseudo.toLowerCase(),
        { type: "json" }
      );

      if (!user || !user.salt || !user.passwordHash) {
        return json({
          error: "Pseudo ou mot de passe incorrect."
        }, 401);
      }

      const submittedHash = scryptSync(password, user.salt, 64);
      const savedHash = Buffer.from(user.passwordHash, "hex");

      if (
        savedHash.length !== submittedHash.length ||
        !timingSafeEqual(submittedHash, savedHash)
      ) {
        return json({
          error: "Pseudo ou mot de passe incorrect."
        }, 401);
      }

      const token = await createSession(store, {
        role: "user",
        userId: user.id,
        pseudo: user.pseudo
      });

      return json({
        success: true,
        pseudo: user.pseudo,
        token
      });
    }

    // CONNEXION ADMINISTRATEUR
    if (action === "admin-login") {
      const adminPassword =
        process.env.NEXUS_ADMIN_PASSWORD || "";

      const suppliedPassword = String(data.password || "");

      if (!adminPassword) {
        return json({
          error: "L'accès administrateur n'est pas encore configuré dans Netlify."
        }, 503);
      }

      if (
        !suppliedPassword ||
        !safeEqualText(suppliedPassword, adminPassword)
      ) {
        return json({
          error: "Mot de passe administrateur incorrect."
        }, 401);
      }

      const token = await createSession(store, {
        role: "admin"
      });

      return json({ success: true, token });
    }

    // ACTIONS UTILISATEUR
    if (["load", "send", "delete"].includes(action)) {
      const auth = await authenticate(req, store);

      if (
        !auth ||
        auth.role !== "user" ||
        !validUserId(auth.userId)
      ) {
        return json({
          error: "Connecte-toi pour continuer."
        }, 401);
      }

      const userKey =
        "users/" + String(auth.pseudo).toLowerCase();

      const user = await store.get(userKey, {
        type: "json"
      });

      if (!user || user.id !== auth.userId) {
        return json({
          error: "Compte introuvable. Reconnecte-toi."
        }, 401);
      }

      if (action === "load") {
        return json({
          success: true,
          messages: await readMessages(store, user.id)
        });
      }

      if (action === "send") {
        const message = String(data.message || "").trim();

        if (!message || message.length > 2000) {
          return json({
            error: "Le message doit contenir de 1 à 2000 caractères."
          }, 400);
        }

        const messages = await readMessages(store, user.id);

        const newMessage = {
          id: randomBytes(16).toString("hex"),
          pseudo: user.pseudo,
          sender: "user",
          message,
          date: new Date().toISOString()
        };

        messages.push(newMessage);

        await store.setJSON(
          "conversations/" + user.id,
          messages.slice(-MAX_MESSAGES)
        );

        return json({
          success: true,
          message: newMessage
        });
      }

      if (action === "delete") {
        await store.delete(userKey);
        await store.delete("conversations/" + user.id);
        await store.delete(auth.sessionKey);

        return json({
          success: true,
          message: "Compte supprimé."
        });
      }
    }

    // ACTIONS ADMINISTRATEUR
    if (["admin-list", "admin-reply"].includes(action)) {
      const auth = await authenticate(req, store);

      if (!auth || auth.role !== "admin") {
        return json({
          error: "Accès administrateur requis."
        }, 401);
      }

      if (action === "admin-list") {
        const { blobs } = await store.list({
          prefix: "users/"
        });

        const conversations = [];

        for (const blob of blobs) {
          const user = await store.get(blob.key, {
            type: "json"
          });

          if (!user || !validUserId(user.id)) continue;

          conversations.push({
            userId: user.id,
            pseudo: user.pseudo,
            messages: await readMessages(store, user.id)
          });
        }

        conversations.sort((a, b) => {
          const aDate = a.messages.at(-1)?.date || "";
          const bDate = b.messages.at(-1)?.date || "";
          return bDate.localeCompare(aDate);
        });

        return json({
          success: true,
          conversations
        });
      }

      if (action === "admin-reply") {
        const userId = String(data.userId || "");
        const message = String(data.message || "").trim();

        if (!validUserId(userId)) {
          return json({
            error: "Compte destinataire invalide."
          }, 400);
        }

        if (!message || message.length > 2000) {
          return json({
            error: "La réponse doit contenir de 1 à 2000 caractères."
          }, 400);
        }

        const { blobs } = await store.list({
          prefix: "users/"
        });

        let recipient = null;

        for (const blob of blobs) {
          const candidate = await store.get(blob.key, {
            type: "json"
          });

          if (candidate?.id === userId) {
            recipient = candidate;
            break;
          }
        }

        if (!recipient) {
          return json({
            error: "Ce compte n'existe plus."
          }, 404);
        }

        const messages = await readMessages(store, userId);

        const newMessage = {
          id: randomBytes(16).toString("hex"),
          pseudo: "NEXUS AI",
          sender: "admin",
          message,
          date: new Date().toISOString()
        };

        messages.push(newMessage);

        await store.setJSON(
          "conversations/" + userId,
          messages.slice(-MAX_MESSAGES)
        );

        return json({
          success: true,
          message: newMessage
        });
      }
    }

    return json({
      error: "Action inconnue."
    }, 400);

  } catch (error) {
    console.error("Erreur NEXUS AI :", error);

    return json({
      error:
        "Diagnostic : " +
        (error?.name || "Erreur") +
        " — " +
        (error?.message || "Erreur inconnue")
    }, 500);
  }
}
