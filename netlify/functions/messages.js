
import { getStore } from "@netlify/blobs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash
} from "node:crypto";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

function hashToken(token) {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

async function createSession(sessions, user) {
  const token = randomBytes(32).toString("hex");

  await sessions.setJSON(hashToken(token), {
    userKey: "users/" + user.pseudo.toLowerCase(),
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
  });

  return token;
}

async function authenticate(req, users, sessions) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7)
    : "";

  if (!token) return null;

  const session = await sessions.get(hashToken(token), {
    type: "json"
  });

  if (!session || session.expiresAt < Date.now()) {
    return null;
  }

  const user = await users.get(session.userKey, {
    type: "json"
  });

  if (!user) return null;

  return {
    user,
    userKey: session.userKey,
    token
  };
}

export default async (req) => {
  if (req.method !== "POST") {
    return json({
      error: "Méthode non autorisée"
    }, 405);
  }

  try {
    const data = await req.json();
    const action = data.action;

    // Les magasins sont créés dans la fonction
    const users = getStore("nexus-users");
    const sessions = getStore("nexus-sessions");
    const conversations = getStore("nexus-conversations");

    // CRÉATION DE COMPTE
    if (action === "register") {
      const pseudo = String(data.pseudo || "").trim();
      const password = String(data.password || "");

      if (!/^[a-zA-Z0-9_-]{3,20}$/.test(pseudo)) {
        return json({
          error: "Pseudo invalide (3 à 20 caractères)."
        }, 400);
      }

      if (password.length < 8 || password.length > 128) {
        return json({
          error: "Le mot de passe doit contenir entre 8 et 128 caractères."
        }, 400);
      }

      const salt = randomBytes(16).toString("hex");

      const passwordHash = scryptSync(
        password,
        salt,
        64
      ).toString("hex");

      const user = {
        id: randomBytes(16).toString("hex"),
        pseudo,
        salt,
        passwordHash,
        createdAt: new Date().toISOString()
      };

      const result = await users.setJSON(
        "users/" + pseudo.toLowerCase(),
        user,
        { onlyIfNew: true }
      );

      if (!result.modified) {
        return json({
          error: "Ce pseudo est déjà utilisé."
        }, 409);
      }

      const token = await createSession(sessions, user);

      return json({
        success: true,
        pseudo: user.pseudo,
        token
      });
    }

    // CONNEXION
    if (action === "login") {
      const pseudo = String(data.pseudo || "").trim();
      const password = String(data.password || "");

      if (!pseudo || !password || password.length > 128) {
        return json({
          error: "Pseudo ou mot de passe incorrect."
        }, 401);
      }

      const userKey = "users/" + pseudo.toLowerCase();

      const user = await users.get(userKey, {
        type: "json"
      });

      if (!user) {
        return json({
          error: "Pseudo ou mot de passe incorrect."
        }, 401);
      }

      const submittedHash = scryptSync(
        password,
        user.salt,
        64
      );

      const savedHash = Buffer.from(
        user.passwordHash,
        "hex"
      );

      if (
        submittedHash.length !== savedHash.length ||
        !timingSafeEqual(submittedHash, savedHash)
      ) {
        return json({
          error: "Pseudo ou mot de passe incorrect."
        }, 401);
      }

      const token = await createSession(sessions, user);

      return json({
        success: true,
        pseudo: user.pseudo,
        token
      });
    }

    // VÉRIFICATION DE LA CONNEXION
    const auth = await authenticate(req, users, sessions);

    if (!auth) {
      return json({
        error: "Connecte-toi pour continuer."
      }, 401);
    }

    const { user, userKey, token } = auth;

    // CHARGER LES MESSAGES
    if (action === "load") {
      const messages = await conversations.get(user.id, {
        type: "json"
      });

      return json({
        success: true,
        messages: messages || []
      });
    }

    // ENVOYER UN MESSAGE
    if (action === "send") {
      const message = String(data.message || "").trim();

      if (!message || message.length > 2000) {
        return json({
          error: "Message invalide."
        }, 400);
      }

      const messages = await conversations.get(user.id, {
        type: "json"
      }) || [];

      const newMessage = {
        id: randomBytes(16).toString("hex"),
        pseudo: user.pseudo,
        message,
        date: new Date().toISOString(),
        status: "unread"
      };

      messages.push(newMessage);

      await conversations.setJSON(
        user.id,
        messages.slice(-500)
      );

      return json({
        success: true,
        message: newMessage
      });
    }

    // SUPPRIMER LE COMPTE
    if (action === "delete") {
      await users.delete(userKey);
      await conversations.delete(user.id);
      await sessions.delete(hashToken(token));

      return json({
        success: true,
        message: "Compte supprimé."
      });
    }

    return json({
      error: "Action inconnue."
    }, 400);

    } catch (error) {
  console.error("Erreur NEXUS AI :", error);

  return json({
    error: "Erreur du serveur",
    details: error instanceof Error
      ? error.message
      : String(error)
  }, 500);
  }
