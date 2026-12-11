# ADR-012: Real-Time Communication Stack (WebSocket + SSE)
**Nav group**: infrastructure
**Nav order**: 220

**Date**: 2025-12-29
**Status**: Implemented
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Development Team
**Related**: services/messaging-service, services/notification-service

## In plain words

The record decided how live updates would reach you, in two kinds. Chat goes both ways: you send messages and receive them as they arrive. Notifications go one way: our servers tell you that something happened.

So the record chose a different tool for each. Chat would use WebSocket, a two-way live connection between your app and our servers. It would run through Socket.IO, a ready-made code library for such connections, in the messaging service, one of our server programs. Notifications would use Server-Sent Events, a one-way stream of updates from the server, in the notification service.

Why it matters: the record says each tool fits its job. It calls the one-way stream simpler: browsers support it without an extra library, and it reconnects on its own. It also says the stream saves battery, compared with asking the server again and again. The costs it names include running two technologies, handling dropped connections, and no notification stream in the old Internet Explorer browser.

What it means for you: if you are a member, under this decision your chat messages and notifications would reach you as they happen.

Does it still hold? The record is marked Implemented: chat and notifications work this way today. [ADR-064](ADR-064-authorize-from-authenticated-identity.md), Implemented, records that the notification stream once trusted a user ID in its web address. A later work cycle, Sprint 81, closed that. The stream checks your sign-in token, the proof that you signed in. It rejects any request whose token names a different user from the one asked for. That changes how the stream decides who is listening, and leaves the split between chat and notifications alone. The record's own code example still shows the user ID in the address. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-012 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-012-realtime-communication.md)

### Context

The application needs two types of real-time communication:
1. **Chat/Messaging** - Bidirectional, interactive conversations
2. **Notifications** - Unidirectional, push updates to clients

We needed to choose the right technology for each use case.

### Decision

**Hybrid approach: WebSocket for chat, Server-Sent Events (SSE) for notifications.**

#### WebSocket for Messaging (Socket.IO)

**Service**: Messaging Service (Port 3006)

```typescript
// Server
io.on('connection', (socket) => {
  socket.on('join_conversation', (conversationId) => {
    socket.join(`conversation:${conversationId}`);
  });

  socket.on('send_message', async (data) => {
    const message = await saveMessage(data);
    io.to(`conversation:${data.conversationId}`).emit('new_message', message);
  });
});

// Client
const socket = io('http://localhost:3006');
socket.emit('join_conversation', conversationId);
socket.on('new_message', (message) => {
  updateUI(message);
});
```

#### SSE for Notifications

**Service**: Notification Service (Port 3005)

```typescript
// Server
app.get('/notifications/stream/:userId', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const send = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Store connection for push updates
  activeConnections.set(userId, send);
});

// Client
const eventSource = new EventSource(`/notifications/stream/${userId}`);
eventSource.onmessage = (event) => {
  const notification = JSON.parse(event.data);
  showNotification(notification);
};
```

### Consequences

#### Positive

- **Right Tool for Job**: WebSocket bidirectional, SSE unidirectional
- **SSE Simpler**: Native browser API, auto-reconnect, no library needed
- **Socket.IO Features**: Rooms, namespaces, fallback to long-polling
- **Separate Scaling**: Scale chat and notifications independently
- **Battery Efficient**: SSE more efficient than polling

#### Negative

- **Two Technologies**: More complexity than single solution
- **IE Compatibility**: No SSE support (but who uses IE?)
- **Connection Management**: Must handle disconnects, reconnects
- **Load Balancing**: Sticky sessions needed for WebSocket

### Alternatives Considered

#### Alternative 1: WebSocket for Everything

- **Why rejected**: Overkill for unidirectional notifications

#### Alternative 2: Long Polling

- **Why rejected**: Inefficient, high latency, server load

#### Alternative 3: GraphQL Subscriptions

- **Why rejected**: Requires GraphQL infrastructure, overcomplicated

### References

- Messaging service: `services/messaging-service/src/index.ts`
- Notification service: `services/notification-service/src/routes/notifications.ts`
- Socket.IO docs: https://socket.io/
- SSE docs: https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events
