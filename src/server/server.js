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
const userDistricts = new Map();

const districts = [
  "Dhaka", "Gazipur", "Narayanganj", "Narsingdi",
  "Tangail", "Kishoreganj", "Manikganj", "Munshiganj",
  "Faridpur", "Gopalganj", "Madaripur", "Rajbari",
  "Shariatpur", "Chattogram", "Cox's Bazar", "Cumilla",
  "Brahmanbaria", "Chandpur", "Feni", "Noakhali",
  "Lakshmipur", "Khagrachhari", "Rangamati", "Bandarban",
  "Rajshahi", "Natore", "Naogaon", "Chapainawabganj",
  "Pabna", "Sirajganj", "Bogura", "Joypurhat",
  "Khulna", "Bagerhat", "Satkhira", "Jashore",
  "Jhenaidah", "Magura", "Narail", "Kushtia",
  "Chuadanga", "Meherpur", "Barishal", "Bhola",
  "Patuakhali", "Barguna", "Jhalokati", "Pirojpur",
  "Sylhet", "Sunamganj", "Moulvibazar", "Habiganj",
  "Rangpur", "Dinajpur", "Thakurgaon", "Panchagarh",
  "Nilphamari", "Lalmonirhat", "Kurigram", "Gaibandha",
  "Mymensingh", "Jamalpur", "Netrokona", "Sherpur"
];

app.get("/", (req, res) => {
  res.send("BD Strangers Server is Running!");
});

function getOnlineCount() {
  io.emit("online-count", io.engine.clientsCount);
}

function getDistrictCounts() {
  const counts = {};

  districts.forEach(d => counts[d] = 0);

  for (const district of userDistricts.values()) {
    if (counts[district] !== undefined) {
      counts[district]++;
    }
  }

  io.emit("district-counts", counts);
}

function removeFromWaiting(id) {
  for (const [key, users] of waitingUsers.entries()) {
    waitingUsers.set(key, users.filter(user => user !== id));
  }
}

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

function getPartner(socket) {
  const partnerId = partners.get(socket.id);

  if (!partnerId || !io.sockets.sockets.has(partnerId)) {
    return null;
  }

  return partnerId;
}

io.on("connection", socket => {

  console.log("User connected:", socket.id);

  getOnlineCount();
  getDistrictCounts();

  socket.on("set-district", district => {
    if (!districts.includes(district)) return;

    userDistricts.set(socket.id, district);
    getDistrictCounts();
  });

  // FIND STRANGER
  socket.on("find-stranger", data => {

    leaveCurrentChat(socket);

    const mode = typeof data === "string" ? data : data?.mode;

    if (!mode) return;

    if (data?.district && districts.includes(data.district)) {
      userDistricts.set(socket.id, data.district);
      getDistrictCounts();
    }

    console.log("Find Stranger:", socket.id, mode);

    const users = waitingUsers.get(mode) || [];

    const partnerId = users.find(id =>
      id !== socket.id &&
      io.sockets.sockets.has(id) &&
      !partners.has(id)
    );

    if (partnerId) {

      waitingUsers.set(
        mode,
        users.filter(id => id !== partnerId && id !== socket.id)
      );

      partners.set(socket.id, partnerId);
      partners.set(partnerId, socket.id);

      socket.emit("matched");
      io.to(partnerId).emit("matched");

      console.log("Matched:", socket.id, partnerId);

    } else {

      waitingUsers.set(
        mode,
        [...users.filter(id =>
          id !== socket.id &&
          io.sockets.sockets.has(id) &&
          !partners.has(id)
        ), socket.id]
      );

      console.log("User waiting:", socket.id);
    }
  });

  // SEND MESSAGE
  socket.on("message", data => {

    const partnerId = getPartner(socket);
    if (!partnerId) return;

    if (typeof data?.text !== "string" || !data.text.trim()) return;

    io.to(partnerId).emit("message", {
      id: data.id,
      text: data.text,
      replyTo: data.replyTo || null
    });

    typingUsers.delete(socket.id);
    io.to(partnerId).emit("stranger-stop-typing");
  });

  // EDIT MESSAGE
  socket.on("edit-message", data => {

    const partnerId = getPartner(socket);
    if (!partnerId) return;

    if (!data?.id || typeof data.text !== "string") return;

    io.to(partnerId).emit("edit-message", {
      id: data.id,
      text: data.text
    });
  });

  // REACTION
  socket.on("message-reaction", data => {

    const partnerId = getPartner(socket);
    if (!partnerId) return;

    if (!data?.id || typeof data.reaction !== "string") return;

    io.to(partnerId).emit("message-reaction", {
      id: data.id,
      reaction: data.reaction
    });
  });

  // TYPING
  socket.on("typing", () => {
    const partnerId = getPartner(socket);
    if (!partnerId) return;

    typingUsers.add(socket.id);
    io.to(partnerId).emit("stranger-typing");
  });

  socket.on("stop-typing", () => {
    const partnerId = getPartner(socket);

    typingUsers.delete(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("stranger-stop-typing");
    }
  });

  // SEEN
  socket.on("message-seen", () => {
    const partnerId = getPartner(socket);

    if (partnerId) {
      io.to(partnerId).emit("message-seen");
    }
  });

  // LEAVE
  socket.on("leave-chat", () => {
    leaveCurrentChat(socket);
  });

  // DISCONNECT
  socket.on("disconnect", () => {

    console.log("User disconnected:", socket.id);

    leaveCurrentChat(socket);

    userDistricts.delete(socket.id);

    getOnlineCount();
    getDistrictCounts();
  });

});

const PORT = process.env.PORT || 3001;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`BD Strangers Server running on port ${PORT}`);
});