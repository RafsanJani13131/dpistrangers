import React, { useEffect, useRef, useState } from "react";
import socket from "./socket";

const divisions = {
  Dhaka: ["Dhaka", "Gazipur", "Narayanganj", "Narsingdi", "Tangail", "Kishoreganj", "Manikganj", "Munshiganj", "Faridpur", "Gopalganj", "Madaripur", "Rajbari", "Shariatpur"],
  Chattogram: ["Chattogram", "Cox's Bazar", "Cumilla", "Brahmanbaria", "Chandpur", "Feni", "Noakhali", "Lakshmipur", "Khagrachhari", "Rangamati", "Bandarban"],
  Rajshahi: ["Rajshahi", "Natore", "Naogaon", "Chapainawabganj", "Pabna", "Sirajganj", "Bogura", "Joypurhat"],
  Khulna: ["Khulna", "Bagerhat", "Satkhira", "Jashore", "Jhenaidah", "Magura", "Narail", "Kushtia", "Chuadanga", "Meherpur"],
  Barishal: ["Barishal", "Bhola", "Patuakhali", "Barguna", "Jhalokati", "Pirojpur"],
  Sylhet: ["Sylhet", "Sunamganj", "Moulvibazar", "Habiganj"],
  Rangpur: ["Rangpur", "Dinajpur", "Thakurgaon", "Panchagarh", "Nilphamari", "Lalmonirhat", "Kurigram", "Gaibandha"],
  Mymensingh: ["Mymensingh", "Jamalpur", "Netrokona", "Sherpur"]
};

const reactions = ["❤️", "😡", "😂", "😮", "👍", "😢"];

