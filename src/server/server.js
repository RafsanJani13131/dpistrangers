import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";

const app = express();
const server = http.createServer(app);

app.use(cors());

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const waitingUsers = new Map();
const partners = new Map();

app.get("/", (req, res) => {
  res.send("District Stranger Server is Running!");
});

// Remove User From Queue
function removeFromQueue(socketId) {

  for (const [key, users] of waitingUsers) {

    waitingUsers.set(
      key,
      users.filter(id => id !== socketId)
    );

  }

}

// Leave Chat
function leaveChat(socket) {

  removeFromQueue(socket.id);

  const partnerId = partners.get(socket.id);

  if (partnerId) {

    partners.delete(socket.id);
    partners.delete(partnerId);

    io.to(partnerId).emit("stranger-left");

    console.log("Chat ended:", socket.id);

  }

}

// Socket Connection
io.on("connection", (socket) => {

  console.log("User connected:", socket.id);

  // LIVE ONLINE USERS COUNTER
  io.emit("online-count", io.of("/").sockets.size);


  // Find Stranger
  socket.on("find-stranger", ({ mode, district, division }) => {

    console.log("Find Stranger:", socket.id, mode, district, division);

    leaveChat(socket);
    removeFromQueue(socket.id);

    let key = "random";

    if (mode === "district" && district) {
      key = `district-${district}`;
    }

    if (mode === "division" && division) {
      key = `division-${division}`;
    }

    const users = waitingUsers.get(key) || [];

    const index = users.findIndex(id =>
      id !== socket.id &&
      io.sockets.sockets.has(id) &&
      !partners.has(id)
    );

    if (index !== -1) {

      const partnerId = users.splice(index, 1)[0];

      partners.set(socket.id, partnerId);
      partners.set(partnerId, socket.id);

      waitingUsers.set(key, users);

      socket.emit("matched");
      io.to(partnerId).emit("matched");

      console.log("Two users matched!");

    } else {

      users.push(socket.id);
      waitingUsers.set(key, users);

      socket.emit("waiting");

      console.log("User waiting:", socket.id);

    }

  });


  // Chat Message
  socket.on("chat-message", (data) => {

    const partnerId = partners.get(socket.id);

    if (!partnerId) return;

    if (typeof data.text !== "string") return;

    const text = data.text.trim();

    if (!text || text.length > 2000) return;

    io.to(partnerId).emit("chat-message", {
      id: data.id,
      text,
      timestamp: Date.now()
    });

    socket.emit("message-sent", {
      id: data.id
    });

  });


  // Typing
  socket.on("typing", () => {

    const partnerId = partners.get(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("stranger-typing");
    }

  });


  // Stop Typing
  socket.on("stop-typing", () => {

    const partnerId = partners.get(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("stranger-stop-typing");
    }

  });


  // Message Seen
  socket.on("message-seen", (data) => {

    const partnerId = partners.get(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("message-seen", {
        id: data.id
      });
    }

  });


  // Leave Chat
  socket.on("leave-chat", () => {

    leaveChat(socket);

    console.log("User left:", socket.id);

  });


  // Disconnect
  socket.on("disconnect", () => {

    leaveChat(socket);

    console.log("User disconnected:", socket.id);

    // UPDATE ONLINE USERS COUNT
    io.emit("online-count", io.of("/").sockets.size);

  });

});


// Start Server
server.listen(3001, "0.0.0.0", () => {

  console.log("District Stranger Server running on port 3001");

});