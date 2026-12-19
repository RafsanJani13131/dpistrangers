import { useEffect, useRef, useState } from "react";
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

export default function App() {
  const [dark, setDark] = useState(
    () => localStorage.getItem("district-theme") !== "light"
  );

  const [mode, setMode] = useState("random");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("Dhaka");
  const [chatType, setChatType] = useState("all");

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [online, setOnline] = useState(0);
  const [districtCounts, setDistrictCounts] = useState({});

  const [discoveryDivision, setDiscoveryDivision] = useState("Dhaka");
  const [showDiscovery, setShowDiscovery] = useState(false);

  const [connected, setConnected] = useState(socket.connected);
  const [matched, setMatched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [typing, setTyping] = useState(false);
  const [strangerLeft, setStrangerLeft] = useState(false);
  const [notice, setNotice] = useState("");

  const [soundEnabled, setSoundEnabled] = useState(true);

  const chatBoxRef = useRef(null);
  const audioRef = useRef(null);
  const soundRef = useRef(true);
  const typingRef = useRef(false);
  const typingTimer = useRef(null);

  // THEME

  useEffect(() => {
    localStorage.setItem("district-theme", dark ? "dark" : "light");
    document.body.style.background = dark ? "#02040a" : "#eef3ff";
  }, [dark]);

  // SOUND

  function prepareSound() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    if (!audioRef.current) {
      audioRef.current = new AudioContext();
    }

    if (audioRef.current.state === "suspended") {
      audioRef.current.resume();
    }
  }

  function playTypingSound() {
    if (!soundRef.current || !audioRef.current) return;

    const audio = audioRef.current;
    if (audio.state !== "running") return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(720, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(
      480,
      audio.currentTime + 0.09
    );

    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.055,
      audio.currentTime + 0.02
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      audio.currentTime + 0.13
    );

    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.start();
    oscillator.stop(audio.currentTime + 0.13);
  }

  // SOCKET EVENTS

  useEffect(() => {
    setConnected(socket.connected);

    function onConnect() {
      setConnected(true);
      setNotice("");
    }

    function onDisconnect() {
      setConnected(false);
      setMatched(false);
      setSearching(false);
      setTyping(false);
      typingRef.current = false;
      setNotice("Connection lost. Please try again.");
    }

    function onOnlineCount(count) {
      setOnline(count);
    }

    function onDistrictCounts(counts) {
      setDistrictCounts(counts || {});
    }

    function onMatched() {
      setSearching(false);
      setMatched(true);
      setStrangerLeft(false);
      setMessages([]);
      setInput("");
      setTyping(false);
      typingRef.current = false;
      setNotice("");
    }

    function onMessage(data) {
      if (!data?.text) return;

      setMessages(previous => [
        ...previous,
        {
          id: Date.now() + Math.random(),
          text: data.text,
          sender: "stranger",
          status: "Received"
        }
      ]);

      socket.emit("message-seen");
    }

    function onTyping() {
      if (!typingRef.current) {
        typingRef.current = true;
        playTypingSound();
      }

      setTyping(true);
    }

    function onStopTyping() {
      typingRef.current = false;
      setTyping(false);
    }

    function onSeen() {
      setMessages(previous =>
        previous.map(message =>
          message.sender === "me"
            ? { ...message, status: "Seen" }
            : message
        )
      );
    }

    function onStrangerLeft() {
      setMatched(false);
      setTyping(false);
      typingRef.current = false;
      setStrangerLeft(true);
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("online-count", onOnlineCount);
    socket.on("district-counts", onDistrictCounts);
    socket.on("matched", onMatched);
    socket.on("message", onMessage);
    socket.on("stranger-typing", onTyping);
    socket.on("stranger-stop-typing", onStopTyping);
    socket.on("message-seen", onSeen);
    socket.on("stranger-left", onStrangerLeft);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("online-count", onOnlineCount);
      socket.off("district-counts", onDistrictCounts);
      socket.off("matched", onMatched);
      socket.off("message", onMessage);
      socket.off("stranger-typing", onTyping);
      socket.off("stranger-stop-typing", onStopTyping);
      socket.off("message-seen", onSeen);
      socket.off("stranger-left", onStrangerLeft);
    };
  }, []);

  // AUTO SCROLL

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop =
        chatBoxRef.current.scrollHeight;
    }
  }, [messages, typing]);

  // START CHAT

  function startChat(options = {}) {
    prepareSound();

    const selectedMode = options.mode || mode;
    const selectedDivision = options.division || division;
    const selectedDistrict = options.district || district;

    if (!socket.connected) {
      setNotice("Connecting to server... Please wait.");
      socket.connect();
      return;
    }

    setMessages([]);
    setInput("");
    setMatched(false);
    setSearching(true);
    setStrangerLeft(false);
    setTyping(false);
    setNotice("");

    typingRef.current = false;
    clearTimeout(typingTimer.current);

    let key = "random";

    if (selectedMode === "district") {
      key = `district-${selectedDistrict}`;
      socket.emit("set-district", selectedDistrict);
    }

    if (selectedMode === "division") {
      if (chatType === "all") {
        key = `division-${selectedDivision}`;
      } else {
        key = `district-${selectedDistrict}`;
        socket.emit("set-district", selectedDistrict);
      }
    }

    socket.emit("find-stranger", {
      mode: key,
      division: selectedDivision,
      district: selectedDistrict
    });
  }

  // DISTRICT DISCOVERY CLICK

  function startDistrictChat(name) {
    const selectedDivision = Object.keys(divisions).find(item =>
      divisions[item].includes(name)
    );

    if (!selectedDivision) return;

    setDivision(selectedDivision);
    setDistrict(name);
    setMode("district");
    setChatType("specific");

    socket.emit("set-district", name);

    startChat({
      mode: "district",
      division: selectedDivision,
      district: name
    });
  }

  // SEND MESSAGE

  function sendMessage(event) {
    event.preventDefault();

    const text = input.trim();

    if (!text || !matched || !socket.connected) return;

    setMessages(previous => [
      ...previous,
      {
        id: Date.now(),
        text,
        sender: "me",
        status: "Sent"
      }
    ]);

    socket.emit("message", { text });

    setInput("");
    clearTimeout(typingTimer.current);
    socket.emit("stop-typing");
  }

  // TYPING

  function handleTyping(value) {
    setInput(value);

    if (!matched) return;

    if (value.trim()) {
      socket.emit("typing");

      clearTimeout(typingTimer.current);

      typingTimer.current = setTimeout(() => {
        socket.emit("stop-typing");
      }, 1000);
    } else {
      socket.emit("stop-typing");
    }
  }

  // LEAVE CHAT

  function leaveChat() {
    socket.emit("leave-chat");

    setMessages([]);
    setInput("");
    setMatched(false);
    setSearching(false);
    setTyping(false);
    setStrangerLeft(false);
    typingRef.current = false;

    clearTimeout(typingTimer.current);
  }

  // SOUND

  function toggleSound() {
    const value = !soundEnabled;

    setSoundEnabled(value);
    soundRef.current = value;

    if (value) prepareSound();
  }

  // COLORS

  const colors = dark
    ? {
        background: "#02040a",
        card: "#060a13",
        box: "#03060d",
        text: "#f1f5ff",
        muted: "#8492a8",
        border: "#141d2e",
        input: "#090f1c",
        mine: "#155eef",
        other: "#0b1424"
      }
    : {
        background: "#eef3ff",
        card: "#ffffff",
        box: "#f5f7ff",
        text: "#17233a",
        muted: "#64748b",
        border: "#dce4f2",
        input: "#ffffff",
        mine: "#2563eb",
        other: "#e5eaf5"
      };

  const buttonStyle = {
    border: "none",
    borderRadius: "10px",
    padding: "12px 17px",
    background: "#2563eb",
    color: "#ffffff",
    fontWeight: "bold",
    cursor: "pointer"
  };

  const selectStyle = {
    padding: "11px",
    borderRadius: "10px",
    border: `1px solid ${colors.border}`,
    background: colors.input,
    color: colors.text,
    fontSize: "14px"
  };

  return (
    <main style={{
      minHeight: "100dvh",
      background: colors.background,
      color: colors.text,
      padding: "20px",
      boxSizing: "border-box",
      fontFamily: "Arial, sans-serif",
      transition: "0.25s"
    }}>

      {/* HEADER */}

      <header style={{
        maxWidth: "1400px",
        margin: "0 auto 18px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px"
      }}>
        <div>
          <h1 style={{
            margin: "0 0 0 8px",
            color: "#3b82f6",
            fontSize: "27px",
            fontWeight: "900",
            letterSpacing: "1.5px"
          }}>
            DISTRICT STRANGER
          </h1>

          <p style={{
            color: colors.muted,
            margin: "4px 0 0 9px",
            fontSize: "11px",
            letterSpacing: "0.4px"
          }}>
            Meet New People & Make New Friends
          </p>
        </div>

        <button
          onClick={() => setDark(!dark)}
          style={{
            ...buttonStyle,
            background: dark ? "#facc15" : "#17233a",
            color: dark ? "#17233a" : "#ffffff"
          }}
        >
          {dark ? "☀️ Light Mode" : "🌙 Dark Mode"}
        </button>
      </header>

      {/* CHAT CARD */}

      <section style={{
        maxWidth: "1400px",
        height: "calc(100dvh - 145px)",
        minHeight: "500px",
        margin: "auto",
        background: colors.card,
        border: `1px solid ${colors.border}`,
        borderRadius: "20px",
        padding: "16px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: "12px"
      }}>

        {/* TOP BAR */}

        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <button
            onClick={toggleSound}
            style={{
              ...buttonStyle,
              background: soundEnabled ? "#087f5b" : "#64748b"
            }}
          >
            {soundEnabled ? "🔊 Sound On" : "🔇 Sound Off"}
          </button>

          <div style={{
            background: dark ? "#10251e" : "#dcfce7",
            color: "#22c55e",
            padding: "8px 13px",
            borderRadius: "20px",
            fontSize: "13px",
            fontWeight: "bold"
          }}>
            🟢 Online: {online}
          </div>
        </div>

        {/* DISTRICT DISCOVERY BUTTON */}

        <button
          onClick={() => setShowDiscovery(!showDiscovery)}
          style={{
            ...buttonStyle,
            background: showDiscovery ? "#087f5b" : "#164eaa",
            textAlign: "left"
          }}
        >
          🇧🇩 District Discovery {showDiscovery ? "▲" : "▼"}
        </button>

        {/* DISTRICT DISCOVERY PANEL */}

        {showDiscovery && (
          <div style={{
            background: colors.box,
            border: `1px solid ${colors.border}`,
            borderRadius: "13px",
            padding: "12px",
            maxHeight: "210px",
            overflowY: "auto"
          }}>
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
              marginBottom: "12px"
            }}>
              <strong>Explore Bangladesh's 64 Districts</strong>

              <select
                value={discoveryDivision}
                onChange={e => setDiscoveryDivision(e.target.value)}
                style={selectStyle}
              >
                {Object.keys(divisions).map(item => (
                  <option key={item} value={item}>
                    {item} Division
                  </option>
                ))}
              </select>
            </div>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
              gap: "8px"
            }}>
              {divisions[discoveryDivision].map(name => (
                <button
                  key={name}
                  onClick={() => startDistrictChat(name)}
                  style={{
                    border: `1px solid ${colors.border}`,
                    borderRadius: "9px",
                    padding: "10px",
                    background: colors.card,
                    color: colors.text,
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "5px",
                    fontSize: "12px"
                  }}
                >
                  <span>{name}</span>

                  <span style={{
                    color: "#22c55e",
                    fontWeight: "bold",
                    whiteSpace: "nowrap"
                  }}>
                    🟢 {districtCounts[name] || 0}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* CHAT MODE */}

        <div style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap"
        }}>
          <select
            value={mode}
            onChange={e => setMode(e.target.value)}
            style={selectStyle}
          >
            <option value="random">🌍 Random Chat</option>
            <option value="division">🏙️ Division Chat</option>
            <option value="district">📍 District Chat</option>
          </select>

          {mode === "division" && (
            <>
              <select
                value={division}
                onChange={e => {
                  setDivision(e.target.value);
                  setDistrict(divisions[e.target.value][0]);
                }}
                style={selectStyle}
              >
                {Object.keys(divisions).map(item => (
                  <option key={item}>{item}</option>
                ))}
              </select>

              <select
                value={chatType}
                onChange={e => setChatType(e.target.value)}
                style={selectStyle}
              >
                <option value="all">All Districts</option>
                <option value="specific">Specific District</option>
              </select>
            </>
          )}

          {(mode === "district" ||
            (mode === "division" && chatType === "specific")) && (
            <select
              value={district}
              onChange={e => setDistrict(e.target.value)}
              style={selectStyle}
            >
              {(mode === "district"
                ? Object.values(divisions).flat()
                : divisions[division]
              ).map(item => (
                <option key={item}>{item}</option>
              ))}
            </select>
          )}
        </div>

        {/* MESSAGE BOX */}

        <div
          ref={chatBoxRef}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            background: colors.box,
            border: `1px solid ${colors.border}`,
            borderRadius: "15px",
            padding: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "12px"
          }}
        >
          {messages.length === 0 && !searching && (
            <div style={{
              margin: "auto",
              textAlign: "center",
              color: colors.muted
            }}>
              <h2>👋 Welcome to District Stranger</h2>
              <p>Start chatting with someone new!</p>
            </div>
          )}

          {searching && (
            <p style={{
              textAlign: "center",
              color: "#3b82f6"
            }}>
              🔍 Finding a stranger...
            </p>
          )}

          {messages.map(message => (
            <div
              key={message.id}
              style={{
                alignSelf: message.sender === "me"
                  ? "flex-end"
                  : "flex-start",
                maxWidth: "75%",
                display: "flex",
                flexDirection: "column",
                alignItems: message.sender === "me"
                  ? "flex-end"
                  : "flex-start"
              }}
            >
              <div style={{
                background: message.sender === "me"
                  ? colors.mine
                  : colors.other,
                color: message.sender === "me"
                  ? "#ffffff"
                  : colors.text,
                padding: "11px 15px",
                borderRadius: "14px",
                overflowWrap: "anywhere"
              }}>
                {message.text}
              </div>

              {message.sender === "me" && (
                <small style={{
                  marginTop: "4px",
                  marginRight: "4px",
                  fontSize: "11px",
                  color: message.status === "Seen"
                    ? "#22c55e"
                    : colors.muted
                }}>
                  {message.status}
                </small>
              )}
            </div>
          ))}

          {typing && (
            <div style={{
              alignSelf: "flex-start",
              background: colors.other,
              padding: "12px 17px",
              borderRadius: "15px"
            }}>
              <span className="typing-dots">
                <i></i><i></i><i></i>
              </span>
            </div>
          )}

          {strangerLeft && (
            <p style={{
              textAlign: "center",
              color: "#f59e0b"
            }}>
              Stranger has left the chat.
            </p>
          )}

          {notice && (
            <p style={{
              textAlign: "center",
              color: "#f59e0b"
            }}>
              {notice}
            </p>
          )}
        </div>

        {/* MESSAGE INPUT */}

        <form
          onSubmit={sendMessage}
          style={{
            display: "flex",
            gap: "10px"
          }}
        >
          <input
            value={input}
            onChange={e => handleTyping(e.target.value)}
            placeholder="Type your message..."
            disabled={!matched}
            style={{
              flex: 1,
              minWidth: 0,
              padding: "15px",
              borderRadius: "12px",
              border: `1px solid ${colors.border}`,
              outline: "none",
              background: colors.input,
              color: colors.text,
              fontSize: "15px"
            }}
          />

          <button
            type="submit"
            disabled={!matched}
            style={{
              ...buttonStyle,
              opacity: matched ? 1 : 0.5
            }}
          >
            Send ➤
          </button>
        </form>

        {/* BOTTOM BUTTONS */}

        <div style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap"
        }}>
          <button
            type="button"
            onClick={startChat}
            style={{
              ...buttonStyle,
              background: "#2563eb"
            }}
          >
            {searching ? "Finding..." : "🔍 Start / Next Stranger"}
          </button>

          <button
            type="button"
            onClick={leaveChat}
            style={{
              ...buttonStyle,
              background: "#dc2626"
            }}
          >
            Leave Chat
          </button>

          <span style={{
            marginLeft: "auto",
            alignSelf: "center",
            color: connected ? "#22c55e" : "#ef4444",
            fontSize: "13px"
          }}>
            {connected ? "● Connected" : "● Disconnected"}
          </span>
        </div>

      </section>

      {/* ANIMATION */}

      <style>{`
        .typing-dots {
          display: flex;
          gap: 5px;
        }

        .typing-dots i {
          width: 7px;
          height: 7px;
          background: #3b82f6;
          border-radius: 50%;
          animation: typingAnimation 1s infinite ease-in-out;
        }

        .typing-dots i:nth-child(2) {
          animation-delay: 0.15s;
        }

        .typing-dots i:nth-child(3) {
          animation-delay: 0.3s;
        }

        @keyframes typingAnimation {
          0%, 60%, 100% {
            transform: translateY(0);
            opacity: 0.4;
          }

          30% {
            transform: translateY(-6px);
            opacity: 1;
          }
        }

        @media (max-width: 600px) {
          main {
            padding: 10px !important;
          }

          section {
            height: calc(100dvh - 125px) !important;
            min-height: 0 !important;
            padding: 10px !important;
          }
        }
      `}</style>

    </main>
  );
}