export default function App() {
  const [dark, setDark] = useState(() => localStorage.getItem("district-theme") !== "light");
  const [mode, setMode] = useState("random");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("Dhaka");

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [online, setOnline] = useState(0);
  const [districtCounts, setDistrictCounts] = useState({});
  const [discoveryDivision, setDiscoveryDivision] = useState("Dhaka");
  const [showDiscovery, setShowDiscovery] = useState(false);

  const [connected, setConnected] = useState(false);
  const [matched, setMatched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [typing, setTyping] = useState(false);
  const [strangerLeft, setStrangerLeft] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [rulesAccepted, setRulesAccepted] = useState(
    () => localStorage.getItem("bd-strangers-rules-accepted") === "yes"
  );
  const [rulesChecked, setRulesChecked] = useState(true);
  const typingSoundPlayedRef = useRef(false);

  const [toast, setToast] = useState("");
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);

  const messagesEndRef = useRef(null);
  const toastTimer = useRef(null);
  const typingTimer = useRef(null);
  const longPressTimer = useRef(null);
  const touchStart = useRef(null);
  const audioRef = useRef(null);

  const bg = dark ? "#050914" : "#f1f5f9";
  const card = dark ? "#0b1220" : "#ffffff";
  const text = dark ? "#f1f5f9" : "#172033";
  const muted = dark ? "#94a3b8" : "#64748b";
  const border = dark ? "#1c2a42" : "#e2e8f0";
  const bubble = dark ? "#111c31" : "#e2e8f0";

  function showToast(message) {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  }

  function playTypingSound() {
    if (!soundEnabled) return;

    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioRef.current) audioRef.current = new AudioContext();

      const ctx = audioRef.current;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.frequency.value = 650;
      gain.gain.value = 0.035;

      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.07);
    } catch {}
  }

  function playSentSound() {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioRef.current) audioRef.current = new AudioContext();
      const ctx = audioRef.current;
      [740, 980].forEach((frequency, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        const start = ctx.currentTime + index * 0.085;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.045, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
        oscillator.start(start);
        oscillator.stop(start + 0.1);
      });
    } catch {}
  }

  function acceptRules() {
    if (!rulesChecked) return;
    localStorage.setItem("bd-strangers-rules-accepted", "yes");
    setRulesAccepted(true);
  }

  useEffect(() => {
    localStorage.setItem("district-theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    const viewport = document.querySelector('meta[name="viewport"]');

    if (viewport) {
      viewport.setAttribute(
        "content",
        "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"
      );
    } else {
      const meta = document.createElement("meta");
      meta.name = "viewport";
      meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no";
      document.head.appendChild(meta);
    }

    const stopGesture = (e) => e.preventDefault();
    document.addEventListener("gesturestart", stopGesture);

    return () => {
      document.removeEventListener("gesturestart", stopGesture);
      clearTimeout(toastTimer.current);
      clearTimeout(typingTimer.current);
      clearTimeout(longPressTimer.current);
    };
  }, []);

  // Keep the whole chat interface inside the currently visible mobile viewport.
  // When the phone keyboard opens, the chat area can scroll while the header,
  // controls, chat room and message composer remain visible.
  useEffect(() => {
    const root = document.documentElement;
    const updateVisibleHeight = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      root.style.setProperty("--bd-visible-height", `${height}px`);
    };

    updateVisibleHeight();
    window.visualViewport?.addEventListener("resize", updateVisibleHeight);
    window.addEventListener("resize", updateVisibleHeight);

    return () => {
      window.visualViewport?.removeEventListener("resize", updateVisibleHeight);
      window.removeEventListener("resize", updateVisibleHeight);
      root.style.removeProperty("--bd-visible-height");
    };
  }, []);

  useEffect(() => {
    const onConnect = () => setConnected(true);

    const onDisconnect = () => {
      setConnected(false);
      setMatched(false);
      setSearching(false);
    };

    const onOnline = (count) => setOnline(count);
    const onDistrictCounts = (counts) => setDistrictCounts(counts || {});

    const onMatched = () => {
      setMatched(true);
      setSearching(false);
      setStrangerLeft(false);
      setMessages([]);
      setReplyingTo(null);
      setEditingMessage(null);
      showToast("🟢 Stranger Connected! Start chatting!");
    };

    const onMessage = (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: data.id || Date.now(),
          text: data.text,
          sender: "stranger",
          status: "Seen",
          replyTo: data.replyTo || null,
          reaction: null
        }
      ]);

      socket.emit("message-seen");
    };

    const onEdit = (data) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === data.id
            ? { ...msg, text: data.text, edited: true }
            : msg
        )
      );
    };

    const onReaction = (data) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === data.id
            ? { ...msg, reaction: data.reaction }
            : msg
        )
      );
    };

    const onTyping = () => {
      setTyping(true);
      if (!typingSoundPlayedRef.current) {
        typingSoundPlayedRef.current = true;
        playTypingSound();
      }
    };

    const onStopTyping = () => {
      typingSoundPlayedRef.current = false;
      setTyping(false);
    };

    const onSeen = () => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.sender === "me"
            ? { ...msg, status: "Seen" }
            : msg
        )
      );
    };

    const onStrangerLeft = () => {
      setMatched(false);
      setTyping(false);
      typingSoundPlayedRef.current = false;
      setStrangerLeft(true);
      showToast("Stranger has left the chat.");
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("online-count", onOnline);
    socket.on("district-counts", onDistrictCounts);
    socket.on("matched", onMatched);
    socket.on("message", onMessage);
    socket.on("edit-message", onEdit);
    socket.on("message-reaction", onReaction);
    socket.on("stranger-typing", onTyping);
    socket.on("stranger-stop-typing", onStopTyping);
    socket.on("message-seen", onSeen);
    socket.on("stranger-left", onStrangerLeft);

    if (socket.connected) setConnected(true);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("online-count", onOnline);
      socket.off("district-counts", onDistrictCounts);
      socket.off("matched", onMatched);
      socket.off("message", onMessage);
      socket.off("edit-message", onEdit);
      socket.off("message-reaction", onReaction);
      socket.off("stranger-typing", onTyping);
      socket.off("stranger-stop-typing", onStopTyping);
      socket.off("message-seen", onSeen);
      socket.off("stranger-left", onStrangerLeft);
    };
  }, [soundEnabled]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing]);

  function startChat() {
    setMessages([]);
    setMatched(false);
    setStrangerLeft(false);
    setSearching(true);
    setTyping(false);
    setReplyingTo(null);
    setEditingMessage(null);

    let chatMode = "random";

    if (mode === "district") chatMode = `district-${district}`;
    if (mode === "division") chatMode = `division-${division}`;

    socket.emit("find-stranger", chatMode);
  }

  function startDistrictChat(name) {
    setDivision(discoveryDivision);
    setDistrict(name);
    setMode("district");

    socket.emit("set-district", name);
    setMessages([]);
    setMatched(false);
    setStrangerLeft(false);
    setSearching(true);
    setShowDiscovery(false);

    socket.emit("find-stranger", `district-${name}`);
  }

  function leaveChat() {
    socket.emit("leave-chat");

    clearTimeout(typingTimer.current);

    setMatched(false);
    setSearching(false);
    setTyping(false);
    typingSoundPlayedRef.current = false;
    setMessages([]);
    setInput("");
    setReplyingTo(null);
    setEditingMessage(null);
    setSelectedMessage(null);
    setStrangerLeft(false);

    showToast("You left the chat.");
  }

  function sendMessage(e) {
    e?.preventDefault();

    const value = input.trim();
    if (!value || !matched) return;

    if (editingMessage) {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === editingMessage.id
            ? { ...msg, text: value, edited: true }
            : msg
        )
      );

      socket.emit("edit-message", {
        id: editingMessage.id,
        text: value
      });

      setEditingMessage(null);
      setInput("");
      return;
    }

    const id = `${socket.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const replyData = replyingTo
      ? {
          id: replyingTo.id,
          text: replyingTo.text,
          sender: replyingTo.sender
        }
      : null;

    const message = {
      id,
      text: value,
      sender: "me",
      status: "Sent",
      replyTo: replyData,
      reaction: null
    };
    playSentSound();

    setMessages((prev) => [...prev, message]);

    socket.emit("message", {
      id,
      text: value,
      replyTo: replyData
    });

    playSentSound();
    setInput("");
    setReplyingTo(null);

    socket.emit("stop-typing");
  }

  function handleInput(value) {
    setInput(value);

    if (!matched) return;

    // Correct backend event name:
    socket.emit("typing");

    clearTimeout(typingTimer.current);

    typingTimer.current = setTimeout(() => {
      // Correct backend event name:
      socket.emit("stop-typing");
    }, 1000);
  }

  function addReaction(message, reaction) {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === message.id
          ? { ...msg, reaction }
          : msg
      )
    );

    socket.emit("message-reaction", {
      id: message.id,
      reaction
    });

    setSelectedMessage(null);
  }

  function editMessage(message) {
    setEditingMessage(message);
    setReplyingTo(null);
    setInput(message.text);
    setSelectedMessage(null);
  }

  function replyMessage(message) {
    setReplyingTo(message);
    setEditingMessage(null);
    setSelectedMessage(null);
  }

  function jumpToMessage(id) {
    document
      .getElementById(`message-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function startLongPress(message) {
    clearTimeout(longPressTimer.current);

    longPressTimer.current = setTimeout(() => {
      setSelectedMessage(message);
    }, 450);
  }

  function cancelLongPress() {
    clearTimeout(longPressTimer.current);
  }

  function handleTouchStart(e, message) {
    const touch = e.touches[0];

    touchStart.current = {
      x: touch.clientX,
      y: touch.clientY,
      message
    };

    startLongPress(message);
  }

  function handleTouchMove(e) {
    if (!touchStart.current) return;

    const touch = e.touches[0];
    const dx = touch.clientX - touchStart.current.x;
    const dy = touch.clientY - touchStart.current.y;

    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      cancelLongPress();
    }
  }

  function handleTouchEnd(e) {
    cancelLongPress();

    if (!touchStart.current) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStart.current.x;

    if (dx > 55) {
      replyMessage(touchStart.current.message);
    }

    touchStart.current = null;
  }

  const styles = {
    app: {
      height: "var(--bd-visible-height, 100svh)",
      minHeight: 0,
      background: bg,
      color: text,
      fontFamily: "Arial, sans-serif",
      padding: 6,
      boxSizing: "border-box",
      overflow: "hidden"
    },
    container: {
      width: "100%",
      maxWidth: "none",
      margin: "0 auto",
      height: "calc(var(--bd-visible-height, 100svh) - 12px)",
      minHeight: 0,
      display: "flex",
      flexDirection: "column",
      gap: 6
    },
    header: {
      background: card,
      border: `1px solid ${border}`,
      borderRadius: 15,
      padding: "6px 10px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap"
    },
    button: {
      border: "none",
      borderRadius: 9,
      padding: "6px 9px",
      cursor: "pointer",
      fontWeight: "bold",
      fontSize: 11,
      touchAction: "manipulation"
    },
    panel: {
      background: card,
      border: `1px solid ${border}`,
      borderRadius: 15,
      padding: 7
    }
  };

  if (!rulesAccepted) {
    return (
      <div style={{
        minHeight: "100svh",
        background: "#050914",
        color: "#f1f5f9",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 18,
        fontFamily: "Arial, sans-serif",
        boxSizing: "border-box"
      }}>
        <div style={{
          width: "100%",
          maxWidth: 520,
          background: "#0b1220",
          border: "1px solid #263b5c",
          borderRadius: 18,
          padding: "24px 20px",
          boxShadow: "0 15px 45px rgba(0,0,0,.4)"
        }}>
          <div style={{ textAlign: "center", fontSize: 25, fontWeight: 900 }}>
            BD <span style={{ color: "#22c55e" }}>STRANGERS</span>
          </div>
          <div style={{ textAlign: "center", color: "#94a3b8", fontSize: 12, marginTop: 6 }}>
            Community Rules & Safety Guidelines
          </div>
          <h2 style={{ fontSize: 19, margin: "24px 0 12px" }}>Before you start chatting</h2>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6 }}>
            Please follow these rules to help keep BD Strangers safe and respectful.
          </p>
          <ol style={{ paddingLeft: 21, color: "#dbeafe", fontSize: 13, lineHeight: 1.85 }}>
            <li>Respect everyone. Treat strangers politely.</li>
            <li>Do not send abusive, sexual, threatening or harassing messages.</li>
            <li>Never share passwords, financial details, home address or other private information.</li>
            <li>Do not use this platform for illegal activities, scams or spam.</li>
            <li>Be careful: people you meet here are strangers. Your safety is your responsibility.</li>
            <li>Leave the chat if someone makes you feel unsafe.</li>
          </ol>
          <label style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            marginTop: 20,
            padding: 12,
            borderRadius: 10,
            background: "#111f35",
            fontSize: 13,
            lineHeight: 1.5,
            cursor: "pointer"
          }}>
            <input
              type="checkbox"
              checked={rulesChecked}
              onChange={(e) => setRulesChecked(e.target.checked)}
              style={{ width: 17, height: 17, accentColor: "#2563eb", marginTop: 1 }}
            />
            I agree to the Rules & Community Guidelines.
          </label>
          <button
            disabled={!rulesChecked}
            onClick={() => {
              localStorage.setItem("bd-strangers-rules-accepted", "yes");
              setRulesAccepted(true);
            }}
            style={{
              width: "100%",
              marginTop: 14,
              padding: 13,
              border: "none",
              borderRadius: 10,
              background: rulesChecked ? "#2563eb" : "#475569",
              color: "white",
              fontWeight: 800,
              fontSize: 14,
              cursor: rulesChecked ? "pointer" : "not-allowed"
            }}
          >
            Agree & Continue →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <style>{`
        * { box-sizing: border-box; }
        html, body, #root { width: 100%; height: 100%; margin: 0; overflow: hidden; }
        body { overscroll-behavior: none; }
        button, input, select { font-family: Arial, sans-serif; }
        button { touch-action: manipulation; }
        .chat-scroll { scrollbar-width: thin; }
        .typing-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #22c55e;
          display: inline-block;
          animation: typing 1.2s infinite ease-in-out;
        }
        .typing-dot:nth-child(2) { animation-delay: .2s; }
        .typing-dot:nth-child(3) { animation-delay: .4s; }
        @keyframes typing {
          0%, 60%, 100% { transform: translateY(0); opacity: .4; }
          30% { transform: translateY(-5px); opacity: 1; }
        }
        @keyframes toastIn {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .message-actions { animation: toastIn .15s ease-out; }
        @media(max-width:600px) {
          .main-chat { min-height: 0 !important; }
          .chat-scroll { min-height: 0 !important; }
          .desktop-title { font-size: 15px !important; }
        }
      `}</style>

      <div style={styles.container}>

        <header style={styles.header}>
          <div>
            <div className="desktop-title" style={{ fontWeight: 900, fontSize: 17, letterSpacing: 1 }}>
              BD <span style={{ color: "#22c55e" }}>STRANGERS</span>
            </div>
            <div style={{ fontSize: 9, color: muted, marginTop: 2 }}>
              Anonymous Chat • Across Bangladesh
            </div>
          </div>

          <div style={{ display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: muted }}>
              🟢 {online} Online
            </span>

            <button
              style={{ ...styles.button, background: dark ? "#263247" : "#e2e8f0", color: text }}
              onClick={() => setSoundEnabled(!soundEnabled)}
            >
              {soundEnabled ? "🔊 Sound On" : "🔇 Sound Off"}
            </button>

            <button
              style={{ ...styles.button, background: dark ? "#263247" : "#e2e8f0", color: text }}
              onClick={() => setDark(!dark)}
            >
              {dark ? "☀️ Light" : "🌙 Dark"}
            </button>
          </div>
        </header>

        <div style={{
          ...styles.panel,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 5,
          flexWrap: "wrap"
        }}>
          <div style={{ fontSize: 10, color: muted }}>
            {connected ? "🟢 Server Connected" : "🔴 Connecting..."}
            {" • "}
            {matched ? "Stranger Connected" : searching ? "Searching..." : "Not in a chat"}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={startChat}
              style={{ ...styles.button, background: "#16a34a", color: "white" }}
            >
              {matched ? "Next Stranger ➜" : searching ? "Searching..." : "Random Chat"}
            </button>

            <button
              onClick={leaveChat}
              style={{ ...styles.button, background: "#dc2626", color: "white" }}
            >
              Leave Chat
            </button>
          </div>
        </div>

        <div style={styles.panel}>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 5 }}>
            {["random", "division", "district"].map((item) => (
              <button
                key={item}
                onClick={() => {
                  setMode(item);
                  setSearching(false);
                  setMatched(false);
                  setMessages([]);
                }}
                style={{
                  ...styles.button,
                  background: mode === item ? "#16a34a" : bubble,
                  color: mode === item ? "white" : text
                }}
              >
                {item === "random" ? "🌍 Random" : item === "division" ? "🏙️ Division Chat" : "📍 District Chat"}
              </button>
            ))}

            <button
              onClick={() => setShowDiscovery(!showDiscovery)}
              style={{ ...styles.button, background: "#2563eb", color: "white" }}
            >
              🧭 District Discovery
            </button>
          </div>

          {mode === "division" && (
            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              style={{
                padding: 10,
                borderRadius: 8,
                border: `1px solid ${border}`,
                background: card,
                color: text
              }}
            >
              {Object.keys(divisions).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}

          {mode === "district" && (
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                socket.emit("set-district", e.target.value);
              }}
              style={{
                padding: 10,
                borderRadius: 8,
                border: `1px solid ${border}`,
                background: card,
                color: text
              }}
            >
              {Object.values(divisions).flat().map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}

          {showDiscovery && (
            <div style={{ marginTop: 12, borderTop: `1px solid ${border}`, paddingTop: 12 }}>
              <h4 style={{ margin: "0 0 10px" }}>Discover Bangladesh</h4>

              <select
                value={discoveryDivision}
                onChange={(e) => setDiscoveryDivision(e.target.value)}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: card,
                  color: text,
                  border: `1px solid ${border}`,
                  marginBottom: 10
                }}
              >
                {Object.keys(divisions).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {divisions[discoveryDivision].map((name) => (
                  <button
                    key={name}
                    onClick={() => startDistrictChat(name)}
                    style={{ ...styles.button, background: bubble, color: text }}
                  >
                    {name} · {districtCounts[name] || 0}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <section
          className="main-chat"
          style={{
            ...styles.panel,
            flex: "1 1 0%",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden"
          }}
        >
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingBottom: 10,
            borderBottom: `1px solid ${border}`
          }}>
            <strong>💬 Chat Room</strong>
            <span style={{ fontSize: 12, color: matched ? "#22c55e" : muted }}>
              {matched ? "● Connected" : searching ? "● Finding Stranger..." : "● Offline"}
            </span>
          </div>

          <div
            className="chat-scroll"
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "8px 4px",
              display: "flex",
              flexDirection: "column",
              gap: 12
            }}
          >
            {!matched && messages.length === 0 && (
              <div style={{ margin: "auto", textAlign: "center", color: muted, padding: 20 }}>
                <div style={{ fontSize: 38 }}>🌍</div>
                <h3 style={{ color: text }}>Welcome to BD Strangers</h3>
                <p style={{ fontSize: 13 }}>
                  {searching
                    ? "Looking for someone to chat with..."
                    : strangerLeft
                    ? "Your stranger left. Find someone new!"
                    : "Click Random Chat to meet a stranger."}
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <div
                id={`message-${msg.id}`}
                key={msg.id}
                onTouchStart={(e) => handleTouchStart(e, msg)}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setSelectedMessage(msg);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: msg.sender === "me" ? "flex-end" : "flex-start",
                  position: "relative"
                }}
              >
                <div
                  style={{
                    maxWidth: "82%",
                    minWidth: 70,
                    background: msg.sender === "me" ? "#2563eb" : bubble,
                    color: msg.sender === "me" ? "white" : text,
                    padding: "10px 12px",
                    borderRadius: 13,
                    overflowWrap: "anywhere",
                    fontSize: 14,
                    lineHeight: 1.5,
                    userSelect: "none"
                  }}
                >
                  {msg.replyTo && (
                    <div
                      onClick={() => jumpToMessage(msg.replyTo.id)}
                      style={{
                        background: "rgba(0,0,0,.17)",
                        borderLeft: "3px solid #22c55e",
                        padding: "6px 8px",
                        borderRadius: 5,
                        marginBottom: 7,
                        cursor: "pointer",
                        fontSize: 12
                      }}
                    >
                      <strong>{msg.replyTo.sender === "me" ? "You" : "Stranger"}</strong>
                      <div style={{ opacity: .8 }}>
                        {msg.replyTo.text}
                      </div>
                    </div>
                  )}

                  {msg.text}

                  {msg.edited && (
                    <span style={{ fontSize: 10, opacity: .65, marginLeft: 6 }}>
                      (edited)
                    </span>
                  )}
                </div>

                {msg.reaction && (
                  <div style={{
                    background: card,
                    border: `1px solid ${border}`,
                    borderRadius: 20,
                    padding: "2px 7px",
                    marginTop: -5,
                    fontSize: 15
                  }}>
                    {msg.reaction}
                  </div>
                )}

                {msg.sender === "me" && (
                  <span style={{
                    fontSize: 10,
                    color: msg.status === "Seen" ? "#22c55e" : muted,
                    marginTop: 3,
                    marginRight: 3
                  }}>
                    {msg.status}
                  </span>
                )}

                {selectedMessage?.id === msg.id && (
                  <div
                    className="message-actions"
                    style={{
                      position: "relative",
                      zIndex: 5,
                      display: "flex",
                      gap: 5,
                      flexWrap: "wrap",
                      padding: 7,
                      marginTop: 5,
                      background: card,
                      border: `1px solid ${border}`,
                      borderRadius: 12,
                      boxShadow: "0 5px 20px rgba(0,0,0,.2)"
                    }}
                  >
                    {reactions.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => addReaction(msg, emoji)}
                        style={{
                          border: "none",
                          background: "transparent",
                          fontSize: 21,
                          cursor: "pointer"
                        }}
                      >
                        {emoji}
                      </button>
                    ))}

                    <button
                      onClick={() => replyMessage(msg)}
                      style={{ ...styles.button, background: bubble, color: text, padding: "6px 9px" }}
                    >
                      ↩ Reply
                    </button>

                    {msg.sender === "me" && (
                      <button
                        onClick={() => editMessage(msg)}
                        style={{ ...styles.button, background: "#2563eb", color: "white", padding: "6px 9px" }}
                      >
                        ✏️ Edit
                      </button>
                    )}

                    <button
                      onClick={() => setSelectedMessage(null)}
                      style={{ ...styles.button, background: bubble, color: text, padding: "6px 9px" }}
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            ))}

            {typing && matched && (
              <div style={{
                alignSelf: "flex-start",
                background: bubble,
                padding: "10px 13px",
                borderRadius: 12,
                display: "flex",
                gap: 5
              }}>
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {(replyingTo || editingMessage) && (
            <div style={{
              background: bubble,
              padding: 9,
              borderRadius: 9,
              marginBottom: 8,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div style={{ fontSize: 12 }}>
                <strong>
                  {editingMessage
                    ? "✏️ Editing message"
                    : "↩ Replying to " + (replyingTo.sender === "me" ? "yourself" : "stranger")}
                </strong>
                <div style={{ color: muted, marginTop: 3 }}>
                  {editingMessage?.text || replyingTo?.text}
                </div>
              </div>

              <button
                onClick={() => {
                  setReplyingTo(null);
                  setEditingMessage(null);
                  setInput("");
                }}
                style={{
                  border: "none",
                  background: "transparent",
                  color: text,
                  fontSize: 18,
                  cursor: "pointer"
                }}
              >
                ✕
              </button>
            </div>
          )}

          <form
            onSubmit={sendMessage}
            style={{
              display: "flex",
              gap: 8,
              paddingTop: 10,
              borderTop: `1px solid ${border}`
            }}
          >
            <input
              value={input}
              onChange={(e) => handleInput(e.target.value)}
              placeholder={matched ? "Type your message..." : "Connect with a stranger first..."}
              disabled={!matched}
              style={{
                flex: 1,
                minWidth: 0,
                padding: 13,
                borderRadius: 10,
                border: `1px solid ${border}`,
                background: dark ? "#0b1220" : "#f8fafc",
                color: text,
                outline: "none",
                fontSize: 14
              }}
            />

            <button
              type="submit"
              disabled={!matched || !input.trim()}
              style={{
                ...styles.button,
                background: matched && input.trim() ? "#16a34a" : "#64748b",
                color: "white"
              }}
            >
              Send ➤
            </button>
          </form>

          <div style={{ textAlign: "center", color: muted, fontSize: 10, marginTop: 8 }}>
            Swipe right to reply • Long press for reactions
          </div>
        </section>

        <div style={{ textAlign: "center", fontSize: 10, color: muted }}>
          BD Strangers • Anonymous Bangladesh Chat
        </div>

      </div>

      {!rulesAccepted && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 2000,
          background: "rgba(2,6,23,.96)", display: "flex",
          alignItems: "center", justifyContent: "center", padding: 18
        }}>
          <div style={{
            width: "100%", maxWidth: 520, background: "#101b30",
            color: "#f1f5f9", border: "1px solid #263b5d",
            borderRadius: 18, padding: 24, boxShadow: "0 20px 70px rgba(0,0,0,.5)"
          }}>
            <div style={{ fontSize: 25, fontWeight: 900, textAlign: "center" }}>
              BD <span style={{ color: "#22c55e" }}>STRANGERS</span>
            </div>
            <h2 style={{ textAlign: "center", margin: "10px 0 5px" }}>Community Rules</h2>
            <p style={{ textAlign: "center", color: "#94a3b8", fontSize: 13, marginTop: 0 }}>Please read before entering the chat.</p>
            <ol style={{ lineHeight: 1.8, fontSize: 14, paddingLeft: 22 }}>
              <li>সবার সঙ্গে সম্মানজনক আচরণ করুন।</li>
              <li>অশালীন, হুমকিমূলক বা হয়রানিমূলক মেসেজ পাঠাবেন না।</li>
              <li>ফোন নম্বর, ঠিকানা বা পাসওয়ার্ডের মতো ব্যক্তিগত তথ্য শেয়ার করবেন না।</li>
              <li>অবৈধ বা ক্ষতিকর কাজে এই প্ল্যাটফর্ম ব্যবহার করবেন না।</li>
              <li>অপরিচিত ব্যক্তির সঙ্গে কথা বলার সময় নিজের নিরাপত্তার বিষয়ে সতর্ক থাকুন।</li>
            </ol>
            <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13, margin: "18px 0" }}>
              <input type="checkbox" checked={rulesChecked} onChange={(e) => setRulesChecked(e.target.checked)} style={{ width: 17, height: 17, accentColor: "#2563eb" }} />
              I agree to the Rules & Community Guidelines
            </label>
            <button onClick={acceptRules} disabled={!rulesChecked} style={{
              width: "100%", padding: 13, border: 0, borderRadius: 10,
              background: rulesChecked ? "#2563eb" : "#475569", color: "white",
              fontWeight: 800, cursor: rulesChecked ? "pointer" : "not-allowed"
            }}>Agree & Continue →</button>
          </div>
        </div>
      )}

      {toast && (
        <div style={{
          position: "fixed",
          top: 15,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 1000,
          background: "#166534",
          color: "white",
          padding: "12px 18px",
          borderRadius: 10,
          boxShadow: "0 5px 20px rgba(0,0,0,.3)",
          fontSize: 13,
          fontWeight: "bold",
          width: "max-content",
          maxWidth: "90%",
          animation: "toastIn .2s ease-out"
        }}>
          {toast}
        </div>
      )}
    </div>
  );
}