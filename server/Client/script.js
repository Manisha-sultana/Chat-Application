const socketServerUrl = 'http://localhost:3000';
const socket = typeof io === 'function' ? io(socketServerUrl, { transports: ['websocket'] }) : { on: () => { }, emit: () => { }, connected: false };
const socketAvailable = typeof io === 'function';

let currentRoom = "";
let username = "";
let isTyping = false;
let typingTimer;

function emitSocket(event, data, callback) {
  if (!socketAvailable) {
    alert("Server connection unavailable. Open the app through http://localhost:3000");
    return;
  }
  socket.emit(event, data, callback);
}

if (!socketAvailable) {
  window.addEventListener("load", () => {
    setTimeout(() => {
      const loadingScreen = document.getElementById('loading-screen');
      if (loadingScreen) {
        loadingScreen.classList.add('hide');
        setTimeout(() => {
          loadingScreen.style.display = 'none';
        }, 500);
      }
      addMessage("system", "⚠️ Socket.IO client not loaded. Open the app through the server at http://localhost:3000");
    }, 500);
  });
}

// Hide loading screen when connected
socket.on('connect', () => {
  setTimeout(() => {
    const loadingScreen = document.getElementById('loading-screen');
    loadingScreen.classList.add('hide');
    setTimeout(() => {
      loadingScreen.style.display = 'none';
    }, 500);
  }, 1000);
});

// simple encryption
function encrypt(text) {
  return btoa(unescape(encodeURIComponent(text)));
}

function decrypt(text) {
  return decodeURIComponent(escape(atob(text)));
}

function getTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function addMessage(type, text, sender = '', time = '') {
  const chat = document.getElementById("chat");
  const div = document.createElement("div");
  div.className = `message ${type}`;

  if (type === "system") {
    div.innerHTML = `<div class="system">${text}</div>`;
  } else {
    div.innerHTML = `
      <div class="msg-bubble">${text}</div>
      ${time ? `<div class="message-time">${time}</div>` : ''}
    `;
  }

  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function hideSetup() {
  document.getElementById("setup").style.display = "none";
  document.getElementById("roomInfo").style.display = "block";
  document.getElementById("sidebar").style.display = "block";
  document.getElementById("leaveBtn").style.display = "block";
}

function showRoomInfo(code) {
  document.getElementById("roomTitle").textContent = `Room: ${code}`;
  document.getElementById("roomInput").style.display = "none";
  setNotice(`Room code: ${code}. Share it with friends. Type a message below to reply in chat.`);
}

function setNotice(text) {
  const notice = document.getElementById("noticeText");
  if (notice) {
    notice.textContent = text;
  }
}

function updateUsers(users) {
  const list = document.getElementById("users");
  const count = document.getElementById("userCount");
  list.innerHTML = "";
  count.textContent = users.length;

  document.getElementById("onlineCount").textContent = `${users.length} online`;

  users.forEach((u) => {
    const li = document.createElement("li");
    const isYou = u.name === username;
    const initials = u.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    li.innerHTML = `
      <div class="user-avatar ${isYou ? 'you' : ''}">${initials}</div>
      <span>${u.name}${isYou ? ' (You)' : ''}</span>
    `;
    list.appendChild(li);
  });
}

function createRoom() {
  username = document.getElementById("username").value.trim();
  if (!username) return alert("Please enter a username");

  emitSocket("create-room", { username }, (response) => {
    if (response.error) {
      return alert(response.error);
    }
    currentRoom = response;
    hideSetup();
    showRoomInfo(response);
    addMessage("system", `✅ Room created! Share this code: <strong>${response}</strong>`);
  });
}

function joinRoom() {
  username = document.getElementById("username").value.trim();
  if (!username) return alert("Please enter a username");

  document.getElementById("roomInput").style.display = "block";
  setNotice("Enter the shared room code and click Join Now.");
}

function cancelJoin() {
  document.getElementById("roomInput").style.display = "none";
  setNotice("Choose Create to make a room or Join to enter an existing room.");
}

function joinRoomNow() {
  const code = document.getElementById("roomCode").value.trim();

  if (!code) return alert("Please enter room code");

  emitSocket("join-room", { code, username }, (response) => {
    if (response.error) {
      return alert(response.error);
    }
    currentRoom = code;
    hideSetup();
    showRoomInfo(code);
    addMessage("system", `✅ Joined room ${code}`);
  });
}

function copyRoomCode() {
  navigator.clipboard.writeText(currentRoom).then(() => {
    const btn = document.querySelector('.copy-btn');
    const original = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
    setTimeout(() => btn.innerHTML = original, 2000);
  });
}

function leaveRoom() {
  if (confirm("Leave this room?")) {
    emitSocket("leave-room", currentRoom);
    currentRoom = "";
    document.getElementById("setup").style.display = "block";
    document.getElementById("roomInfo").style.display = "none";
    document.getElementById("sidebar").style.display = "none";
    document.getElementById("leaveBtn").style.display = "none";
    document.getElementById("chat").innerHTML = "";
    document.getElementById("roomInput").style.display = "none";
    document.getElementById("username").value = username;
  }
}

function sendMessage() {
  const msg = document.getElementById("message").value.trim();
  if (!msg || !currentRoom) return;

  const encrypted = encrypt(msg);
  const time = getTime();
  addMessage("me", msg, username, time);

  emitSocket("send-message", {
    code: currentRoom,
    message: encrypted,
    username,
    time
  });

  document.getElementById("message").value = "";
  emitSocket("stop-typing", { code: currentRoom, username });
}

function toggleTheme() {
  document.body.classList.toggle("dark-mode");
  const icon = document.querySelector(".theme-toggle i");
  icon.classList.toggle("fa-moon");
  icon.classList.toggle("fa-sun");
  localStorage.setItem("theme", document.body.classList.contains("dark-mode") ? "dark" : "light");
}

// Load theme
if (localStorage.getItem("theme") === "dark") {
  document.body.classList.add("dark-mode");
  document.querySelector(".theme-toggle i").classList.add("fa-sun");
  document.querySelector(".theme-toggle i").classList.remove("fa-moon");
}

// Event listeners
document.getElementById("message").addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    sendMessage();
  } else {
    if (!isTyping && currentRoom) {
      emitSocket("start-typing", { code: currentRoom, username });
      isTyping = true;
    }
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      emitSocket("stop-typing", { code: currentRoom, username });
      isTyping = false;
    }, 1000);
  }
});

