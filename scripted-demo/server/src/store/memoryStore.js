const webhookEvents = [];
const adyenLogs = [];

export function addWebhookEvent(event) {
  webhookEvents.unshift({
    receivedAt: new Date().toISOString(),
    event,
  });
  if (webhookEvents.length > 25) {
    webhookEvents.pop();
  }
}

export function listWebhooks() {
  return webhookEvents;
}

export function addLog(entry) {
  adyenLogs.unshift({
    ...entry,
    timestamp: new Date().toISOString(),
  });
  if (adyenLogs.length > 30) {
    adyenLogs.pop();
  }
}

export function getLogs() {
  return adyenLogs;
}
