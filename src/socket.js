import { io } from "socket.io-client";

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || "http://192.168.0.105:3001";

const socket = io(SERVER_URL, {
  transports: ["polling", "websocket"],
  reconnection: true,
  reconnectionAttempts: Infinity,
  timeout: 20000,
  autoConnect: true
});

socket.on("connect", () => {
  console.log("Socket Connected:", socket.id);
});

socket.on("connect_error", (error) => {
  console.log("Socket Error:", error.message);
});

socket.on("disconnect", (reason) => {
  console.log("Socket Disconnected:", reason);
});

export default socket;