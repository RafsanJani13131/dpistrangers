import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";

const app = express();

app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const waitingUsers = new Map();
const partners = new Map();
const typingUsers = new Set();

app.get("/", (req, res) => {
  res.send("District Stranger Server is Running!");
});

// ONLINE COUNT
function getOnlineCount() {
  io.emit("online-count", io.engine.clientsCount);
}

// REMOVE USER FROM WAITING LIST
function removeFromWaiting(socketId) {
  for (const [key, users] of waitingUsers.entries()) {
    waitingUsers.set(
      key,
      users.filter(id => id !== socketId)
    );
  }
}

// LEAVE CURRENT CHAT
function leaveCurrentChat(socket, notify = true) {
  const partnerId = partners.get(socket.id);

  if (partnerId) {
    if (notify) {
      io.to(partnerId).emit("stranger-left");
    }

    partners.delete(partnerId);
    typingUsers.delete(partnerId);
  }

  partners.delete(socket.id);
  typingUsers.delete(socket.id);

  removeFromWaiting(socket.id);

  socket.emit("stranger-stop-typing");
}

// CONNECTION
io.on("connection", socket => {

  console.log("User connected:", socket.id);

  getOnlineCount();

  // FIND STRANGER
  socket.on("find-stranger", data => {

    leaveCurrentChat(socket);

    const mode =
      typeof data === "string" ? data : data?.mode;

    if (!mode) return;

    console.log("Find Stranger Request:", socket.id, mode);

    const users = waitingUsers.get(mode) || [];

    const partnerId = users.find(
      id =>
        id !== socket.id &&
        io.sockets.sockets.has(id)
    );

    if (partnerId) {

      waitingUsers.set(
        mode,
        users.filter(id => id !== partnerId)
      );

      partners.set(socket.id, partnerId);
      partners.set(partnerId, socket.id);

      socket.emit("matched");

      io.to(partnerId).emit("matched");

      console.log("Matched:", socket.id, partnerId);

    } else {

      waitingUsers.set(mode, [...users, socket.id]);

      console.log("User waiting:", socket.id);
    }
  });

  // MESSAGE - UNLIMITED
  socket.on("message", data => {

    const partnerId = partners.get(socket.id);

    if (!partnerId) return;

    const message =
      typeof data === "string" ? data : data?.text;

    if (!message || typeof message !== "string") return;

    if (message.length > 2000) return;

    io.to(partnerId).emit("message", {
      text: message
    });

    typingUsers.delete(socket.id);

    io.to(partnerId).emit("stranger-stop-typing");
  });

  // TYPING
  socket.on("typing", () => {

    const partnerId = partners.get(socket.id);

    if (!partnerId) return;

    typingUsers.add(socket.id);

    io.to(partnerId).emit("stranger-typing");
  });

  // STOP TYPING
  socket.on("stop-typing", () => {

    const partnerId = partners.get(socket.id);

    typingUsers.delete(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("stranger-stop-typing");
    }
  });

  // MESSAGE SEEN
  socket.on("message-seen", () => {

    const partnerId = partners.get(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("message-seen");
    }
  });

  // LEAVE CHAT
  socket.on("leave-chat", () => {
    leaveCurrentChat(socket);
  });

  // DISCONNECT
  socket.on("disconnect", () => {

    console.log("User disconnected:", socket.id);

    leaveCurrentChat(socket);

    getOnlineCount();
  });

});

// SERVER START
const PORT = process.env.PORT || 3001;

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `District Stranger Server running on port ${PORT}`
  );
});