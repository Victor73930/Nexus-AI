
import { getStore } from "@netlify/blobs";

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Méthode non autorisée" })
    };
  }

  try {
    const { pseudo, message } = JSON.parse(event.body || "{}");

    if (
      typeof pseudo !== "string" ||
      typeof message !== "string" ||
      !pseudo.trim() ||
      !message.trim() ||
      pseudo.length > 30 ||
      message.length > 2000
    ) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Message invalide" })
      };
    }

    const store = getStore("nexus-messages");
    const id = crypto.randomUUID();

    await store.setJSON(`messages/${id}`, {
      id,
      pseudo: pseudo.trim(),
      message: message.trim(),
      date: new Date().toISOString(),
      status: "unread"
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        message: "Message enregistré !"
      })
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Erreur du serveur" })
    };
  }
};
