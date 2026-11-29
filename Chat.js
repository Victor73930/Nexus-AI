const NexusAI = {
  messages: [],

  sendMessage(pseudo, message) {
    if (!pseudo || !message.trim()) return;

    const newMessage = {
      id: Date.now(),
      pseudo,
      message: message.trim(),
      date: new Date().toISOString(),
      answered: false
    };

    this.messages.push(newMessage);
    return newMessage;
  },

  getMessages() {
    return this.messages;
  }
};