// Socket events
socket.on("receive-message", ({ message, username: sender, time }) => {
  if (sender === username) return; // Prevent duplicate own messages
  const decrypted = decrypt(message);
  addMessage("other", decrypted, sender, time);
});

socket.on("user-joined", (name) => {
  addMessage("system", `${name} joined the room`);
});

socket.on("user-left", (name) => {
  addMessage("system", `${name} left the room`);
});

socket.on("user-list", updateUsers);

socket.on("typing", (usersTyping) => {
  // Add typing indicator
  const typingEl = document.querySelector(".typing-indicator");
  if (usersTyping.length > 0) {
    if (!typingEl) {
      const el = document.createElement("div");
      el.className = "typing-indicator system";
      el.innerHTML = `
        <div class="typing-container">
          <div class="typing-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <span class="typing-text">${usersTyping.length === 1 ? 'Someone is typing...' : `${usersTyping.length} people are typing...`}</span>
        </div>
      `;
      document.getElementById("chat").appendChild(el);
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      const textEl = typingEl.querySelector('.typing-text');
      if (textEl) {
        textEl.textContent = usersTyping.length === 1 ? 'Someone is typing...' : `${usersTyping.length} people are typing...`;
      }
    }
  } else if (typingEl) {
    typingEl.remove();
  }
});

socket.on("stop-typing-all", () => {
  const typingEl = document.querySelector(".typing-indicator");
  if (typingEl) typingEl.remove();
});

function hideLoadingScreen() {
  const loader = document.getElementById("loading-screen");
  if (!loader) return;
  loader.classList.add("hide");
  setTimeout(() => {
    if (loader.parentNode) loader.parentNode.removeChild(loader);
  }, 500);
}

const loadingTimeout = setTimeout(() => {
  if (document.getElementById("loading-screen")) {
    addMessage("system", "⚠️ Connection is taking too long. Please check that the server is running.");
    hideLoadingScreen();
  }
}, 5000);

socket.on("connect", () => {
  clearTimeout(loadingTimeout);
  hideLoadingScreen();
  addMessage("system", "✅ Connected to server. Enter your name and create or join a room.");
});

socket.on("connect_error", () => {
  hideLoadingScreen();
  addMessage("system", "⚠️ Unable to connect to server. Please check the server and reload the page.");
});

window.addEventListener("load", () => {
  if (socket.connected) hideLoadingScreen();
});
