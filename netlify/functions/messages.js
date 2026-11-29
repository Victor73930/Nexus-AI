
import { getStore } from "@netlify/blobs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash
} from "node:crypto";

const users = getStore("nexus-users");
const sessions = getStore("nexus-sessions");
const conversations = getStore("nexus-conversations");

function response(statusCode, data) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(data)
  };
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function createSession(user) {
  const token = randomBytes(32).toString("hex");

  await sessions.setJSON(hashToken(token), {
    userKey: "users/" + user.pseudo.toLowerCase(),
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
  });

  return token;
}

async function authenticate(event) {
  const header = event.headers?.authorization || "";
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

  return { user, userKey: session.userKey, token };
}

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return response(405, {
      error: "Méthode non autorisée"
    });
  }

  try {
    const data = JSON.parse(event.body || "{}");
    const action = data.action;

    // CRÉATION DE COMPTE
    if (action === "register") {
      const pseudo = String(data.pseudo || "").trim();
      const password = String(data.password || "");

      if (!/^[a-zA-Z0-9_-]{3,20}$/.test(pseudo)) {
        return response(400, {
          error: "Pseudo invalide (3 à 20 caractères)."
        });
      }

      if (password.length < 8 || password.length > 128) {
        return response(400, {
          error: "Le mot de passe doit contenir entre 8 et 128 caractères."
        });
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

      const result = await users.setJSON(
        "users/" + pseudo.toLowerCase(),
        user,
        { onlyIfNew: true }
      );

      if (!result.modified) {
        return response(409, {
          error: "Ce pseudo est déjà utilisé."
        });
      }

      const token = await createSession(user);

      return response(200, {
        success: true,
        pseudo: user.pseudo,
        token
      });
    }

    // CONNEXION
    if (action === "login") {
      const pseudo = String(data.pseudo || "").trim();
      const password = String(data.password || "");

      const userKey = "users/" + pseudo.toLowerCase();

      const user = await users.get(userKey, {
        type: "json"
      });

      if (!user) {
        return response(401, {
          error: "Pseudo ou mot de passe incorrect."
        });
      }

      const submittedHash = scryptSync(
        password,
        user.salt,
        64
      );

      const savedHash = Buffer.from(user.passwordHash, "hex");

      if (
        submittedHash.length !== savedHash.length ||
        !timingSafeEqual(submittedHash, savedHash)
      ) {
        return response(401, {
          error: "Pseudo ou mot de passe incorrect."
        });
      }

      const token = await createSession(user);

      return response(200, {
        success: true,
        pseudo: user.pseudo,
        token
      });
    }

    // ACTIONS NÉCESSITANT UNE CONNEXION
    const auth = await authenticate(event);

    if (!auth) {
      return response(401, {
        error: "Connecte-toi pour continuer."
      });
    }

    const { user, userKey, token } = auth;

    // CHARGER LES MESSAGES
    if (action === "load") {
      const messages = await conversations.get(user.id, {
        type: "json"
      });

      return response(200, {
        success: true,
        messages: messages || []
      });
    }

    // ENVOYER UN MESSAGE
    if (action === "send") {
      const message = String(data.message || "").trim();

      if (!message || message.length > 2000) {
        return response(400, {
          error: "Message invalide."
        });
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

      return response(200, {
        success: true,
        message: newMessage
      });
    }

    // SUPPRIMER LE COMPTE
    if (action === "delete") {
      await users.delete(userKey);
      await conversations.delete(user.id);
      await sessions.delete(hashToken(token));

      return response(200, {
        success: true,
        message: "Compte supprimé."
      });
    }

    return response(400, {
      error: "Action inconnue."
    });

  } catch (error) {
    return response(500, {
      error: "Erreur du serveur."
    });
  }
};
